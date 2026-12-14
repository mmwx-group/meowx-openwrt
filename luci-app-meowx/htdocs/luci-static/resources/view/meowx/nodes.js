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

// 回程奖牌（五角星）与解锁（开锁 / 闭锁）：无底纯色小图标，同 iOS 的 BadgeGlyph
const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.1l-5.9 3.3 1.3-6.5-4.9-4.6 6.6-.8z"/></svg>';
const LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 10V7.5a5 5 0 0 1 10 0V10h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2.3 0h5.4V7.5a2.7 2.7 0 0 0-5.4 0z"/></svg>';
const UNLOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.5 10h11a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zM7 10V7.5a5 5 0 0 1 9.9-1h-2.4a2.7 2.7 0 0 0-5.2 1V10z"/></svg>';
// 信息按钮（回程 + 解锁合成一颗）：一大两小三颗四角星芒（同 iOS sparkles、安卓 auto_awesome 的形状）。别换回带圈的 ⓘ：带颜色时像在提示节点出问题
const SPARKLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9.5 4.5Q10.4 11.1 17 12Q10.4 12.9 9.5 19.5Q8.6 12.9 2 12Q8.6 11.1 9.5 4.5zM18.5 1.5Q19 4.5 22 5Q19 5.5 18.5 8.5Q18 5.5 15 5Q18 4.5 18.5 1.5zM18.5 16Q18.9 18.6 21.5 19Q18.9 19.4 18.5 22Q18.1 19.4 15.5 19Q18.1 18.6 18.5 16z"/></svg>';

// 节点小标开关（同 iOS / 安卓「节点小标」：解锁 / 回程 / 转发链入口，缺省全开；喵窝小标没有开关）：只管这一页显不显示，数据照常拉。
// 是每个浏览者自己的偏好，存浏览器，不写进路由器配置
const BADGES_KEY = 'meowx.nodes.badges';
const BADGE_PREFS = [['unlock', () => _('Unlocks')], ['route', () => _('Return routes')], ['entry', () => _('Forwarding-chain entry')]];

function loadBadgePrefs() {
    const prefs = { unlock: true, route: true, entry: true };
    try {
        const saved = JSON.parse(localStorage.getItem(BADGES_KEY) ?? '{}');
        for (const k in prefs) {
            if (typeof saved?.[k] == 'boolean') {
                prefs[k] = saved[k];
            }
        }
    } catch (e) { }
    return prefs;
}

function saveBadgePrefs(prefs) {
    try {
        localStorage.setItem(BADGES_KEY, JSON.stringify(prefs));
    } catch (e) { }
}

const CARRIERS = { telecom: () => _('Carrier: China Telecom'), unicom: () => _('Carrier: China Unicom'), mobile: () => _('Carrier: China Mobile') };

// 解锁检测的服务目录：key、顺序、分类与主控 unlock_catalog.go 一致（同 iOS UnlockCatalog）。info = 地区 · 信息类：
// yes 只表示测到了，展示重点是地区，不算进「解锁 x/y」。目录里没有的 key（主控后加的）归「其他」、名字用 key
const UNLOCK_CATEGORIES = [['streaming', () => _('Unlock category: streaming')], ['ai', () => 'AI'], ['other', () => _('Unlock category: other')]];
const UNLOCK_LIST = [
    ['netflix', 'Netflix', 'streaming'], ['disneyplus', 'Disney+', 'streaming'], ['youtube_premium', 'YouTube Premium', 'streaming'],
    ['prime_video', 'Prime Video', 'streaming'], ['tvb_anywhere', 'TVB Anywhere+', 'streaming'],
    ['iqiyi', () => _('iQIYI International'), 'streaming', true], ['bing', 'Bing', 'other', true],
    ['apple', () => _('Apple region'), 'other', true], ['openai', 'ChatGPT', 'ai'], ['gemini', 'Gemini', 'ai'], ['claude', 'Claude', 'ai'],
    ['wikipedia', () => _('Wikipedia editing'), 'other'], ['google_play', 'Google Play', 'other', true],
    ['google_search', () => _('Google Search without CAPTCHA'), 'other'], ['steam', () => _('Steam currency'), 'other', true],
    ['reddit', 'Reddit', 'other'], ['dazn', 'DAZN', 'streaming'], ['onetrust', () => _('OneTrust region'), 'other', true],
    ['youtube_cdn', 'YouTube CDN', 'streaming', true], ['netflix_cdn', 'Netflix CDN', 'streaming', true],
    ['sdggge', 'SD Gundam G Generation Eternal', 'other'], ['spotify', () => _('Spotify sign-up'), 'streaming']
];
const UNLOCK_META = {};
const UNLOCK_ORDER = {};
UNLOCK_LIST.forEach(([key, label, cat, info], i) => {
    UNLOCK_META[key] = { label: typeof label == 'function' ? label : () => label, cat: cat, info: !!info };
    UNLOCK_ORDER[key] = i;
});

const isUnlocked = (status) => status == 'yes' || status == 'originals_only';

// 徽标三态（同 iOS UnlockCatalog.summary）：只数有「解锁 / 未解锁」二值结论的服务，信息类不进分子分母；全是信息类时按全部条目数
function unlockSummary(list) {
    const checkable = list.filter((e) => !UNLOCK_META[e.service]?.info);
    const pool = checkable.length ? checkable : list;
    const unlocked = pool.filter((e) => isUnlocked(e.status)).length;
    return { unlocked: unlocked, total: pool.length, level: pool.length > 0 && unlocked == pool.length ? 'full' : unlocked > 0 ? 'partial' : 'none' };
}

// 一个服务的结论文字：普通服务「已解锁 · HK」；信息类 yes 时只写地区
function unlockStatus(e) {
    const region = String(e.region ?? '').trim();
    if (UNLOCK_META[e.service]?.info && e.status == 'yes') {
        return { text: region || '—', cls: 'info' };
    }
    const m = {
        yes: [_('Unlock: unlocked'), 'good'], originals_only: [_('Unlock: originals only'), 'mid'], no: [_('Unlock: not unlocked'), 'muted'],
        banned: [_('Unlock: IP banned'), 'bad']
    }[e.status] ?? [_('Unlock: check failed'), 'muted'];
    return { text: region ? `${m[0]} · ${region}` : m[0], cls: m[1] };
}

// 回程 / 解锁取不到时工具条上的一句原因；没登录主控（本来就没有）、取到了都不写
function extrasNote(res) {
    const err = String(res?.error ?? '');
    if (res?.success && !res.stale) {
        return null;
    }
    if (/unknown command/.test(err)) {
        return _('The core is too old to show return routes and unlocks. Update the core (About) to see them.');
    }
    if (/还没有登录|not logged in/i.test(err)) {
        return null;
    }
    if (/unauthorized|会话|登录|expired/i.test(err)) {
        return _('The panel session has expired: sign in again under App Config to show return routes and unlocks.');
    }
    return err ? _('Could not get return routes and unlocks: %s').format(err) : null;
}

// 组卡片按宽度分几列（同 zashboard：每列各自往下排，展开的组只撑高自己那一列）
const COLUMN_MIN = 380;

// 气泡里「现在怎么走」前面的小图标（同 iOS 的含义：直连 / 设备中继 / 中继服务器 / 空闲 / 不可用）
const KIND_ICONS = { direct: '⇄', relay: '⋯', derp: '☁', idle: '☾', unavailable: '!' };

function glyph(cls, svg) {
    const span = E('span', { class: cls });
    span.innerHTML = svg;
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
        popover: null,           // { kind: mesh / info, node, ip, anchor }
        badgePrefs: loadBadgePrefs(),
        extras: { nodes: {} },   // 三网回程奖牌与解锁（rpcd node_extras，缓存 10 分钟）
        columns: 0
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

    // 刚测出来的（30 秒内）优先：先看名字本身（组也可能直接在测速结果里），再看它一路选到的节点；都没有用内核的历史
    const delayOf = (name, url) => {
        const leaf = leafOf(name);
        for (const n of [name, leaf]) {
            const hit = state.delays.get(n);
            if (hit && Date.now() - hit.at < FRESH_MS) {
                return hit.d;
            }
        }
        return lastDelay(state.proxies[leaf], url);
    };

    const isGroupName = (name) => Array.isArray(state.proxies[name]?.all);
    const noteDelay = (name, d) => state.delays.set(name, { d: d, at: Date.now() });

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
            noteDelay(name, +res?.delay || 0);
        }, () => {
            noteDelay(name, 0);
        }).finally(() => {
            state.busy.delete('n:' + name);
            draw();
        });
    };

    // 整组测：内核并发测组里全部成员、回 { 成员: 延迟 }（不通的不在里面）
    // 整组测：内核并发测组里全部成员、回 { 成员: 延迟 }（不通的节点不在里面）。组里的组一起测（它们显示的是各自
    // 当前选中节点的延迟），seen 记已经测过的组：不重复测、组互相引用也不会绕圈
    const testGroup = (group, seen = new Set()) => {
        if (seen.has(group)) {
            return Promise.resolve();
        }
        seen.add(group);
        const url = testUrlOf(group);
        const members = state.proxies[group]?.all ?? [];
        state.busy.add('g:' + group);
        draw();
        const own = meowx.api('GET', `/group/${seg(group)}/delay?url=${encodeURIComponent(url)}&timeout=${TIMEOUT}`).then((res) => {
            const map = res && typeof res == 'object' && !res.message ? res : {};
            for (const name of members) {
                if (name in map) {
                    noteDelay(name, +map[name] || 0);
                } else if (!isGroupName(name) && !BUILTIN.includes(state.proxies[name]?.type)) {
                    noteDelay(name, 0);   // 节点不在结果里 = 不通；组与 DIRECT 这类内置出站不在里面不算超时
                }
            }
        }, () => { });
        const nested = members.filter((m) => m != 'GLOBAL' && isGroupName(m) && !seen.has(m)).map((m) => testGroup(m, seen));
        return Promise.all([own, ...nested]).finally(() => {
            state.busy.delete('g:' + group);
            draw();
        });
    };

    const testAll = () => {
        const groups = groupsInOrder().filter((g) => g != 'GLOBAL');
        const seen = new Set();
        let i = 0;
        const worker = () => (i < groups.length ? testGroup(groups[i++], seen).then(worker) : Promise.resolve());
        return Promise.all([worker(), worker()]).then(refresh);
    };

    const setMode = (mode) => act(() => meowx.setMode(mode).then(() => {
        state.mode = mode;
    }));

    // ---- 气泡（喵窝链路 / 回程与解锁）：同一时间只开一个，点外面 / Esc 关 ----

    const closePopover = () => {
        state.popover = null;
        pop.classList.remove('is-open');
    };

    const meshContent = (p) => {
        const info = meowx.meshViaInfo(p.ip, state.meshSt, state.meshPaths);
        const children = [
            E('div', { class: 'mx-meshpop__title' }, [glyph('mx-meshpop__glyph', MESH_SVG), E('span', {}, p.node)]),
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
        return children;
    };

    // 节点的回程 / 解锁数据，按「节点小标」开关过滤：关掉的那项当作没有（不参与信息按钮取色、气泡里也没有那一段）。
    // tone = 两者里好的那一档（同 iOS NodeInfoBadge）：金 = 金牌回程或全部解锁，绿 = 部分解锁，灰 = 只有银牌 / 一个都没解锁；
    // 两种都没有 → null，不画信息按钮
    const nodeInfo = (name) => {
        const x = state.extras.nodes?.[name];
        const medal = state.badgePrefs.route && (x?.medal == 'gold' || x?.medal == 'silver') ? x : null;
        const unlocks = state.badgePrefs.unlock && Array.isArray(x?.unlocks) && x.unlocks.length > 0 ? x.unlocks : null;
        if (!medal && !unlocks) {
            return null;
        }
        const level = unlocks ? unlockSummary(unlocks).level : null;
        const tone = medal?.medal == 'gold' || level == 'full' ? 'gold' : level == 'partial' ? 'green' : 'gray';
        return { medal: medal, unlocks: unlocks, tone: tone };
    };

    // 三网回程一段（同 iOS ReturnRoutesDetail 的 sectionTitle 版）：头行「回程」+ 金牌 / 银牌，三行「电信 / 联通 / 移动  线路类型  地区」，优质线路标出来
    const medalSection = (x) => {
        const gold = x.medal == 'gold';
        const routes = Array.isArray(x.routes) ? x.routes : [];
        return E('div', { class: 'mx-xpop__section' }, [
            E('div', { class: 'mx-meshpop__title mx-xpop__head' }, [
                glyph('mx-xglyph ' + (gold ? 'is-gold' : 'is-silver'), STAR_SVG), E('span', {}, _('Return routes')),
                E('span', { class: 'mx-xpop__tag ' + (gold ? 'is-gold' : 'is-silver') }, gold ? _('Gold medal') : _('Silver medal'))
            ]),
            routes.length == 0
                ? E('div', { class: 'mx-xpop__empty' }, _('No return route data'))
                : E('div', { class: 'mx-xpop__list' }, routes.map((r) => E('div', { class: 'mx-xpop__row' }, [
                    E('span', { class: 'mx-xpop__carrier' }, CARRIERS[r.carrier]?.() ?? r.carrier ?? ''),
                    E('span', { class: 'mx-xpop__route' + (r.gold ? ' is-gold' : '') }, r.route_type || '—'),
                    r.gold ? E('span', { class: 'mx-xpop__tag is-gold' }, _('Premium return route')) : '',
                    E('span', { class: 'mx-xpop__region' }, r.region || '')
                ]))),
            E('div', { class: 'mx-meshpop__note' }, _('Gold: at least one premium return route (CN2 GIA / CTG GIA / 9929 / CMIN2 / 163 PP). Judged by the panel.'))
        ]);
    };

    // 解锁一段（同 iOS UnlockDetail 的 sectionTitle 版）：头行「解锁」+「解锁 x/y」，按流媒体 / AI / 其他分组列服务与结论。
    // 头行那把锁：全部解锁金、部分解锁绿、没有解锁灰（同信息按钮那一套）
    const unlockSection = (list) => {
        const sum = unlockSummary(list);
        const groups = {};
        for (const e of [...list].sort((a, b) => (UNLOCK_ORDER[a.service] ?? 999) - (UNLOCK_ORDER[b.service] ?? 999))) {
            const cat = UNLOCK_META[e.service]?.cat ?? 'other';
            (groups[cat] = groups[cat] ?? []).push(e);
        }
        const children = [E('div', { class: 'mx-meshpop__title mx-xpop__head' }, [
            glyph('mx-xglyph is-' + sum.level, sum.level == 'none' ? LOCK_SVG : UNLOCK_SVG), E('span', {}, _('Unlocks')),
            E('span', { class: 'mx-xpop__tag is-' + sum.level }, _('Unlocked %d/%d').format(sum.unlocked, sum.total))
        ])];
        for (const [cat, title] of UNLOCK_CATEGORIES) {
            if (!groups[cat]?.length) {
                continue;
            }
            children.push(E('div', { class: 'mx-xpop__cat' }, title()));
            children.push(E('div', { class: 'mx-xpop__list' }, groups[cat].map((e) => {
                const st = unlockStatus(e);
                return E('div', { class: 'mx-xpop__row' }, [
                    E('span', { class: 'mx-xpop__service' }, UNLOCK_META[e.service]?.label?.() ?? e.service),
                    E('span', { class: 'mx-xpop__status is-' + st.cls }, st.text)
                ]);
            })));
        }
        return E('div', { class: 'mx-xpop__section' }, children);
    };

    // 信息按钮的气泡：最上面节点名只写一次，下面「回程」「解锁」两段；只有一种数据（或另一项被开关关掉）时只有那一段
    const infoContent = (p) => {
        const info = nodeInfo(p.node);
        return [
            E('div', { class: 'mx-meshpop__title' }, E('span', {}, p.node)),
            info?.medal ? medalSection(info.medal) : '',
            info?.unlocks ? unlockSection(info.unlocks) : ''
        ];
    };

    const drawPopover = () => {
        const p = state.popover;
        if (!p) {
            return;
        }
        pop.replaceChildren(...(p.kind == 'info' ? infoContent(p) : meshContent(p)));
        pop.classList.toggle('is-wide', p.kind == 'info' && !!nodeInfo(p.node)?.unlocks);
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

    const openPopover = (kind, node, anchor) => {
        if (state.popover?.node == node && state.popover.kind == kind) {
            closePopover();
            return;
        }
        state.popover = { kind: kind, node: node, ip: state.via.get(node), anchor: anchor };
        drawPopover();
        if (kind != 'mesh') {
            return;
        }
        // 喵窝：打开时取一次本机的实时状态与主控汇总（同 iOS 气泡的 .task）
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
        if (state.popover && !ev.target.closest?.('.mx-meshpop') && !ev.target.closest?.('.mx-xbadge')) {
            closePopover();
        }
        if (!ev.target.closest?.('.mx-nodes__badgemenu')) {
            badgeMenu.classList.remove('is-open');
        }
    });
    document.addEventListener('keydown', (ev) => {
        if (ev.key == 'Escape') {
            closePopover();
            badgeMenu.classList.remove('is-open');
        }
    });

    // ---- 画 ----

    // 节点名旁的一排小标（同 iOS 的顺序）：喵窝 → 主控指定入口 → 信息按钮（回程 + 解锁合成一颗）。主控下发了才有，没有的不画、不留位
    const badge = (kind, name, cls, svg, title) => {
        const btn = E('button', {
            type: 'button', class: 'mx-xbadge ' + cls, 'data-node': name, 'data-kind': kind, title: title, 'aria-label': title,
            click: (ev) => {
                ev.stopPropagation();
                badgeMenu.classList.remove('is-open');
                openPopover(kind, name, ev.currentTarget);
            }
        });
        btn.innerHTML = svg;
        return btn;
    };

    const badges = (name) => {
        const out = [];
        if (state.via.has(name)) {
            out.push(badge('mesh', name, 'is-mesh', MESH_SVG, _('Via MeowNest — tap to see the path')));
        }
        const entry = state.badgePrefs.entry ? state.entries.get(name) : null;
        if (entry) {
            out.push(E('span', { class: 'mx-nbadge', title: entry }, _('Assigned entry')));
        }
        const info = nodeInfo(name);
        if (info) {
            out.push(badge('info', name, 'is-' + info.tone, SPARKLE_SVG, _('Return routes and unlocks — tap for details')));
        }
        return out;
    };

    // 「节点小标」下拉：三个开关，点一项就地切换、马上重画（菜单只建一次，工具条重画时原样挪过去，开着的不会被 5 秒的刷新关掉）
    const badgeMenu = E('div', { class: 'mx-menu', role: 'menu', 'aria-label': _('Node badges') }, [
        E('div', { class: 'mx-menu__group' }, _('Node badges')),
        ...BADGE_PREFS.map(([key, title]) => E('button', {
            type: 'button', class: 'mx-menu__item mx-nodes__badgeopt' + (state.badgePrefs[key] ? ' is-checked' : ''),
            role: 'menuitemcheckbox', 'aria-checked': state.badgePrefs[key] ? 'true' : 'false',
            click: (ev) => {
                const on = !state.badgePrefs[key];
                state.badgePrefs[key] = on;
                saveBadgePrefs(state.badgePrefs);
                ev.currentTarget.classList.toggle('is-checked', on);
                ev.currentTarget.setAttribute('aria-checked', on ? 'true' : 'false');
                closePopover();
                draw();
            }
        }, title()))
    ]);
    // 点击不拦冒泡：页面上的点击监听顺带把开着的气泡关掉（点在菜单里不会关菜单）
    const badgeMenuWrap = E('div', { class: 'mx-nodes__badgemenu' }, [
        E('button', {
            type: 'button', class: 'cbi-button', 'aria-haspopup': 'menu',
            click: () => badgeMenu.classList.toggle('is-open')
        }, _('Node badges')),
        badgeMenu
    ]);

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
                    badgeMenuWrap,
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
            modeSeg,
            state.extrasNote ? E('div', { class: 'mx-po0__note' }, state.extrasNote) : ''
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
                const busy = state.busy.has('n:' + member) || state.busy.has('g:' + member) || testing;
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
                        E('span', { class: 'mx-nnode__badges' }, ((marks) => [
                            ...marks,
                            // 协议名只在没有小标时写（窄列里小标、入口、协议、延迟挤一行会把协议名截成一两个字）
                            isGroup ? E('span', { class: 'mx-nbadge is-muted' }, _('Proxy group (member)'))
                                : (marks.length == 0 && p && !BUILTIN.includes(p.type) ? E('span', { class: 'mx-nnode__type' }, p.type) : '')
                        ])(badges(member))),
                        E('button', {
                            type: 'button', class: 'mx-ndelay ' + delayClass(d) + (busy ? ' is-busy' : ''), title: _('Test latency'),
                            disabled: busy ? '' : null,
                            click: (ev) => {
                                ev.stopPropagation();
                                // 组里的组：测它（连同它里面的组），显示的是它当前选中节点的延迟
                                (isGroup ? testGroup(member) : testNode(member, url)).then(refresh);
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
        // 分列：按列表宽度算列数，组按顺序轮流放进各列（左右读下来还是订阅里的顺序）
        const n = Math.max(1, Math.min(4, Math.floor((list.clientWidth + 16) / (COLUMN_MIN + 16)) || 1));
        state.columns = n;
        const cols = Array.from({ length: n }, () => E('div', { class: 'mx-ncol' }));
        groups.forEach((g, i) => cols[i % n].appendChild(drawGroup(g)));
        list.replaceChildren(...cols);
        if (state.popover) {
            // 小标被重画了：气泡跟到新的那个上，找不到就关
            const anchor = [...list.querySelectorAll('.mx-xbadge')].find((x) => x.dataset.node == state.popover.node && x.dataset.kind == state.popover.kind);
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
        L.resolveDefault(meowx.mesh('vianodes'), {}),
        meowx.nodeExtras(false)
    ]).then(([entries, via, extras]) => {
        if (extras?.success) {
            state.extras = { nodes: extras.nodes ?? {} };
        }
        state.extrasNote = extrasNote(extras);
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

    // 列宽跟着页面宽度变：列数变了才重画（气泡开着时等它关了再说）
    if (window.ResizeObserver) {
        new ResizeObserver(() => {
            const n = Math.max(1, Math.min(4, Math.floor((list.clientWidth + 16) / (COLUMN_MIN + 16)) || 1));
            if (n != state.columns && !state.popover) {
                draw();
            }
        }).observe(list);
    }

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
