'use strict';
'require baseclass';
'require rpc';
'require ui';
'require tools.meowx as meowx';

// 本地规则（规格 miaomiaowuC/Design/local-rules.md，同客户端「本地规则」）：「连接」「本地规则」两个页签共用的取数、文字与小件。
// 规则存路由器的 UCI（config local_rule），规范化、主代理组、同步状态都在路由器上算（luci.meowx 的 local_rules），
// 这里只管把状态画出来：每条规则 = { id, match: domain / suffix / ip, value, action: direct / proxy / reject, group（空 = 跟随主代理组）,
// text（DOMAIN-SUFFIX,x）, target（实际走的出站，不生效时没有）, inactive（missing_group / no_group）, synced（true / false / null = 不知道）}

const callLocalRules = rpc.declare({
    object: 'luci.meowx',
    method: 'local_rules',
    params: ['action', 'data'],
    expect: { '': {} }
});

const callConnections = rpc.declare({
    object: 'luci.meowx',
    method: 'connections',
    expect: { '': {} }
});

const ACTIONS = ['direct', 'proxy', 'reject'];

function actionTitle(action) {
    return action == 'direct' ? _('Local rule: direct') : action == 'reject' ? _('Local rule: reject') : _('Local rule: proxy');
}

function matchTitle(match) {
    return match == 'domain' ? _('This domain only') : match == 'suffix' ? _('Include subdomains') : 'IP';
}

function modeTitle(mode) {
    return mode == 'global' ? _('Global') : mode == 'direct' ? _('Direct') : mode;
}

// 去向文字：直连 / 代理（主代理组名）/ 组名 / 拒绝；不生效的带原因
function display(rule) {
    if (rule.inactive == 'missing_group') {
        return { text: rule.group, reason: _('"%s" is not in the current subscription, so this rule is inactive for now').format(rule.group) };
    }
    if (rule.inactive == 'no_group') {
        return { text: actionTitle(rule.action), reason: _('The current subscription has no proxy groups, so this rule is inactive for now') };
    }
    if (rule.action == 'proxy') {
        return { text: rule.group ? rule.target : _('Proxy (%s)').format(rule.target), reason: null };
    }
    return { text: actionTitle(rule.action), reason: null };
}

// 不能同步到主控的原因（路由器这边就能判断的，文字同客户端）；别的原因（登录过期、主控或内核太旧）点开同步后由内核说
function syncReason(reason) {
    switch (reason) {
    case 'not_logged_in': return _('Sign in to the panel to sync');
    case 'no_subscription': return _('No subscription is in use');
    case 'other_panel': return _('The subscription in use does not belong to the panel you are signed in to');
    case 'no_sub_key': return _('This subscription carries no subscription ID: refresh it once and try again; if it still has none, the panel is too old');
    default: return null;
    }
}

// 保存 / 删除没成功时给用户看的一句话
function errorText(res) {
    switch (res?.error) {
    case 'invalid': return _('Invalid format: enter a domain or a single IP, e.g. example.com or 1.2.3.4 (wildcards and CIDR ranges are not supported)');
    case 'limit': return _('At most %d rules').format(1000);
    default: return syncReason(res?.error) ?? (res?.error ? String(res.error) : _('Operation failed'));
    }
}

// 同步没成功时的原因：内核回的原文；内核太旧（不认这个子命令）换成一句人话
function syncErrorText(res) {
    const err = String(res?.error ?? '');
    if (syncReason(res?.error)) {
        return syncReason(res.error);
    }
    if (/unknown command|unknown panel|usage: meowx-core/i.test(err)) {
        return _('The core is too old; update it before syncing.');
    }
    return err || _('Operation failed');
}

// 规则存好了但没能让内核换上（热重载没成功，运行中的配置原样不动、服务照常）：提示一下，带上原因（内核没收时是它的原文）
function noteApply(res) {
    if (res?.applied !== false) {
        return;
    }
    const text = res.apply_code == 3
        ? _('The rule is saved, but the core could not be reached to load it (no external controller); it takes effect after the service is reloaded.')
        : _('The rule is saved, but the core did not load it and the running config is unchanged: %s').format(res.apply_error || '—');
    ui.addNotification(null, E('p', {}, text), 'warning');
}

// 这条连接出规则用的目标：有域名按域名，没有按 IP；都没有返回 null
function connTarget(conn) {
    const host = String(conn?.host ?? '').trim().toLowerCase().replace(/\.+$/, '');
    if (host && !/^[0-9.]+$/.test(host) && !host.includes(':')) {
        return { value: host, isIP: false };
    }
    const ip = String(host || conn?.ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
    return ip ? { value: ip, isIP: true } : null;
}

// 一组规则里哪条会命中这个目标（与内核同一套顺序：从上往下第一条；父域名的「含子域名」规则也算）
function firstMatch(rules, target) {
    if (!target) {
        return null;
    }
    for (const rule of rules ?? []) {
        if (target.isIP) {
            if (rule.match == 'ip' && rule.value == target.value) {
                return rule;
            }
        } else if (rule.match == 'domain') {
            if (rule.value == target.value) {
                return rule;
            }
        } else if (rule.match == 'suffix') {
            if (rule.value == target.value || target.value.endsWith('.' + rule.value)) {
                return rule;
            }
        }
    }
    return null;
}

// 分段控件（同页面里别处的 .mx-seg）：options = [[值, 标题]]
function segment(options, value, onPick, disabled) {
    return E('div', { class: 'mx-seg' + (disabled ? ' is-disabled' : '') }, options.map(([id, title]) => E('button', {
        type: 'button',
        class: 'mx-seg__item' + (id === value ? ' is-active' : ''),
        click: () => {
            if (!disabled && id !== value) {
                onPick(id);
            }
        }
    }, title)));
}

// 「这个域名走」：仅此域名 | 含子域名 + 直连 / 代理 ▾ / 拒绝；点「代理」展开代理组菜单（跟随主代理组 + 指定代理组），选一项立刻保存。
// target = { value, isIP }；state = 路由器回的整份状态（rules / main_group / groups / mode）；
// view = { suffix, menu }（界面状态，由页面保管：重画不丢）；handlers = { save(match, action, group), remove(rule), redraw() }
function renderChooser(target, state, view, handlers) {
    const rules = state.rules ?? [];
    const groups = state.groups ?? [];
    const main = state.main_group;
    const current = firstMatch(rules, target);
    const candidate = target.isIP ? 'ip' : (view.suffix === false ? 'domain' : 'suffix');
    const on = (action) => !!current && current.match == candidate && current.value == target.value && current.action == action;
    const busy = !!view.busy;
    const children = [
        E('div', { class: 'mx-lr__picktitle' }, [
            E('span', {}, target.isIP ? _('This IP goes') : _('This domain goes')),
            E('span', { class: 'mx-lr__pickvalue' }, target.value)
        ])
    ];
    if (!target.isIP) {
        children.push(segment([[true, matchTitle('suffix')], [false, matchTitle('domain')]], view.suffix !== false, (v) => {
            view.suffix = v;
            handlers.redraw();
        }, busy));
    }
    const chosen = on('proxy') ? (current.group || '') : null;
    children.push(E('div', { class: 'mx-lr__acts' }, ACTIONS.map((action) => {
        const menu = action == 'proxy' && groups.length > 0;
        const sub = action == 'proxy' ? (chosen || main || _('No proxy group')) : null;
        return E('button', {
            type: 'button',
            class: 'mx-lr__act is-' + action + (on(action) ? ' is-on' : ''),
            disabled: busy ? '' : null,
            'aria-pressed': on(action) ? 'true' : 'false',
            click: () => {
                if (menu) {
                    // 代理：点开选组（已是代理时再点 = 改组）
                    view.menu = !view.menu;
                    handlers.redraw();
                } else {
                    view.menu = false;
                    handlers.save(candidate, action, '');
                }
            }
        }, [
            E('span', { class: 'mx-lr__actname' }, [actionTitle(action), menu ? E('span', { class: 'mx-lr__caret' + (view.menu ? ' is-open' : ''), 'aria-hidden': 'true' }, '▾') : '']),
            sub != null ? E('span', { class: 'mx-lr__actsub' }, sub) : ''
        ]);
    })));
    if (view.menu && groups.length > 0) {
        const option = (title, group, checked) => E('button', {
            type: 'button',
            class: 'mx-lr__opt' + (checked ? ' is-on' : ''),
            disabled: busy ? '' : null,
            click: () => {
                view.menu = false;
                handlers.save(candidate, 'proxy', group);
            }
        }, [E('span', { class: 'mx-lr__optname' }, title), checked ? E('span', { class: 'mx-lr__check', 'aria-hidden': 'true' }, '✓') : '']);
        children.push(E('div', { class: 'mx-lr__menu' }, [
            option(_('Follow the main proxy group (%s)').format(main ?? '—'), '', chosen === ''),
            E('div', { class: 'mx-lr__menuhead' }, _('Pick a proxy group')),
            ...groups.map((g) => option(g, g, chosen === g))
        ]));
    }
    if (current) {
        const shown = display(current);
        children.push(E('div', { class: 'mx-lr__current' }, [
            E('div', { class: 'mx-lr__curmain' }, [
                E('div', { class: 'mx-lr__curlabel' }, _('Current rule')),
                E('div', {}, [
                    E('span', { class: 'mx-lr__mono' }, current.text),
                    E('span', { class: 'mx-lr__dest is-' + (shown.reason ? 'off' : current.action) }, ' → ' + shown.text)
                ]),
                shown.reason ? E('div', { class: 'mx-lr__reason' }, shown.reason) : ''
            ]),
            E('button', {
                type: 'button', class: 'cbi-button cbi-button-negative', disabled: busy ? '' : null,
                click: () => handlers.remove(current)
            }, _('Delete'))
        ]));
    } else {
        children.push(E('div', { class: 'mx-lr__hint' }, _('No local rule yet; traffic follows the subscription rules')));
    }
    const other = state.mode && state.mode != 'rule' ? modeTitle(state.mode) : null;
    children.push(E('div', { class: 'mx-lr__hint' + (other ? ' is-warn' : '') }, other
        ? _('The outbound mode is %s, so local rules do not apply (they only work in rule mode).').format(other)
        : _('Only works in rule mode and takes priority over subscription rules; it applies to new connections from now on.')));
    if (busy) {
        children.push(E('div', { class: 'mx-lr__hint' }, [E('span', { class: 'spinning' }, _('Saving and applying…'))]));
    }
    return E('div', { class: 'mx-lr__pick' }, children);
}

return baseclass.extend({
    actionTitle: actionTitle,
    matchTitle: matchTitle,
    modeTitle: modeTitle,
    display: display,
    syncReason: syncReason,
    errorText: errorText,
    syncErrorText: syncErrorText,
    noteApply: noteApply,
    connTarget: connTarget,
    firstMatch: firstMatch,
    segment: segment,
    renderChooser: renderChooser,

    // 整份状态；取不到（rpcd 还没更新、会话过期）回 { success: false }
    state: function () {
        return L.resolveDefault(callLocalRules('list', {}), { success: false });
    },

    // 新增 / 改去向。input 可以是网址、域名、IP（路由器上规范化）；front = 连接页点的（已有的那条也挪到最前）；
    // replacing = 编辑前那条的 id
    set: function (input, match, action, group, opts) {
        return callLocalRules('set', {
            input: input, match: match, action: action, group: group ?? '',
            front: !!opts?.front, replacing: opts?.replacing ?? ''
        });
    },

    remove: function (id) {
        return callLocalRules('remove', { id: id });
    },

    preview: function (onMissing) {
        return callLocalRules('preview', { on_missing: onMissing });
    },

    sync: function (onMissing) {
        return callLocalRules('sync', { on_missing: onMissing });
    },

    // 本机删掉了一条已同步的规则、用户选了「也从主控删掉」：发一次只带 remove 的同步
    removeRemote: function (rule) {
        return callLocalRules('remove_remote', { match: rule.match, value: rule.value });
    },

    connections: function () {
        return L.resolveDefault(callConnections(), { success: false });
    },

    // 删掉一条规则之后：它已经同步过就问一句要不要也从主控删
    askRemoveRemote: function (res) {
        const rule = res?.removed;
        if (!res?.was_synced || !rule) {
            return;
        }
        ui.showModal(_('"%s" is already synced to the panel. Remove it from the panel too?').format(rule.value), [
            E('p', {}, _('If you keep it, the subscription still carries this rule.')),
            E('div', { class: 'right' }, [
                E('button', { type: 'button', class: 'cbi-button', click: ui.hideModal }, _('Remove from this router only')),
                ' ',
                E('button', {
                    type: 'button',
                    class: 'cbi-button cbi-button-negative',
                    click: (ev) => meowx.busy(ev.currentTarget, () => this.removeRemote(rule).then((r) => {
                        ui.hideModal();
                        if (r?.success !== true) {
                            ui.addNotification(_('Could not remove it from the panel'), E('p', {}, syncErrorText(r)), 'warning');
                        }
                    }, (err) => {
                        ui.hideModal();
                        ui.addNotification(_('Could not remove it from the panel'), E('p', {}, String(err?.message ?? err)), 'warning');
                    }))
                }, _('Remove from the panel'))
            ])
        ]);
    }
});
