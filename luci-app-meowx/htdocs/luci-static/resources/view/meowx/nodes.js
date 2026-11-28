'use strict';
'require baseclass';
'require ui';
'require tools.meowx as meowx';

// 「节点」页（设计 miaomiaowuC/Design/openwrt-nodes-page.md）：内置的选节点 / 测延迟 / 切出站模式，zashboard 保留（右上角按钮打开）。
// 数据全经路由器带密钥转发的内核接口（meowx.api）：/proxies、/configs、/proxies/<组>（选 / 取消固定）、延迟测试。
// 出站模式即时切内核，同时记进混入配置的 mode（meowx.setMode，不重载服务）。
// 喵窝版节点（运行配置里 interface-name 是 tailscale0：白名单服务器经喵窝连接）带喵窝小标，点开气泡看链路（同 iOS：
// 连到哪台 → 直连 / 经哪台设备中继 / 经中继服务器 / 空闲），取数 mesh_cli vianodes（节点 → 喵窝地址）+ status（本机实时）
// + paths（主控汇总，补中继设备 / 中继服务器的名字，气泡打开时取）。
// 页面看得见时每 5 秒重取 /proxies（看 url-test 自动换节点），有喵窝版节点时每 15 秒取一次喵窝状态；气泡开着、正在操作时不重画。

const REFRESH_MS = 5000;
const MESH_MS = 15000;
const TIMEOUT = 5000;
const FRESH_MS = 30000;
const DEFAULT_URL = 'https://www.gstatic.com/generate_204';
const BUILTIN = ['Direct', 'Reject', 'RejectDrop', 'Compatible', 'Pass', 'Dns'];
const SELECTABLE = ['Selector', 'URLTest', 'Fallback'];
const EXPANDED_KEY = 'meowx.nodes.expanded';
const MODES = [['rule', () => _('Rule')], ['global', () => _('Global')], ['direct', () => _('Direct')]];

// 喵窝图标：实心小猫头 + 一圈虚线私网边界 + 边界上三个设备节点（同 MeowX iOS 的 MeshGlyph、meowC 的 mesh_glyph.dart 同一份 24 网格几何）
const MESH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.49 4.21A9 9 0 0 1 17.44 5.33M19.17 7.06A9 9 0 0 1 20.29 9.01M20.93 11.38A9 9 0 0 1 20.93 13.62M17.44 19.67A9 9 0 0 1 15.49 20.79M13.12 21.43A9 9 0 0 1 10.88 21.43M8.51 20.79A9 9 0 0 1 6.56 19.67M3.07 13.62A9 9 0 0 1 3.07 11.38M3.71 9.01A9 9 0 0 1 4.83 7.06M6.56 5.33A9 9 0 0 1 8.51 4.21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><g fill="currentColor"><circle cx="12" cy="3.5" r="1.7"/><circle cx="4.2" cy="17" r="1.7"/><circle cx="19.8" cy="17" r="1.7"/><path d="M12 17.2c-2.6 0-4.4-1.8-4.4-4.3 0-.9.2-1.7.5-2.4l-.2-3.4 2.6 1.6c.5-.1 1-.2 1.5-.2c.5 0 1 .1 1.5 .2l2.6-1.6-.2 3.4c.3.7.5 1.5.5 2.4 0 2.5-1.8 4.3-4.4 4.3z"/></g></svg>';

// 气泡里「现在怎么走」前面的小图标（同 iOS 的含义：直连 / 设备中继 / 中继服务器 / 空闲 / 不可用）
const KIND_ICONS = { direct: '⇄', relay: '⋯', derp: '☁', idle: '☾', unavailable: '!' };

function glyph(cls) {
    const span = E('span', { class: cls });
    span.innerHTML = MESH_SVG;
    return span;
}

function groupTypeText(type) {
    switch (type) {
    case 'Selector': return _('Manual select');
    case 'URLTest': return _('Auto (lowest latency)');
    case 'Fallback': return _('Fallback (failover)');
    case 'LoadBalance': return _('Load balance (groups)');
    case 'Relay': return _('Relay chain (groups)');
    default: return type || '';
    }
}

function loadExpanded() {
    try {
        const list = JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? '[]');
        return new Set(Array.isArray(list) ? list : []);
    } catch (e) {
        return new Set();
    }
}

function saveExpanded(set) {
    try {
        localStorage.setItem(EXPANDED_KEY, JSON.stringify([...set]));
    } catch (e) { }
}

// 节点在这个测速地址下最后一次的延迟：null = 没测过，0 = 超时 / 不通
function lastDelay(p, url) {
    const hist = (url && p?.extra?.[url]?.history) || p?.history || [];
    const h = hist[hist.length - 1];
    return h ? (+h.delay || 0) : null;
}

function delayClass(d) {
    if (d == null) {
        return '';
    }
    return d <= 0 ? 'is-slow' : d <= 300 ? 'is-good' : d <= 800 ? 'is-mid' : 'is-slow';
}

function delayText(d) {
    return d == null ? '—' : (d <= 0 ? _('Timeout') : d + ' ms');
}

function seg(name) {
    return encodeURIComponent(name);
}

function apiError(res) {
    return res?.message ? String(res.message) : null;
}

function renderPage(initial) {
    const state = {
        proxies: initial.proxies ?? {},
        mode: initial.mode ?? '',
        entries: new Map(),      // 节点名 → 入口说明（主控指定入口）
        via: new Map(),          // 喵窝版节点名 → 喵窝地址
        meshSt: null,
        meshPaths: null,
        delays: new Map(),       // `${url}\n${name}` → { d, at }：刚测出来的延迟，30 秒内优先于内核历史（内核那份可能还没写上）
        busy: new Set(),         // 正在测的节点 / 组（`n:` / `g:` 前缀）
        expanded: loadExpanded(),
        acting: 0,               // 正在选节点 / 切模式：这期间不按轮询重画
        popover: null            // { node, ip, anchor }
    };
    const root = E('div', { class: 'mx-nodes' });
    const bar = E('div', { class: 'mx-account mx-nodes__bar' });
    const list = E('div', { class: 'mx-nodes__list' });
    const pop = E('div', { class: 'mx-meshpop', role: 'dialog' });
    root.append(bar, list, pop);

    const groupsInOrder = () => {
        const proxies = state.proxies;
        const isGroup = (name) => Array.isArray(proxies[name]?.all);
        const order = proxies.GLOBAL?.all ?? Object.keys(proxies);
        const seen = new Set();
        const out = [];
        if (state.mode == 'global' && isGroup('GLOBAL')) {
            out.push('GLOBAL');
            seen.add('GLOBAL');
        }
        for (const name of order.concat(Object.keys(proxies))) {
            if (!seen.has(name) && name != 'GLOBAL' && isGroup(name) && !proxies[name].hidden) {
                seen.add(name);
                out.push(name);
            }
        }
        return out;
    };

    // 组的延迟 = 它当前一路选到的那个节点的（组自己没有测速记录；同 iOS）
    const leafOf = (name) => {
        let cur = name;
        for (let i = 0; i < 8 && Array.isArray(state.proxies[cur]?.all) && state.proxies[cur].now; i++) {
            cur = state.proxies[cur].now;
        }
        return cur;
    };

    const delayOf = (name, url) => {
        name = leafOf(name);
        const hit = state.delays.get(url + '\n' + name);
        return hit && Date.now() - hit.at < FRESH_MS ? hit.d : lastDelay(state.proxies[name], url);
    };

    const testUrlOf = (group) => state.proxies[group]?.testUrl || DEFAULT_URL;

    // ---- 操作 ----

    const act = (fn) => {
        state.acting++;
        return Promise.resolve().then(fn).catch((e) => {
            ui.addNotification(null, E('p', {}, String(e?.message ?? e)), 'danger');
        }).finally(() => {
            state.acting--;
            return refresh();
        });
    };

    const select = (group, name) => act(() => {
        const g = state.proxies[group];
        // url-test / fallback 里再点一次固定着的成员 = 取消固定，回到自动（同 iOS / mihomo）
        if (g && g.type != 'Selector' && g.fixed == name) {
            return meowx.api('DELETE', `/proxies/${seg(group)}`).then((res) => {
                if (apiError(res)) {
                    throw new Error(apiError(res));
                }
            });
        }
        return meowx.api('PUT', `/proxies/${seg(group)}`, { name: name }).then((res) => {
            if (apiError(res)) {
                throw new Error(apiError(res));
            }
        });
    });

    const unfix = (group) => act(() => meowx.api('DELETE', `/proxies/${seg(group)}`).then((res) => {
        if (apiError(res)) {
            throw new Error(apiError(res));
        }
    }));

    const testNode = (name, url) => {
        state.busy.add('n:' + name);
        draw();
        return meowx.api('GET', `/proxies/${seg(name)}/delay?url=${encodeURIComponent(url)}&timeout=${TIMEOUT}`).then((res) => {
            state.delays.set(url + '\n' + name, { d: +res?.delay || 0, at: Date.now() });
        }, () => {
            state.delays.set(url + '\n' + name, { d: 0, at: Date.now() });
        }).finally(() => {
            state.busy.delete('n:' + name);
            draw();
        });
    };

    // 整组测：内核并发测组里全部成员、回 { 成员: 延迟 }（不通的不在里面）
    const testGroup = (group) => {
        const url = testUrlOf(group);
        state.busy.add('g:' + group);
        draw();
        return meowx.api('GET', `/group/${seg(group)}/delay?url=${encodeURIComponent(url)}&timeout=${TIMEOUT}`).then((res) => {
            const map = res && typeof res == 'object' && !res.message ? res : {};
            for (const name of state.proxies[group]?.all ?? []) {
                state.delays.set(url + '\n' + name, { d: +map[name] || 0, at: Date.now() });
            }
        }, () => { }).finally(() => {
            state.busy.delete('g:' + group);
            draw();
        });
    };

    const testAll = () => {
        const groups = groupsInOrder().filter((g) => g != 'GLOBAL');
        let i = 0;
        const worker = () => (i < groups.length ? testGroup(groups[i++]).then(worker) : Promise.resolve());
        return Promise.all([worker(), worker()]).then(refresh);
    };

    const setMode = (mode) => act(() => meowx.setMode(mode).then(() => {
        state.mode = mode;
    }));

    // ---- 喵窝气泡 ----

    const closePopover = () => {
        state.popover = null;
        pop.classList.remove('is-open');
    };

    const drawPopover = () => {
        const p = state.popover;
        if (!p) {
            return;
        }
        const info = meowx.meshViaInfo(p.ip, state.meshSt, state.meshPaths);
        const children = [
            E('div', { class: 'mx-meshpop__title' }, [glyph('mx-meshpop__glyph'), E('span', {}, p.node)]),
            E('div', { class: 'mx-meshpop__target' }, [
                E('span', { class: 'mx-meshpop__label' }, _('Connects to')),
                E('span', { class: 'mx-meshpop__name' }, info.target),
                info.ip && info.ip != info.target ? E('span', { class: 'mx-meshpop__ip' }, info.ip) : ''
            ])
        ];
        if (!state.meshSt) {
            children.push(E('div', { class: 'mx-meshpop__path' }, [E('span', { class: 'spinning' }, _('Loading…'))]));
        } else {
            children.push(E('div', { class: 'mx-meshpop__path is-' + info.kind }, [
                E('span', { class: 'mx-meshpop__icon' }, KIND_ICONS[info.kind] ?? ''),
                E('div', { class: 'mx-meshpop__lines' }, [
                    E('div', { class: 'mx-meshpop__way' }, info.path || _('Unknown')),
                    ...info.details.map((x) => E('div', { class: 'mx-meshpop__detail' }, x)),
                    info.panel ? E('div', { class: 'mx-meshpop__panel' }, info.panel) : ''
                ])
            ]));
        }
        children.push(E('div', { class: 'mx-meshpop__note' }, _('Whitelisted server nodes go through MeowNest and do not use the server\'s IP whitelist slots.')));
        pop.replaceChildren(...children);
        // 摆在小标下面，横向不出页面
        const a = p.anchor.getBoundingClientRect();
        const r = root.getBoundingClientRect();
        pop.classList.add('is-open');
        const w = pop.offsetWidth;
        const left = Math.max(0, Math.min(a.left - r.left - 16, r.width - w));
        pop.style.left = left + 'px';
        pop.style.top = (a.bottom - r.top + 8) + 'px';
        pop.style.setProperty('--mx-arrow', Math.max(12, a.left - r.left - left + a.width / 2 - 5) + 'px');
    };

    const openPopover = (node, anchor) => {
        if (state.popover?.node == node) {
            closePopover();
            return;
        }
        state.popover = { node: node, ip: state.via.get(node), anchor: anchor };
        drawPopover();
        // 打开时取一次本机的实时状态与主控汇总（同 iOS 气泡的 .task）
        Promise.all([L.resolveDefault(meowx.mesh('status'), null), L.resolveDefault(meowx.mesh('paths'), null)]).then(([st, paths]) => {
            if (st) {
                state.meshSt = st;
            }
            if (paths) {
                state.meshPaths = paths;
            }
            drawPopover();
        });
    };

    document.addEventListener('click', (ev) => {
        if (state.popover && !ev.target.closest?.('.mx-meshpop') && !ev.target.closest?.('.mx-meshvia')) {
            closePopover();
        }
    });
    document.addEventListener('keydown', (ev) => {
        if (ev.key == 'Escape') {
            closePopover();
        }
    });

    // ---- 画 ----

    const badges = (name) => {
        const out = [];
        if (state.via.has(name)) {
            const btn = E('button', {
                type: 'button', class: 'mx-meshvia', 'data-node': name,
                title: _('Via MeowNest — tap to see the path'), 'aria-label': _('Via MeowNest'),
                click: (ev) => {
                    ev.stopPropagation();
                    openPopover(name, ev.currentTarget);
                }
            });
            btn.innerHTML = MESH_SVG;
            out.push(btn);
        }
        const entry = state.entries.get(name);
        if (entry) {
            out.push(E('span', { class: 'mx-nbadge', title: entry }, _('Assigned entry')));
        }
        return out;
    };

    const drawBar = () => {
        const modeSeg = E('div', { class: 'mx-seg mx-nodes__mode' + (state.acting ? ' is-disabled' : '') }, MODES.map(([id, title]) => E('button', {
            type: 'button',
            class: 'mx-seg__item' + (state.mode == id ? ' is-active' : ''),
            click: () => {
                if (state.mode != id && !state.acting) {
                    setMode(id);
                }
            }
        }, title())));
        const groups = groupsInOrder();
        bar.replaceChildren(
            E('div', { class: 'mx-nodes__head' }, [
                E('div', {}, [
                    E('div', { class: 'mx-subcard__label' }, _('Proxy groups')),
                    E('div', { class: 'mx-nodes__count' }, _('%d groups').format(groups.filter((g) => g != 'GLOBAL').length))
                ]),
                E('div', { class: 'mx-nodes__actions' }, [
                    E('button', {
                        type: 'button', class: 'cbi-button',
                        click: (ev) => meowx.busy(ev.currentTarget, testAll)
                    }, _('Test all')),
                    E('button', {
                        type: 'button', class: 'cbi-button',
                        click: (ev) => meowx.busy(ev.currentTarget, () => meowx.openDashboard().catch(() => {
                            ui.addNotification(null, E('p', {}, _('The web dashboard is unavailable: start the service and make sure the external controller is on (Mixin Config → External Control Config).')), 'warning');
                        }))
                    }, _('Open Dashboard'))
                ])
            ]),
            modeSeg
        );
    };

    const drawGroup = (name) => {
        const g = state.proxies[name];
        const url = testUrlOf(name);
        const open = state.expanded.has(name);
        const selectable = SELECTABLE.includes(g.type);
        const now = g.now;
        const nowDelay = now ? delayOf(now, url) : null;
        const testing = state.busy.has('g:' + name);
        const icon = typeof g.icon == 'string' && /^(https?:|data:image\/)/.test(g.icon)
            ? E('img', { class: 'mx-ngroup__icon', src: g.icon, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', error: (ev) => ev.target.remove() })
            : '';
        const head = E('div', {
            class: 'mx-ngroup__head', role: 'button', tabindex: '0', 'aria-expanded': open ? 'true' : 'false',
            click: () => toggle(name),
            keydown: (ev) => {
                if (ev.key == 'Enter' || ev.key == ' ') {
                    ev.preventDefault();
                    toggle(name);
                }
            }
        }, [
            icon,
            E('div', { class: 'mx-ngroup__main' }, [
                E('div', { class: 'mx-ngroup__name' }, name),
                E('div', { class: 'mx-ngroup__meta' }, [
                    E('span', { class: 'mx-ngroup__type' }, groupTypeText(g.type) + (g.fixed ? ' · ' + _('Pinned') : '')),
                    now ? E('span', { class: 'mx-ngroup__now' }, ['→ ', now, ...badges(now)]) : ''
                ])
            ]),
            E('span', { class: 'mx-ndelay ' + delayClass(nowDelay) }, delayText(nowDelay)),
            E('button', {
                type: 'button', class: 'mx-ngroup__test' + (testing ? ' is-busy' : ''), title: _('Test latency'), disabled: testing ? '' : null,
                click: (ev) => {
                    ev.stopPropagation();
                    testGroup(name).then(refresh);
                }
            }, testing ? E('span', { class: 'spinning' }) : '⚡'),
            E('span', { class: 'mx-ngroup__chev' + (open ? ' is-open' : ''), 'aria-hidden': 'true' }, '›')
        ]);
        const children = [head];
        if (open) {
            if (g.type == 'URLTest' || g.type == 'Fallback') {
                children.push(E('div', { class: 'mx-ngroup__auto' }, g.fixed
                    ? [E('span', {}, _('Pinned to %s; tap it again or restore auto selection').format(g.fixed)), E('button', {
                        type: 'button', class: 'cbi-button', click: (ev) => meowx.busy(ev.currentTarget, () => unfix(name))
                    }, _('Auto select'))]
                    : [E('span', {}, _('Auto selecting by latency; tap a node to pin it'))]));
            }
            children.push(E('div', { class: 'mx-ngrid' }, (g.all ?? []).map((member) => {
                const p = state.proxies[member];
                const d = delayOf(member, url);
                const isGroup = Array.isArray(p?.all);
                const busy = state.busy.has('n:' + member) || testing;
                const canPick = selectable && !(g.type == 'Selector' && member == now);
                return E('div', {
                    class: 'mx-nnode' + (member == now ? ' is-selected' : '') + (canPick ? '' : ' is-static'),
                    role: 'button', tabindex: '0', title: member,
                    click: () => canPick && !state.acting && select(name, member),
                    keydown: (ev) => {
                        if ((ev.key == 'Enter' || ev.key == ' ') && canPick && !state.acting) {
                            ev.preventDefault();
                            select(name, member);
                        }
                    }
                }, [
                    E('div', { class: 'mx-nnode__name' }, [g.fixed == member ? E('span', { class: 'mx-nnode__pin', title: _('Pinned') }, '📌') : '', member]),
                    E('div', { class: 'mx-nnode__foot' }, [
                        E('span', { class: 'mx-nnode__badges' }, [
                            ...badges(member),
                            isGroup ? E('span', { class: 'mx-nbadge is-muted' }, _('Proxy group (member)')) : (p && !BUILTIN.includes(p.type) ? E('span', { class: 'mx-nnode__type' }, p.type) : '')
                        ]),
                        E('button', {
                            type: 'button', class: 'mx-ndelay ' + delayClass(d) + (busy ? ' is-busy' : ''), title: _('Test latency'),
                            disabled: busy ? '' : null,
                            click: (ev) => {
                                ev.stopPropagation();
                                testNode(member, url).then(refresh);
                            }
                        }, busy ? E('span', { class: 'spinning' }) : delayText(d))
                    ])
                ]);
            })));
        }
        return E('div', { class: 'mx-account mx-ngroup' + (open ? ' is-open' : '') }, children);
    };

    const toggle = (name) => {
        if (state.expanded.has(name)) {
            state.expanded.delete(name);
        } else {
            state.expanded.add(name);
        }
        saveExpanded(state.expanded);
        draw();
    };

    const draw = () => {
        drawBar();
        const groups = groupsInOrder();
        if (groups.length == 0) {
            list.replaceChildren(E('div', { class: 'mx-account' }, E('div', { class: 'mx-po0__empty' }, state.empty
                ?? _('No proxy groups. Choose a subscription and start the service first.'))));
            return;
        }
        list.replaceChildren(...groups.map(drawGroup));
        if (state.popover) {
            // 小标被重画了：气泡跟到新的那个上，找不到就关
            const anchor = [...list.querySelectorAll('.mx-meshvia')].find((x) => x.dataset.node == state.popover.node);
            if (anchor) {
                state.popover.anchor = anchor;
                drawPopover();
            } else {
                closePopover();
            }
        }
    };

    // ---- 取数 ----

    const refresh = () => {
        if (state.acting) {
            return Promise.resolve();
        }
        return Promise.all([
            L.resolveDefault(meowx.api('GET', '/proxies'), {}),
            L.resolveDefault(meowx.api('GET', '/configs'), {})
        ]).then(([res, cfg]) => {
            if (res?.proxies && typeof res.proxies == 'object') {
                state.proxies = res.proxies;
                state.empty = null;
            } else {
                state.proxies = {};
                return meowx.status().then((running) => {
                    state.empty = running
                        ? _('The running config has no external controller, so nodes cannot be shown. Fill in the API listen address under Mixin Config → External Control Config, then reload the service.')
                        : _('The core is not running. Choose a subscription and start the service first.');
                });
            }
            if (cfg?.mode) {
                state.mode = String(cfg.mode).toLowerCase();
            }
        }).then(() => {
            if (!state.popover) {
                draw();
            }
        });
    };

    // 主控指定入口与喵窝版节点：页面打开、切回来时取一次（换订阅后节点也会变）
    const refreshExtras = () => Promise.all([
        L.resolveDefault(meowx.entryOverrides(), []),
        L.resolveDefault(meowx.mesh('vianodes'), {})
    ]).then(([entries, via]) => {
        state.entries = new Map();
        for (const e of entries) {
            const names = e.names && typeof e.names == 'object' ? e.names : {};
            const text = _('Panel-assigned entry: %s').format(e.ips.map((ip) => (names[ip] ? `${names[ip]} (${ip})` : ip)).join(', '));
            for (const n of Array.isArray(e.nodes) ? e.nodes : []) {
                state.entries.set(n, text);
            }
        }
        state.via = new Map((via?.nodes ?? []).map((x) => [x.name, x.server]));
        if (!state.popover) {
            draw();
        }
        return refreshMesh();
    });

    const refreshMesh = () => {
        if (state.via.size == 0) {
            return Promise.resolve();
        }
        return L.resolveDefault(meowx.mesh('status'), null).then((st) => {
            if (st) {
                state.meshSt = st;
            }
            drawPopover();
        });
    };

    let timer = null, meshTimer = null;
    root.start = () => {
        if (!timer) {
            timer = setInterval(() => {
                if (!document.hidden && root.isConnected && root.offsetParent !== null) {
                    refresh();
                }
            }, REFRESH_MS);
            meshTimer = setInterval(() => {
                if (!document.hidden && root.isConnected && root.offsetParent !== null) {
                    refreshMesh();
                }
            }, MESH_MS);
        }
        return Promise.all([refresh(), refreshExtras()]);
    };
    root.stop = () => {
        clearInterval(timer);
        clearInterval(meshTimer);
        timer = meshTimer = null;
        closePopover();
    };

    draw();
    return root;
}

return baseclass.extend({
    load: function () {
        return Promise.all([
            L.resolveDefault(meowx.api('GET', '/proxies'), {}),
            L.resolveDefault(meowx.api('GET', '/configs'), {})
        ]);
    },
    render: function (data) {
        this.page = renderPage({ proxies: data[0]?.proxies, mode: data[1]?.mode ? String(data[1].mode).toLowerCase() : '' });
        const map = E('div', { id: 'cbi-meowx', class: 'cbi-map' });
        // 第一次打开时 main.js 不调 onShow（只在切回来时调）：这里就开始轮询，顺带取入口与喵窝版节点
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
