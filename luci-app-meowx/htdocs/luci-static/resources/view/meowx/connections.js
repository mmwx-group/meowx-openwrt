'use strict';
'require baseclass';
'require ui';
'require tools.meowx as meowx';
'require tools.localrules as localrules';

// 「连接」页（规格 miaomiaowuC/Design/local-rules.md §2）：内核当前的连接（经路由器带密钥转发的内核接口，luci.meowx 的 connections：
// 只留界面用的字段、最新的 500 条），每行可以「选去向」——让这个域名（没有域名的按 IP）走 直连 / 代理（跟随主代理组或指定代理组）/ 拒绝，
// 写成一条本地规则（同「本地规则」页签那一份），保存后正在跑的内核热重载（不重启、已有连接不断，新连接按新规则走）。
// 页面看得见时每 3 秒重取连接；选去向的面板开着、正在保存时不重取（列表不动，面板不被重画掉）。

const REFRESH_MS = 3000;
const SHOW_MAX = 200;

function formatBytes(n) {
    n = +n || 0;
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
        n /= 1024;
        i++;
    }
    return (i == 0 ? String(n) : n.toFixed(n >= 100 ? 0 : 1)) + ' ' + units[i];
}

function renderPage() {
    const state = {
        conns: [],
        total: 0,
        error: null,          // 取不到连接时的一句原因
        rules: { rules: [], groups: [] },
        query: '',
        open: null,           // 正在选去向的那条连接的 id
        view: { suffix: true, menu: false, busy: false },
        loaded: false
    };
    const root = E('div', { class: 'mx-conns' });
    const bar = E('div', { class: 'mx-account mx-conns__bar' });
    const list = E('div', { class: 'mx-account mx-conns__card' });
    root.append(bar, list);

    const search = E('input', {
        type: 'search', class: 'mx-quickadd__input mx-conns__search', placeholder: _('Search host, IP, rule or node'), autocomplete: 'off',
        input: (ev) => {
            state.query = ev.target.value.trim().toLowerCase();
            drawList();
        }
    });
    const count = E('div', { class: 'mx-nodes__count' });
    const note = E('div', { class: 'mx-po0__note', hidden: '' });
    bar.append(
        E('div', { class: 'mx-nodes__head' }, [
            E('div', {}, [E('div', { class: 'mx-subcard__label' }, _('Live Connections')), count]),
            E('div', { class: 'mx-nodes__actions' }, [search])
        ]),
        note
    );

    const closeChooser = () => {
        state.open = null;
        state.view = { suffix: true, menu: false, busy: false };
    };

    const visible = () => {
        const q = state.query;
        const rows = !q ? state.conns : state.conns.filter((c) =>
            [c.host, c.ip, c.rule, c.payload, c.source, ...(c.chains ?? [])].some((x) => String(x ?? '').toLowerCase().includes(q)));
        return rows.slice(0, SHOW_MAX);
    };

    const drawBar = () => {
        count.textContent = _('%d connections').format(state.total);
        const mode = state.rules.mode;
        const text = state.rules.core_only
            ? _('"Core Only" is on: mixin does not take effect, so local rules do not apply either.')
            : (mode && mode != 'rule'
                ? _('The outbound mode is %s, so local rules do not apply (they only work in rule mode).').format(localrules.modeTitle(mode))
                : null);
        note.textContent = text ?? '';
        note.hidden = !text;
    };

    const save = (target, match, action, group) => {
        state.view.busy = true;
        drawList();
        return localrules.set(target.value, match, action, group, { front: true }).then((res) => {
            if (res?.success !== true) {
                ui.addNotification(null, E('p', {}, localrules.errorText(res)), 'danger');
                return;
            }
            state.rules = res;
            localrules.noteApply(res);
        }, (err) => {
            ui.addNotification(null, E('p', {}, String(err?.message ?? err)), 'danger');
        }).finally(() => {
            state.view.busy = false;
            drawBar();
            drawList();
        });
    };

    const remove = (rule) => {
        state.view.busy = true;
        drawList();
        return localrules.remove(rule.id).then((res) => {
            if (res?.success !== true) {
                ui.addNotification(null, E('p', {}, localrules.errorText(res)), 'danger');
                return;
            }
            state.rules = res;
            localrules.noteApply(res);
            localrules.askRemoveRemote(res);
        }, (err) => {
            ui.addNotification(null, E('p', {}, String(err?.message ?? err)), 'danger');
        }).finally(() => {
            state.view.busy = false;
            drawBar();
            drawList();
        });
    };

    const drawRow = (c) => {
        const target = localrules.connTarget(c);
        const current = localrules.firstMatch(state.rules.rules, target);
        const open = state.open == c.id;
        const title = (c.host || c.ip || '—') + (c.port ? ':' + c.port : '');
        const chain = [...(c.chains ?? [])].reverse().join(' → ');
        const rule = c.rule ? (c.payload ? `${c.rule},${c.payload}` : c.rule) : '';
        const meta = [String(c.network ?? '').toUpperCase(), rule, chain].filter(Boolean).join(' · ');
        let chip = '';
        if (current) {
            const shown = localrules.display(current);
            chip = E('span', { class: 'mx-lr__chip is-' + (shown.reason ? 'off' : current.action), title: shown.reason ?? current.text }, shown.text);
        }
        const children = [E('div', { class: 'mx-po0__row mx-conns__row' }, [
            E('div', { class: 'mx-po0__main' }, [
                E('div', { class: 'mx-po0__addr', title: title }, title),
                E('div', { class: 'mx-po0__token', title: meta }, meta),
                E('div', { class: 'mx-conns__traffic' }, [
                    c.host && c.ip ? c.ip + ' · ' : '',
                    '↓ ' + formatBytes(c.download) + '  ↑ ' + formatBytes(c.upload),
                    c.source ? ' · ' + c.source : ''
                ])
            ]),
            chip,
            E('button', {
                type: 'button', class: 'cbi-button' + (open ? ' cbi-button-action' : ''), disabled: target ? null : '',
                title: target ? null : _('This connection has no usable domain or IP'),
                click: () => {
                    if (state.view.busy) {
                        return;
                    }
                    if (open) {
                        closeChooser();
                    } else {
                        closeChooser();
                        state.open = c.id;
                    }
                    drawList();
                }
            }, open ? _('Close') : _('Choose route'))
        ])];
        if (open && target) {
            children.push(localrules.renderChooser(target, state.rules, state.view, {
                save: (match, action, group) => save(target, match, action, group),
                remove: remove,
                redraw: drawList
            }));
        }
        return E('div', { class: 'mx-conns__item' + (open ? ' is-open' : '') }, children);
    };

    const drawList = () => {
        if (state.error != null) {
            list.replaceChildren(E('div', { class: 'mx-po0__empty' }, state.error));
            return;
        }
        if (!state.loaded) {
            list.replaceChildren(E('div', { class: 'mx-po0__empty' }, [E('span', { class: 'spinning' }, _('Loading…'))]));
            return;
        }
        const rows = visible();
        // 正在选去向的那条连接已经断开 / 被筛掉：面板留着（按它记下的那一行画），别让用户点到一半消失
        if (state.open != null && !rows.some((c) => c.id == state.open) && state.openConn) {
            rows.unshift(state.openConn);
        }
        state.openConn = rows.find((c) => c.id == state.open) ?? null;
        if (rows.length == 0) {
            list.replaceChildren(E('div', { class: 'mx-po0__empty' }, state.query ? _('No matching connections') : _('No active connections')));
            return;
        }
        const children = [E('div', { class: 'mx-po0__list' }, rows.map(drawRow))];
        const matched = state.query ? null : state.total;
        if (matched != null && matched > rows.length) {
            children.push(E('div', { class: 'mx-po0__note' }, _('Showing the newest %d of %d connections; use the search box to narrow down.').format(rows.length, matched)));
        }
        list.replaceChildren(...children);
    };

    const refresh = () => {
        // 面板开着 / 正在保存：列表不动
        if (state.open != null || state.view.busy) {
            return Promise.resolve();
        }
        return localrules.connections().then((res) => {
            if (state.open != null || state.view.busy) {
                return;
            }
            state.loaded = true;
            if (res?.success === true) {
                state.conns = res.connections ?? [];
                state.total = +res.total || state.conns.length;
                state.error = null;
                drawBar();
                drawList();
                return;
            }
            state.conns = [];
            state.total = 0;
            return meowx.status().then((running) => {
                state.error = running
                    ? _('The running config has no external controller, so connections cannot be shown. Fill in the API listen address under Mixin Config → External Control Config, then reload the service.')
                    : _('The core is not running. Choose a subscription and start the service first.');
                drawBar();
                drawList();
            });
        });
    };

    const refreshRules = () => localrules.state().then((res) => {
        if (res?.success === true && !state.view.busy) {
            state.rules = res;
            drawBar();
            drawList();
        }
    });

    let timer = null;
    root.start = () => {
        if (!timer) {
            timer = setInterval(() => {
                if (!document.hidden && root.isConnected && root.offsetParent !== null) {
                    refresh();
                }
            }, REFRESH_MS);
        }
        return Promise.all([refresh(), refreshRules()]);
    };
    root.stop = () => {
        clearInterval(timer);
        timer = null;
        if (!state.view.busy) {
            closeChooser();
        }
    };

    drawBar();
    drawList();
    return root;
}

return baseclass.extend({
    load: function () {
        return Promise.resolve();
    },
    render: function () {
        this.page = renderPage();
        const map = E('div', { id: 'cbi-meowx', class: 'cbi-map' });
        // 第一次打开时 main.js 不调 onShow（只在切回来时调）：这里就开始轮询，顺带取本地规则（别的页签里可能改过）
        this.page.start();
        return meowx.decorate(map, { hero: [E('div', { class: 'mx-cards' }, [this.page])] });
    },
    onShow: function () {
        return this.page?.start();
    },
    onHide: function () {
        this.page?.stop();
    }
});
