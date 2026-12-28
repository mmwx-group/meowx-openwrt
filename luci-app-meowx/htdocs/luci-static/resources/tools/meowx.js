'use strict';
'require baseclass';
'require uci';
'require fs';
'require rpc';
'require request';
'require ui';

const callRCList = rpc.declare({
    object: 'rc',
    method: 'list',
    params: ['name'],
    expect: { '': {} }
});

const callRCInit = rpc.declare({
    object: 'rc',
    method: 'init',
    params: ['name', 'action'],
    expect: { '': {} }
});

const callFileWrite = rpc.declare({
    object: 'file',
    method: 'write',
    params: ['path', 'data', 'append', 'mode']
});

const callMeowXVersion = rpc.declare({
    object: 'luci.meowx',
    method: 'version',
    expect: { '': {} }
});

const callMeowXProfile = rpc.declare({
    object: 'luci.meowx',
    method: 'profile',
    params: ['defaults'],
    expect: { '': {} }
});

const callMeowXUpdateSubscription = rpc.declare({
    object: 'luci.meowx',
    method: 'update_subscription',
    params: ['section_id'],
    expect: { '': {} }
});

const callMeowXAPI = rpc.declare({
    object: 'luci.meowx',
    method: 'api',
    params: ['method', 'path', 'query', 'body'],
    expect: { '': {} }
});

const callMeowXEntryPinNotice = rpc.declare({
    object: 'luci.meowx',
    method: 'entry_pin_notice',
    params: ['action', 'panel', 'chain_id'],
    expect: { notices: [] }
});

const callMeowXGetIdentifiers = rpc.declare({
    object: 'luci.meowx',
    method: 'get_identifiers',
    expect: { '': {} }
});

const callMeowXDebug = rpc.declare({
    object: 'luci.meowx',
    method: 'debug',
    expect: { '': {} }
});

const homeDir = '/etc/meowx';
const profilesDir = `${homeDir}/profiles`;
const subscriptionsDir = `${homeDir}/subscriptions`;
const mixinFilePath = `${homeDir}/mixin.yaml`;
const runDir = `${homeDir}/run`;
const runProfilePath = `${runDir}/config.yaml`;
const providersDir = `${runDir}/providers`;
const ruleProvidersDir = `${providersDir}/rule`;
const proxyProvidersDir = `${providersDir}/proxy`;
const logDir = `/var/log/meowx`;
const appLogPath = `${logDir}/app.log`;
const coreLogPath = `${logDir}/core.log`;
const debugLogPath = `${logDir}/debug.log`;
const nftDir = `${homeDir}/nftables`;

const callMeowXRefreshSubscription = rpc.declare({
    object: 'luci.meowx',
    method: 'refresh_subscription',
    params: ['section_id'],
    expect: { '': {} }
});

const callMeowXSwitchProfile = rpc.declare({
    object: 'luci.meowx',
    method: 'switch_profile',
    params: ['profile'],
    expect: { '': {} }
});

const callMeowXAddSubscription = rpc.declare({
    object: 'luci.meowx',
    method: 'add_subscription',
    params: ['url', 'name'],
    expect: { '': {} }
});

const callMeowXPanelStatus = rpc.declare({
    object: 'luci.meowx',
    method: 'panel_status',
    params: [],
    expect: { '': {} }
});

const callMeowXPanelLogin = rpc.declare({
    object: 'luci.meowx',
    method: 'panel_login',
    params: ['link'],
    expect: { '': {} }
});

const callMeowXPanelLogout = rpc.declare({
    object: 'luci.meowx',
    method: 'panel_logout',
    params: [],
    expect: { '': {} }
});

const callMeowXPanelProfile = rpc.declare({
    object: 'luci.meowx',
    method: 'panel_profile',
    params: [],
    expect: { '': {} }
});

const callMeowXPanelSubscriptions = rpc.declare({
    object: 'luci.meowx',
    method: 'panel_subscriptions',
    params: [],
    expect: { '': {} }
});

const callMeowXCheckUpdate = rpc.declare({
    object: 'luci.meowx',
    method: 'check_update',
    expect: { '': {} }
});

const callMeowXUpgrade = rpc.declare({
    object: 'luci.meowx',
    method: 'upgrade',
    expect: { '': {} }
});

const callMeowXCheckCoreUpdate = rpc.declare({
    object: 'luci.meowx',
    method: 'check_core_update',
    expect: { '': {} }
});

const callMeowXUpgradeCore = rpc.declare({
    object: 'luci.meowx',
    method: 'upgrade_core',
    expect: { '': {} }
});

const callMeowXUpgradeStatus = rpc.declare({
    object: 'luci.meowx',
    method: 'upgrade_status',
    expect: { '': {} }
});

const callMeowXDashboardStatus = rpc.declare({
    object: 'luci.meowx',
    method: 'dashboard_status',
    params: ['ui', 'name'],
    expect: { '': {} }
});

const callMeowXLastError = rpc.declare({
    object: 'luci.meowx',
    method: 'last_error',
    expect: { '': {} }
});

const callMeowXPo0 = rpc.declare({
    object: 'luci.meowx',
    method: 'po0',
    params: ['action', 'address', 'token', 'index', 'note', 'service_id', 'slot', 'version'],
    expect: { '': {} }
});

const callMeowXPo0Panel = rpc.declare({
    object: 'luci.meowx',
    method: 'po0_panel',
    params: ['action', 'key', 'address', 'token', 'slot', 'enabled', 'version', 'service_id'],
    expect: { '': {} }
});

const callMeowXGgy = rpc.declare({
    object: 'luci.meowx',
    method: 'ggy',
    params: ['action', 'token', 'index', 'note'],
    expect: { '': {} }
});

const callMeowXMkcloud = rpc.declare({
    object: 'luci.meowx',
    method: 'mkcloud',
    params: ['action', 'hosting_id', 'key'],
    expect: { '': {} }
});

const callMeowXAkile = rpc.declare({
    object: 'luci.meowx',
    method: 'akile',
    params: ['action', 'key', 'port', 'rule_id', 'name', 'label', 'index'],
    expect: { '': {} }
});

const callMeowXMesh = rpc.declare({
    object: 'luci.meowx',
    method: 'mesh',
    params: ['action', 'settings'],
    expect: { '': {} }
});

const callMeowXNodeExtras = rpc.declare({
    object: 'luci.meowx',
    method: 'node_extras',
    params: ['force'],
    expect: { '': {} }
});

const callMeowXSetMode = rpc.declare({
    object: 'luci.meowx',
    method: 'set_mode',
    params: ['mode'],
    expect: { '': {} }
});

const callMeowXGhproxy = rpc.declare({
    object: 'luci.meowx',
    method: 'ghproxy',
    params: ['action'],
    expect: { '': {} }
});

function formatBytes(n) {
    n = +n;
    if (!isFinite(n) || n < 0) {
        return '';
    }
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
        n /= 1024;
        i++;
    }
    return (i == 0 || n >= 100 ? Math.round(n) : n.toFixed(1)) + ' ' + units[i];
}

// 后端给的原因句末带英文句号，套进翻译句子前去掉，免得出现「….。」
function stripPeriod(text) {
    return String(text ?? '').replace(/[.。]\s*$/, '');
}

function relativeTime(ts) {
    const diff = Math.max(0, Date.now() / 1000 - (+ts));
    if (diff < 60) {
        return _('just now');
    }
    if (diff < 3600) {
        return _('%d min ago').format(Math.floor(diff / 60));
    }
    if (diff < 86400) {
        return _('%d h ago').format(Math.floor(diff / 3600));
    }
    return _('%d days ago').format(Math.floor(diff / 86400));
}

// po0 / GGY 加白结果的时间（规格 po0-ggy-results.md §1.1）：刚刚 / N 分钟前 / 当天写 HH:mm / 跨天写日期
function reportTime(ts) {
    const t = +ts;
    if (!(t > 0)) {
        return '';
    }
    const diff = Math.max(0, Date.now() / 1000 - t);
    if (diff < 60) {
        return _('just now');
    }
    if (diff < 3600) {
        return _('%d min ago').format(Math.floor(diff / 60));
    }
    const d = new Date(t * 1000), now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (d.toDateString() == now.toDateString()) {
        return hm;
    }
    const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    return (d.getFullYear() == now.getFullYear() ? md : `${d.getFullYear()}-${md}`) + ' ' + hm;
}

// ---------- 管理员自选转发链入口（规格 miaomiaowuC/Design/entry-pick.md） ----------
// 首页「主控指定入口」卡 30 秒整张重画一次：每条链的展开、测延迟结果、正在进行的操作记在这里
// （键「主控|chainId」），重画后照旧
const entryUI = new Map();
// 固定的入口自动回退的提示：内核经 hook 交给 realtime_cli.uc 写进状态文件，entryOverrides() 顺带取（rpcd entry_pin_notice）
let entryNotices = [];

function entryUIState(key) {
    let st = entryUI.get(key);
    if (!st) {
        st = { open: false, probed: false, probing: false, busy: '', probe: null, error: '' };
        entryUI.set(key, st);
    }
    return st;
}

// 入口组策略原文 → 显示文字；认不得的原样
function entryStrategyText(s) {
    const known = {
        round_robin: _('Round robin across entries'),
        lowest_latency: _('Lowest-latency entry first'),
        priority: _('Primary / backup entries'),
        least_conn: _('Fewest connections first'),
        weighted: _('Weighted entries'),
        percentage: _('By remaining traffic'),
        cycle: _('By billing cycle')
    };
    return known[s] ?? s;
}

// 总延迟（本机 + 到出口）的颜色：< 80 绿、80–200 橙、更慢或超时红
function entryDelayClass(ms) {
    return ms == null ? 'is-slow' : ms < 80 ? 'is-good' : ms <= 200 ? 'is-mid' : 'is-slow';
}

// 链里一个入口的显示名：主控给的名称（names / 候选的 name），没有写 IP
function entryLabel(chain, ip) {
    const n = chain.names?.[ip] ?? chain.candidates.find((x) => x.ip == ip)?.name;
    return typeof n == 'string' && n.trim() ? n.trim() : ip;
}

// 内核 /meowx/entries 的记录按（主控, chainId）归并成链：只有带 candidates 的（= 管理员账号的连接）才归并，
// 其余原样交回（普通用户 / 只有订阅链接时卡片与以前一样）
function entryChains(entries) {
    const chains = new Map();
    const plain = [];
    const str = (v) => (typeof v == 'string' ? v.trim() : '');
    for (const e of entries) {
        const candidates = (Array.isArray(e.candidates) ? e.candidates : []).filter((x) => x && typeof x.ip == 'string' && x.ip != '');
        if (!candidates.length || !(+e.chainId > 0)) {
            plain.push(e);
            continue;
        }
        const key = `${e.source ?? ''}|${+e.chainId}`;
        let c = chains.get(key);
        if (!c) {
            c = { key: key, source: e.source ?? '', chainId: +e.chainId, group: '', strategy: '', nodes: [], ips: [], names: {}, candidates: [], pinned: null };
            chains.set(key, c);
        }
        c.group = c.group || str(e.group);
        c.strategy = c.strategy || str(e.strategy);
        for (const n of Array.isArray(e.nodes) ? e.nodes : []) {
            if (typeof n == 'string' && n != '' && !c.nodes.includes(n)) {
                c.nodes.push(n);
            }
        }
        for (const ip of e.ips) {
            if (!c.ips.includes(ip)) {
                c.ips.push(ip);
            }
        }
        if (e.names && typeof e.names == 'object') {
            Object.assign(c.names, e.names);
        }
        for (const x of candidates) {
            if (!c.candidates.some((y) => y.ip == x.ip)) {
                c.candidates.push(x);
            }
        }
        if (!c.pinned && e.pinned && typeof e.pinned.ip == 'string') {
            c.pinned = e.pinned;
        }
    }
    return { chains: [...chains.values()], plain: plain };
}

// meowx-core 回来的失败原因里认得的几句换成翻译（其它原样，如「HTTP 502」、连接错误）
function whitelistReason(text) {
    const known = {
        '应答无法解析': _('Unparseable response'),
        '连不上：超时': _('Connection timed out'),
        'token 或 serviceId 不对': _('Wrong token or serviceId'),
        'HTTP 401（被 Cloudflare 拦截）': _('%s (blocked by Cloudflare)').format('HTTP 401'),
        'HTTP 403（被 Cloudflare 拦截）': _('%s (blocked by Cloudflare)').format('HTTP 403')
    };
    return known[text] ?? stripPeriod(text);
}

// 一台 po0 上一次的结果 → { text, cls }（cls：is-ok 绿 / is-warn 黄 / is-failed 红）。
// entries 为 null = po0 的应答里没有名单（老版 po0 只回个确认，规格 §1.1「缺字段时信 200」）
function po0ResultText(r) {
    const count = (r) => (r.limit != null ? `${(r.entries ?? []).length}/${+r.limit}` : `${(r.entries ?? []).length}`);
    switch (r.kind) {
    case 'success':
        // 有 limit 才带「条数/limit」；没有名单时只写「已加白」
        return { text: r.limit != null && Array.isArray(r.entries) ? _('Whitelisted · %s').format(count(r)) : _('Whitelisted'), cls: 'is-ok' };
    case 'disabled':
        return { text: _('The po0 firewall is not enabled'), cls: 'is-warn' };
    case 'notApplied':
        return { text: _('Whitelist not in effect · %s').format(count(r)), cls: 'is-warn' };
    case 'slotConflict':
        return { text: _('Slot conflict: this IP already holds another slot on this po0. Delete the old slot in the po0 dashboard first.'), cls: 'is-failed' };
    case 'invalidToken':
        return { text: whitelistReason(r.message) || _('Invalid token'), cls: 'is-failed' };   // v2 带原因，v1 没有
    }
    return { text: _('Failed: %s').format(whitelistReason(r.message) || _('Operation failed')), cls: 'is-failed' };
}

// ---------- po0 的两个接口版本（规格 miaomiaowuC/Design/po0-v2-clients.md）：v1 填上报地址，v2 填 serviceId ----------

// 粘进来的整条上报链接 → { version, address 或 serviceId, token（不带 @槽位）, slot }；不是链接回 null，是链接但不对回 { error }。
// v2 只收 https://console.po0.io/…/firewall.php，参数顺序不限、多余的忽略（同 meowx-core 的 po0ParseLink）
function parsePo0Link(text) {
    text = String(text ?? '');
    text = (text.match(/https?:\/\/\S+/i)?.[0] ?? text).trim();   // 框里原来有字、没全选就粘的也认
    if (!/\/firewall\.php|\/api\/firewall\//.test(text)) {
        return null;
    }
    let url;
    try {
        url = new URL(text);
    } catch (e) {
        return { error: _('Invalid link') };
    }
    const out = {};
    let token;
    if (url.pathname.endsWith('/firewall.php')) {
        if (url.protocol != 'https:' || url.host != 'console.po0.io') {
            return { error: _('A v2 link has to start with https://console.po0.io/') };
        }
        out.version = 'v2';
        out.serviceId = (url.searchParams.get('serviceId') ?? '').trim();
        if (!validServiceId(out.serviceId)) {
            return { error: _('The serviceId in the link is missing or invalid') };
        }
        token = url.searchParams.get('token');
    } else {
        // 主机照原文取（URL 会去掉缺省端口、改写法），规范化在 meowx-core 里做
        const m = text.match(/^https?:\/\/([^\/?#@]+)\/api\/firewall\/([^\/?#]+)\/add\/?(?:[?#].*)?$/i);
        if (!m) {
            return { error: _('Invalid link') };
        }
        out.version = 'v1';
        out.address = m[1];
        token = m[2];
    }
    const t = String(token ?? '').trim().match(/^(pgnfw_[A-Za-z0-9_-]{4,200})(?:@([0-9]{1,2}))?$/);
    out.slot = url.searchParams.get('slot') ?? t?.[2] ?? '';
    if (!t || !/^[0-9]{0,2}$/.test(out.slot)) {
        return { error: _('The token or slot in the link is missing or invalid') };
    }
    out.token = t[1];
    return out;
}

function validServiceId(text) {
    return /^[0-9]{1,16}$/.test(text) && Number(text) > 0 && Number(text) <= Number.MAX_SAFE_INTEGER;
}

// 列表里这一台的去处：v1 写地址，v2 的主机全都一样、写 serviceId
function po0Endpoint(server, address) {
    return server.version == 'v2' ? `v2 · serviceId ${server.service_id ?? '-'}` : address;
}

// 选中的版本缺地址 / serviceId / token 所以这台不报（不会悄悄换另一个版本）；不缺回空串
function po0MissingText(missing) {
    switch (missing) {
    case 'address': return _('Not reported: no report address');
    case 'service_id': return _('Not reported: no serviceId');
    case 'token': return _('Not reported: no token');
    }
    return '';
}

// 地址 / serviceId / token 几个框都认整条上报链接：框里恢复成粘之前的内容，拆出来的交给 onLink 填
function watchPo0Link(inputs, onLink, fail) {
    for (const input of inputs) {
        let typed = input.value;
        input.addEventListener('input', () => {
            const link = parsePo0Link(input.value);
            if (!link) {
                typed = input.value;
            } else if (link.error) {
                fail(link.error);
            } else {
                input.value = typed;
                onLink(link);
            }
        });
    }
}

// 「接口版本」分段控件：onChange(version) 只在用户点的时候叫；node.value 是当前的，node.select(v) 改选中的
function po0VersionSegment(value, onChange) {
    const node = E('div', { class: 'mx-seg mx-po0__version', role: 'radiogroup', 'aria-label': _('po0 API version') });
    const items = ['v1', 'v2'].map((v) => E('button', {
        type: 'button',
        class: 'mx-seg__item',
        role: 'radio',
        click: () => { node.select(v); onChange(v); }
    }, v));
    node.select = (v) => {
        node.value = v;
        items.forEach((item, i) => {
            const on = ['v1', 'v2'][i] == v;
            item.classList.toggle('is-active', on);
            item.setAttribute('aria-checked', on ? 'true' : 'false');
        });
    };
    node.append(...items);
    node.select(value);
    return node;
}

function po0V2Hint() {
    return _('v2 whitelists through Cloudflare, which may see a different public IP than the one used to connect to nodes (common on cellular networks), so nodes may stay unreachable after whitelisting.');
}

// GGY 一个 token 上一次的结果（老内核没有 kind：按 ok / invalid 推）
function ggyResultText(r) {
    const kind = r.kind || (r.ok ? 'success' : (r.invalid ? 'invalidToken' : 'failed'));
    if (kind == 'success') {
        return { text: r.msg ? _('Whitelisted · %s').format(r.msg) : _('Whitelisted'), cls: 'is-ok' };
    }
    if (kind == 'invalidToken') {
        return { text: _('Token invalid or expired'), cls: 'is-failed' };
    }
    return { text: _('Failed: %s').format(whitelistReason(r.error) || _('Operation failed')), cls: 'is-failed' };
}

// 结果行：文字 + 上次上报时间；还没报过写「还没上报」
function whitelistResultLine(result, describe) {
    if (!result) {
        return E('div', { class: 'mx-ggy__result' }, _('Not reported yet'));
    }
    const d = describe(result);
    const when = reportTime(result.at);
    return E('div', { class: 'mx-ggy__result ' + d.cls, title: d.text }, d.text + (when ? ' · ' + when : ''));
}

// 同段判断（同 meowx-core 的 po0SameC24）：相等算；任一边以 /24 结尾时前三段相同算；IPv6 只按全等
function po0SameC24(a, b) {
    a = String(a ?? '').trim();
    b = String(b ?? '').trim();
    if (!a || !b) {
        return false;
    }
    if (a == b) {
        return true;
    }
    if (!a.endsWith('/24') && !b.endsWith('/24')) {
        return false;
    }
    const pa = a.replace(/\/24$/, '').split('.'), pb = b.replace(/\/24$/, '').split('.');
    return pa.length == 4 && pb.length == 4 && pa[0] == pb[0] && pa[1] == pb[1] && pa[2] == pb[2];
}

// 槽位气泡：锚定在「查看槽位」按钮上的浮层，点外面 / Esc 关；同一时间只开一个
function closePo0Popovers(except) {
    document.querySelectorAll('.mx-po0pop.is-open').forEach((pop) => {
        if (pop != except) {
            pop.classList.remove('is-open');
            pop.previousElementSibling?.setAttribute('aria-expanded', 'false');
        }
    });
}

let po0PopoverListening = false;

function listenPo0Popovers() {
    if (po0PopoverListening) {
        return;
    }
    po0PopoverListening = true;
    document.addEventListener('click', (ev) => {
        if (!ev.target.closest?.('.mx-po0slots')) {
            closePo0Popovers(null);
        }
    });
    document.addEventListener('keydown', (ev) => {
        if (ev.key == 'Escape') {
            closePo0Popovers(null);
        }
    });
}

// 气泡内容（规格 §2）：标题、概况、名单（槽位 / 本机 / 空位）、底部三行；没有 200 的结果时只有那句结果与时间
function renderPo0Slots(title, result) {
    listenPo0Popovers();
    const children = [E('div', { class: 'mx-po0pop__title' }, title)];
    const when = result ? reportTime(result.at) : '';
    if (!result || result.enabled == null) {
        const d = result ? po0ResultText(result) : { text: _('Not reported yet'), cls: '' };
        children.push(E('div', { class: 'mx-po0pop__summary ' + d.cls }, d.text));
        if (when) {
            children.push(E('div', { class: 'mx-po0pop__foot' }, _('Last reported: %s').format(when)));
        }
    } else {
        // 应答里没有名单（entries 为 null）就不画名单与空位；没有 current_ip 时 po0SameC24 不会命中，不标「本机」
        const hasList = Array.isArray(result.entries);
        const entries = result.entries ?? [];
        const limit = hasList && +result.limit > 0 ? +result.limit : 0;
        children.push(E('div', { class: 'mx-po0pop__summary' }, !result.enabled
            ? _('Firewall off')
            : !hasList
                ? _('Firewall on')
                : (limit ? _('Firewall on · whitelist %d/%d').format(entries.length, limit) : _('Firewall on · whitelist %d').format(entries.length))));
        const rows = entries.map((e) => {
            const mine = po0SameC24(e.ip, result.current_ip);
            return E('li', { class: 'mx-po0pop__entry' + (mine ? ' is-mine' : '') }, [
                E('span', { class: 'mx-po0pop__ip' }, e.ip),
                mine ? E('span', { class: 'mx-po0pop__tag is-mine' }, _('This device')) : '',
                e.slot != null ? E('span', { class: 'mx-po0pop__tag' }, '📌 ' + _('Slot %d').format(e.slot)) : ''
            ]);
        });
        for (let i = entries.length; i < limit; i++) {
            rows.push(E('li', { class: 'mx-po0pop__entry is-empty' }, _('Empty slot')));
        }
        if (rows.length > 0) {
            children.push(E('ul', { class: 'mx-po0pop__list' }, rows));
        }
        const foot = [];
        if (result.current_ip) {
            foot.push(E('div', {}, _('This device\'s public IP: %s').format(result.current_ip)));
        }
        foot.push(E('div', {}, result.slot != null
            ? _('This device uses slot %d').format(result.slot)
            : _('No fixed slot: when the list is full, the entry reported longest ago is pushed out')));
        if (when) {
            foot.push(E('div', {}, _('Last reported: %s').format(when)));
        }
        children.push(E('div', { class: 'mx-po0pop__foot' }, foot));
    }
    const pop = E('div', { class: 'mx-po0pop', role: 'dialog', 'aria-label': title }, children);
    const button = E('button', {
        type: 'button',
        class: 'cbi-button',
        title: _('View slots'),
        'aria-label': _('View slots'),
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
        click: (ev) => {
            ev.stopPropagation();
            const open = !pop.classList.contains('is-open');
            closePo0Popovers(pop);
            pop.classList.toggle('is-open', open);
            button.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
    }, _('Slots'));
    return E('div', { class: 'mx-po0slots' }, [button, pop]);
}

// ---- 喵窝路径（喵窝页「其它设备」与节点页的喵窝小标共用）----

// peer_relay 的「ip:port:vni:N」（或 ip:port:N）→ ip:port
function meshRelayAddr(v) {
    return String(v ?? '').replace(/(:vni)?:[0-9]+$/, '');
}

// 设备名的短名（去掉 MagicDNS 后缀）
function meshShortName(v) {
    return String(v ?? '').replace(/\.$/, '').split('.')[0];
}

function meshLinks(paths) {
    return paths?.paths?.success !== false ? (paths?.paths?.links ?? []) : [];
}

// 一条主控记录的路径文字（direct / peer_relay / derp；没有记录不显示）
function meshLinkPathText(l) {
    if (!l) {
        return '';
    }
    if (l.path == 'direct') {
        return _('Direct');
    }
    if (l.path == 'peer_relay') {
        if (l.via?.name) {
            return (l.via.owner == 'other' ? _('Via %s relay (someone else\'s)') : _('Via %s relay')).format(l.via.name);
        }
        return _('Via device relay');
    }
    if (l.path == 'derp') {
        return _('Via relay server %s').format(l.derp?.name || l.derp?.region_code || '');
    }
    return '';
}

// 本机看到的对端路径（类型以本机实时值为准）：中继设备名先用本机认出的（mesh_cli 的 peer_relay_via：中继 IP 对上
// 某台设备上报的公网端点），再用主控 links 的 via.name，都没有只写「经设备中继」（不带 IP）；中继服务器名从主控补，
// 没有就写区域代码。本机判不出（PeerRelay 为空、没流量）时写「空闲」，不拿主控的旧记录顶上
function meshPeerPathText(p, paths) {
    if (!p.online) {
        return _('Offline');
    }
    const links = meshLinks(paths);
    if (p.peer_relay) {
        const addr = meshRelayAddr(p.peer_relay);
        if (p.peer_relay_via) {
            return _('Via %s relay').format(meshShortName(p.peer_relay_via));
        }
        const l = links.find((x) => x.path == 'peer_relay' && x.via_addr == addr)
            ?? links.find((x) => p.ip && x.b?.ip == p.ip && x.path == 'peer_relay');
        return l?.via?.name ? meshLinkPathText(Object.assign({}, l, { path: 'peer_relay' })) : _('Via device relay');
    }
    if (p.direct) {
        return _('Direct');
    }
    if (p.active === false) {
        return _('Idle');
    }
    if (p.relay) {
        const l = links.find((x) => x.path == 'derp' && x.derp?.region_code == p.relay);
        return _('Via relay server %s').format(l?.derp?.name || p.relay);
    }
    return '';
}

// 节点页喵窝小标的气泡（同 iOS MeshStore.viaInfo，三端一致）：连到哪台（主控记录的名字 → 设备名 → 地址）、
// 现在怎么走（kind：direct / relay / derp / idle / unavailable）+ 一句路径、小字几行、本机认不出中继设备时主控记录的那一句。
// ip：节点的 server（喵窝地址 100.64.x.y）；st：mesh_cli status；paths：mesh_cli paths（可以没有）
function meshViaInfo(ip, st, paths) {
    const links = meshLinks(paths);
    const peer = ip ? (st?.peers ?? []).find((p) => p.ip == ip) : null;
    const link = ip ? links.find((x) => x.b?.ip == ip) : null;
    const target = link?.b?.name || (peer ? meshShortName(peer.name || peer.dns_name) : '') || ip || '?';
    const info = { target: target, ip: ip, kind: 'unavailable', path: '', details: [], panel: null };
    if (!(st?.settings?.enabled && st.backend == 'Running')) {
        info.path = _('MeowNest is not connected');
        return info;
    }
    if (!peer) {
        info.path = _('This server is not in the MeowNest device list');
        return info;
    }
    if (!peer.online) {
        info.path = _('Offline');
        return info;
    }
    info.kind = 'derp';
    info.path = meshPeerPathText(peer, paths);
    if (peer.peer_relay) {
        info.kind = 'relay';
        info.details.push(_('Relay address %s').format(meshRelayAddr(peer.peer_relay)));
    } else if (peer.direct) {
        info.kind = 'direct';
        if (peer.cur_addr) {
            info.details.push(_('Peer address %s').format(peer.cur_addr));
        }
    } else if (peer.active === false) {
        info.kind = 'idle';
        info.path = _('Idle: no packets sent to it recently');
        info.details.push(_('With traffic it goes through a relay server first, while trying a direct connection or a device relay'));
    } else if (peer.relay) {
        info.details.push(_('Relay server region %s').format(peer.relay));
    }
    // 只在本机认不出中继设备、而主控认得出时补一句（三端一致）
    if (info.kind == 'relay' && !peer.peer_relay_via && link?.path == 'peer_relay' && link.via?.name) {
        info.panel = _('Panel record: %s').format(meshLinkPathText(link));
    }
    return info;
}

return baseclass.extend({
    homeDir: homeDir,
    profilesDir: profilesDir,
    subscriptionsDir: subscriptionsDir,
    mixinFilePath: mixinFilePath,
    runDir: runDir,
    runProfilePath: runProfilePath,
    ruleProvidersDir: ruleProvidersDir,
    proxyProvidersDir: proxyProvidersDir,
    appLogPath: appLogPath,
    coreLogPath: coreLogPath,
    debugLogPath: debugLogPath,
    relativeTime: relativeTime,

    status: async function () {
        return (await callRCList('meowx'))?.meowx?.running;
    },

    reload: function () {
        return callRCInit('meowx', 'reload');
    },

    // 服务上次启动 / 重载 / 切换没成功的原因：{ error, time }，没有失败时 error 为空
    lastError: function () {
        return L.resolveDefault(callMeowXLastError(), {});
    },

    // 喵窝：status / save(settings) / apply / install / leave（后三个在路由器后台跑，页面轮询 status）
    mesh: function (action, settings) {
        return callMeowXMesh(action, settings ?? {});
    },

    // 节点的三网回程奖牌与解锁结论（rpcd 缓存 10 分钟）：{ success, features, nodes: { 本地节点名: { medal, routes, unlocks } } }
    nodeExtras: function (force) {
        return L.resolveDefault(callMeowXNodeExtras(!!force), { success: false });
    },

    // 出站模式：正在跑的内核即时切（PATCH /configs），同时记进混入配置（不重载服务），重启后仍是它
    setMode: function (mode) {
        return this.api('PATCH', '/configs', { mode: mode }).then(function (res) {
            if (res?.message) {
                throw new Error(res.message);
            }
            return L.resolveDefault(callMeowXSetMode(mode), {});
        });
    },

    // GitHub 加速：预设列表 + 上次测速结果（不测速）
    ghproxyStatus: function () {
        return L.resolveDefault(callMeowXGhproxy('status'), {});
    },

    // GitHub 加速：由路由器测一轮各加速地址（约 5 秒），返回同 ghproxyStatus
    ghproxyTest: function () {
        return callMeowXGhproxy('test');
    },

    restart: function () {
        return callRCInit('meowx', 'restart');
    },

    writefile: function (path, data, mode) {
        data = (data != null) ? String(data) : '';
        mode = (mode != null) ? mode : 0o644;

        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        const chunkSize = 8 * 1024;

        const bytes = encoder.encode(data);

        if (bytes.length <= chunkSize) {
            return callFileWrite(path, data, false, mode);
        }

        let promise = Promise.resolve();
        for(let offset = 0; offset < bytes.length; offset += chunkSize) {
            const chunkStart = offset;
            const chunkEnd = Math.min(offset + chunkSize, bytes.length);
            const isLastChunk = chunkEnd === bytes.length;
            const chunkBytes = bytes.slice(chunkStart, chunkEnd);
            const chunk = decoder.decode(chunkBytes, { stream: !isLastChunk });
            const append = offset > 0;
            promise = promise.then(() => callFileWrite(path, chunk, append, mode));
        }

        return promise;
    },

    version: function () {
        return callMeowXVersion();
    },

    profile: function (defaults) {
        return callMeowXProfile(defaults);
    },

    updateSubscription: function (section_id) {
        return callMeowXUpdateSubscription(section_id);
    },

    updateDashboard: function () {
        return callMeowXAPI('POST', '/upgrade/ui');
    },

    // 内核控制接口：由路由器带上密钥用 curl 转发（luci.meowx 的 api），回内核应答的 JSON。
    // 拿不到 HTTP 状态码：204 空包与内核没在跑都回 {}，不是 JSON 的应答（如旧内核的「404 page not found」）回 { message }
    api: function (method, path, body) {
        return callMeowXAPI(method, path, undefined, body != null ? JSON.stringify(body) : undefined);
    },

    // 页面关掉 / 跳走时发的最后一个请求（pagehide 里用）：LuCI 的 rpc 请求排队等下一帧才发，页面卸载时发不出去，
    // 这里直接 fetch 并带 keepalive，页面没了请求照样送达
    apiBeacon: function (method, path) {
        try {
            fetch(rpc.getBaseURL(), {
                method: 'POST',
                keepalive: true,
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'call', params: [rpc.getSessionID(), 'luci.meowx', 'api', { method: method, path: path }] })
            }).catch(function () { });
        } catch (e) { }
    },

    checkUpdate: function () {
        return L.resolveDefault(callMeowXCheckUpdate(), { success: false });
    },

    upgrade: function () {
        return callMeowXUpgrade();
    },

    checkCoreUpdate: function () {
        return L.resolveDefault(callMeowXCheckCoreUpdate(), { success: false });
    },

    upgradeCore: function () {
        return callMeowXUpgradeCore();
    },

    upgradeStatus: function () {
        return callMeowXUpgradeStatus();
    },

    // 版本号比较（只比数字段，去掉 opkg 的 -rN 修订号）：a > b 返回正数
    compareVersion: function (a, b) {
        const parse = (v) => String(v || '').replace(/-r\d+$/, '').split(/[^0-9]+/).filter(Boolean).map(Number);
        const x = parse(a), y = parse(b);
        for (let i = 0; i < Math.max(x.length, y.length); i++) {
            const d = (x[i] || 0) - (y[i] || 0);
            if (d) {
                return d;
            }
        }
        return 0;
    },

    openDashboard: async function () {
        // 先在本页算好地址再开窗口，不能反过来：LuCI 把请求排进队列、借 requestAnimationFrame 统一发出，
        // 先开窗口的话本页退到后台、动画帧停了，请求就一直排在队列里（Edge 上必现，新窗口一直空白）。
        // 地址几十毫秒就算好，点击之后几秒内 window.open 仍算用户操作，不会被当成弹窗拦掉
        let note = null;
        let url;
        try {
            url = await this.dashboardURL(function () {
                note = ui.addNotification(null, E('p', _('Downloading the web dashboard for the first time, this may take a minute or two…')), 'info');
            });
        } finally {
            note?.remove();
        }
        if (!window.open(url, '_blank')) {
            // 首次下载面板等太久，点击那一下已经失效，浏览器拦了弹窗：给个链接自己点
            ui.addTimeLimitedNotification(null, E('p', {}, [E('a', { href: url, target: '_blank', rel: 'noopener' }, _('The web dashboard is ready. Click here to open it.'))]), 30000, 'info');
        }
    },

    // onDownload：面板还没下载过、要先让内核下载时调一次（打开面板的窗口里换成「正在下载」）
    dashboardURL: async function (onDownload) {
        const profile = await callMeowXProfile({
            'external-ui': null,
            'external-ui-name': null,
            'external-controller': null,
            'external-controller-tls': null,
            'secret': null
        });
        // 面板子目录以插件自己的设置（混入配置 → 外部控制配置）为准，不读运行配置：服务重启生成配置的那几秒里，运行配置还是
        // 订阅原样（常带 external-ui-name: metacubexd），这时点「打开面板」会去 /ui/metacubexd/ → 404。
        // 插件生成配置时同样以这项为准（没填就删掉订阅自带的），两边一致
        // 控制端口、密钥、面板目录同理：插件设置里填了就以它为准（生成配置时也是写它），没填才看运行配置
        await uci.load('meowx');
        const mixin = (option, key) => uci.get('meowx', 'mixin', option) || profile[key] || null;
        const uiName = uci.get('meowx', 'mixin', 'ui_name') || '';
        const uiPath = mixin('ui_path', 'external-ui');
        const apiListen = mixin('api_listen', 'external-controller');
        const apiTLSListen = mixin('api_tls_listen', 'external-controller-tls');
        const apiSecret = mixin('api_secret', 'secret') ?? '';
        // 面板还没下载过（新装的插件、刚换了面板目录）：先让内核下载一次，否则打开就是 404
        if (uiPath && (apiListen || apiTLSListen)) {
            const st = await L.resolveDefault(callMeowXDashboardStatus(uiPath, uiName), { installed: true });
            if (!st.installed) {
                onDownload?.();
                const res = await this.updateDashboard();
                if (res?.status != 'ok') {
                    return Promise.reject(new Error(res?.message || 'download-failed'));
                }
            }
        }
        if (!apiListen && !apiTLSListen) {
            return Promise.reject(new Error('no-controller'));
        }

        let protocol;
        let port;
        if (apiTLSListen) {
            protocol = 'https';
            port = apiTLSListen.substring(apiTLSListen.lastIndexOf(':') + 1);
        } else {
            protocol = 'http';
            port = apiListen.substring(apiListen.lastIndexOf(':') + 1);
        }

        const params = {
            host: window.location.hostname,
            hostname: window.location.hostname,
            port: port,
            secret: apiSecret,
            // 每次地址都不同：面板目录的首页 / 目录列表带 Last-Modified，地址不变时 Chrome 会按启发式缓存直接拿旧页面
            // （面板换过目录、刚重新下载过时打开的还是以前那份）
            t: Date.now()
        };
        const query = new URLSearchParams(params).toString();
        let url;
        if (uiName) {
            url = `${protocol}://${window.location.hostname}:${port}/ui/${uiName}/?${query}`;
        } else {
            url = `${protocol}://${window.location.hostname}:${port}/ui/?${query}`;
        }

        return url;
    },

    getIdentifiers: function () {
        return callMeowXGetIdentifiers();
    },

    listProfiles: function () {
        return L.resolveDefault(fs.list(this.profilesDir), []);
    },

    listRuleProviders: function () {
        return L.resolveDefault(fs.list(this.ruleProvidersDir), []);
    },

    listProxyProviders: function () {
        return L.resolveDefault(fs.list(this.proxyProvidersDir), []);
    },

    getAppLog: function () {
        return L.resolveDefault(fs.read_direct(this.appLogPath));
    },

    getCoreLog: function () {
        return L.resolveDefault(fs.read_direct(this.coreLogPath));
    },

    clearAppLog: function () {
        return this.writefile(this.appLogPath, '');
    },

    clearCoreLog: function () {
        return this.writefile(this.coreLogPath, '');
    },

    debug: function () {
        return callMeowXDebug();
    },

    // 刷新订阅并按结果提示：下载 / 校验没过（旧的保留）、下载成功但套用失败（运行中的保持不动）、更新并已套用，分开说
    refreshSubscription: function (section_id) {
        return callMeowXRefreshSubscription(section_id).then((res) => {
            if (res?.busy) {
                ui.addTimeLimitedNotification(null, E('p', _('This subscription is being updated, please try again later.')), 5000, 'warning');
            } else if (!res?.success) {
                ui.addNotification(null, E('p', _('Subscription update failed: %s. The last downloaded copy is kept.').format(this.subscriptionError(res))), 'warning');
            } else if (res.applied === false) {
                ui.addNotification(null, E('p', _('Subscription updated, but applying it failed: %s. The proxy keeps running with the previous config.').format(stripPeriod(res.apply_error) || _('see the log'))), 'warning');
            } else {
                ui.addTimeLimitedNotification(null, E('p', res.applied ? _('Subscription updated and applied.') : _('Subscription updated.')), 4000, 'info');
            }
            return res;
        });
    },

    // 切换配置；没成功时提示原因（服务在跑时新配置不能用会退回原来的选择，运行中的保持不动）
    switchProfile: function (profile) {
        return callMeowXSwitchProfile(profile).then((res) => {
            if (!res?.success && res?.error) {
                ui.addNotification(null, E('p', (res.kept ? _('Switching failed: %s. Still using the previous config.') : _('Failed to start: %s')).format(stripPeriod(res.error))), 'warning');
            }
            return res;
        });
    },

    // 订阅更新失败的原因（UCI / RPC 回包里的 error_type 与 error）：短标签 + 具体原因
    subscriptionErrorLabel: function (res) {
        return { download: _('Download failed'), invalid: _('Invalid content'), test: _('Core test failed') }[res?.error_type] || _('Update failed');
    },

    subscriptionError: function (res) {
        const label = this.subscriptionErrorLabel(res);
        return res?.error ? _('%s (%s)').format(label, res.error) : label;
    },

    addSubscription: function (url, name) {
        return callMeowXAddSubscription(url, name || '');
    },

    formatBytes: formatBytes,
    meshRelayAddr: meshRelayAddr,
    meshShortName: meshShortName,
    meshLinks: meshLinks,
    meshLinkPathText: meshLinkPathText,
    meshPeerPathText: meshPeerPathText,
    meshViaInfo: meshViaInfo,

    stripPeriod: stripPeriod,

    panelStatus: function () {
        return L.resolveDefault(callMeowXPanelStatus(), { logged_in: false });
    },

    panelLogin: function (link) {
        return callMeowXPanelLogin(link);
    },

    panelLogout: function () {
        return callMeowXPanelLogout();
    },

    panelProfile: function () {
        return callMeowXPanelProfile();
    },

    // po0 加白：opts = { address, serviceId, token, index, note }，用到哪个给哪个（serviceId 用于 add-v2；note 用于 add / add-v2 / note，空 = 没有备注）
    po0: function (action, opts) {
        opts = opts ?? {};
        return callMeowXPo0(action, opts.address ?? '', opts.token ?? '', opts.index ?? 0, opts.note ?? '', opts.serviceId ?? '', opts.slot ?? '', opts.version ?? 'v1');
    },

    po0Status: function () {
        return L.resolveDefault(callMeowXPo0('status', '', '', 0, '', '', '', ''), { success: false, enabled: false, custom: [], panel: [] });
    },

    // 主控登记的 po0 在本机修改（规格 miaomiaowuC/Design/po0-panel-override.md）：action = set / reset。
    // fields = { version, address, serviceId, token, slot, enabled }：没给的字段不传（保持当前有效值，行上的开关只给 enabled）；token 留空 = 不改；slot 为 '' = 不带槽位
    po0Panel: function (action, key, fields) {
        fields = fields ?? {};
        return callMeowXPo0Panel(action, key, fields.address, fields.token, fields.slot, fields.enabled, fields.version, fields.serviceId);
    },

    // GGY 加白：opts = { token, index, note }
    ggy: function (action, opts) {
        opts = opts ?? {};
        return callMeowXGgy(action, opts.token ?? '', opts.index ?? 0, opts.note ?? '');
    },

    ggyStatus: function () {
        return L.resolveDefault(callMeowXGgy('status', '', 0, ''), { success: false, enabled: false, tokens: [] });
    },

    // GGY 的输入框接受裸 token 或整条分享链接（带 ? 的当链接，取查询串里 token 的值）；合法 = 只含 A–Z a–z 0–9 _ -，8–200 位。
    // 不合法返回 null（规格同 meowx-core 的 parseGGYToken）
    parseGgyToken: function (input) {
        let s = String(input ?? '').trim();
        const q = s.indexOf('?');
        if (q >= 0) {
            s = (new URLSearchParams(s.slice(q + 1).split('#')[0]).get('token') ?? '').trim();
        }
        return /^[A-Za-z0-9_-]{8,200}$/.test(s) ? s : null;
    },

    // AkileCDN 白名单：opts = { key, port, rule_id, name, label, index }，用到哪个给哪个
    akile: function (action, opts) {
        opts = opts ?? {};
        return callMeowXAkile(action, opts.key ?? '', opts.port ?? 0, String(opts.rule_id ?? ''), opts.name ?? '', opts.label ?? '', opts.index ?? 0);
    },

    akileStatus: function () {
        return L.resolveDefault(callMeowXAkile('status', '', 0, '', '', '', 0), { success: false, enabled: false, has_key: false, nodes: [] });
    },

    // API Key：去掉首尾空白与开头的「X-API-Key:」/「Bearer 」（不分大小写）；合法 = ak_ 开头、后面 8–200 位 A–Z a–z 0–9 _ -，
    // 不合法返回 null（规格同 meowx-core 的 parseAkileKey）
    parseAkileKey: function (input) {
        let s = String(input ?? '').trim();
        if (/^x-api-key:/i.test(s)) {
            s = s.slice(10).trim();
        } else if (/^bearer /i.test(s)) {
            s = s.slice(7).trim();
        }
        return /^ak_[A-Za-z0-9_-]{8,200}$/.test(s) ? s : null;
    },

    // meowx-core 回的固定文字（中文）换成界面语言；服务端自己给的文字、「连不上：…」原样显示
    akileText: function (text) {
        const known = {
            'API Key 无效或已删除': _('API Key is invalid or has been deleted'),
            '规则不存在（已删除，或不属于这个 API Key 的账号）': _('Rule not found (deleted, or not owned by the account of this API Key)'),
            '请求太频繁，稍后自动重试': _('Too many requests, retrying automatically later'),
            '应答无法解析': _('Unparseable response'),
            '查不到本机直连出口 IPv4': _('Could not get this device\'s direct public IPv4'),
            '先填写 API Key': _('Enter the API Key first'),
            'API Key 应以 ak_ 开头': _('The API Key should start with ak_'),
            '这条规则已经添加过': _('This rule has already been added'),
            '最多 20 个节点': _('20 nodes at most'),
            '当前订阅里没有可选的节点': _('No nodes to choose from in the current subscription')
        };
        return known[text] ?? text;
    },

    panelSubscriptions: function () {
        return L.resolveDefault(callMeowXPanelSubscriptions(), { success: false, subscriptions: [] });
    },

    // 账户下还没下载到本机的订阅（同客户端 SubAccountStore.notDownloaded）：短链路径（/x/<code>）相同就算已下载、
    // 不比主机名（开了订阅域名本机那份可能挂在别的域名上）；只有 filename 的旧式地址按同主机 + filename 认
    notDownloaded: function (remote, localUrls) {
        const parse = function (u) {
            const m = String(u || '').match(/^[a-z][a-z0-9+.-]*:\/\/([^\/:?#]+)(?::\d+)?([^?#]*)(?:\?([^#]*))?/i);
            if (!m) {
                return null;
            }
            const query = new URLSearchParams(m[3] || '');
            // 接口式地址的身份 = 主机 + 路径 + 除 token / t 以外的参数：主控关了短链接时几份套餐共用
            // /api/user/package-subscribe 这一个路径，只靠 assignment_id / merged 区分
            const ident = [...query.entries()].filter((e) => e[0] != 'token' && e[0] != 't').map((e) => e[0] + '=' + e[1]).sort().join('&');
            const path = (m[2] || '/').replace(/\/+$/, '') || '/';
            return { host: m[1].toLowerCase(), path: path, filename: query.get('filename') || '', api: m[1].toLowerCase() + path + '?' + ident };
        };
        const locals = localUrls.map(parse).filter(Boolean);
        return remote.filter(function (sub) {
            const r = parse(sub.url);
            if (!r) {
                return false;
            }
            if (sub.path && r.path.startsWith('/x/')) {
                return !locals.some((l) => l.path == r.path);
            }
            if (sub.path) {
                return !locals.some((l) => l.api == r.api);
            }
            return !locals.some((l) => l.host == r.host && l.filename && l.filename == r.filename);
        });
    },

    // 首页账户卡（同客户端「我的」顶部账户卡）：没登录时粘贴主控「扫码登录」里复制的登录链接登录
    // （路由器没有扫码环境）；登录后显示昵称 / 头像 / 主控，「刷新」才向主控重取账户信息（不定时拉，同客户端）
    renderAccountCard: function (status, onChanged) {
        const card = E('div', { class: 'mx-account' });
        if (!status?.logged_in) {
            const input = E('input', { type: 'text', class: 'mx-quickadd__input', placeholder: _('Paste login link') });
            const error = E('div', { class: 'mx-account__error', hidden: '' });
            const login = E('button', {
                type: 'button',
                class: 'cbi-button cbi-button-action',
                click: (ev) => this.busy(ev.currentTarget, () => {
                    const link = input.value.trim();
                    if (!/^miaomiaowu:\/\/login\?/.test(link)) {
                        input.classList.add('is-invalid');
                        input.focus();
                        error.textContent = _('This is not a MeowX login link');
                        error.hidden = false;
                        return;
                    }
                    input.classList.remove('is-invalid');
                    error.hidden = true;
                    return this.panelLogin(link).then((res) => {
                        if (!res?.success) {
                            error.textContent = res?.error || _('Login failed');
                            error.hidden = false;
                            return;
                        }
                        if (res.imported) {
                            ui.addNotification(null, E('p', _('Logged in, and imported subscription %s').format(res.imported)), 'info');
                        }
                        return onChanged();
                    });
                })
            }, _('Log In'));
            input.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') login.click(); });
            card.appendChild(E('div', { class: 'mx-account__head' }, [
                E('span', { class: 'mx-subcard__label' }, _('Panel Account')),
            ]));
            card.appendChild(E('div', { class: 'mx-account__hint' }, _('On the panel website, open "Scan to log in" and click "Copy login link", then paste it here. The link works once, within 5 minutes.')));
            card.appendChild(E('div', { class: 'mx-quickadd' }, [input, login]));
            card.appendChild(error);
            return card;
        }
        const host = String(status.base || '').replace(/^https?:\/\//, '');
        const avatar = E('span', { class: 'mx-account__avatar' }, (status.username || '?').slice(0, 1).toUpperCase());
        if (status.avatar) {
            const img = E('img', { alt: '', src: status.avatar, referrerpolicy: 'no-referrer' });
            img.addEventListener('load', () => { avatar.replaceChildren(img); });
        }
        card.appendChild(E('div', { class: 'mx-account__row' }, [
            avatar,
            E('div', { class: 'mx-account__main' }, [
                E('div', { class: 'mx-account__name' }, status.username || _('Panel Account')),
                E('div', { class: 'mx-account__host' }, host)
            ]),
            E('div', { class: 'mx-account__actions' }, [
                E('button', {
                    type: 'button',
                    class: 'cbi-button',
                    click: (ev) => this.busy(ev.currentTarget, () => this.panelProfile().then(onChanged))
                }, _('Refresh')),
                E('button', {
                    type: 'button',
                    class: 'cbi-button cbi-button-negative',
                    click: (ev) => {
                        if (!confirm(_('Log out? Subscriptions imported from this panel will be removed from the router.'))) {
                            return;
                        }
                        return this.busy(ev.currentTarget, () => this.panelLogout().then(onChanged));
                    }
                }, _('Log Out'))
            ])
        ]));
        return card;
    },

    // 主控指定入口（规格 miaomiaowuC/Design/entry-realtime.md §6 / §7）：内核入口覆盖表里生效中的那些条目。
    // 内核回 { entries: […] }（直接给数组也认）。内核没在跑（回 {}）、老内核没有这个路由（回 { message }）、rpc 出错都当成一条没有，不报错
    entryOverrides: function () {
        return Promise.all([
            L.resolveDefault(this.api('GET', '/meowx/entries'), {}),
            L.resolveDefault(callMeowXEntryPinNotice('list'), [])
        ]).then(function ([res, notices]) {
            entryNotices = Array.isArray(notices) ? notices.filter((n) => n && +n.chainId > 0 && typeof n.ip == 'string') : [];
            const list = Array.isArray(res) ? res : res?.entries;
            return (Array.isArray(list) ? list : []).filter(function (e) {
                return e?.active && e.server && Array.isArray(e.ips) && e.ips.length > 0;
            });
        });
    },

    // 管理员自选转发链入口（entry-pick.md §2）：把这台路由器固定到链的某个入口 / 恢复跟随主控 / 测路由器到各健康候选的直连 TCP 建连耗时。
    // 内核的控制接口见 meowx-core hub/route/meowx_realtime.go；拿不到 HTTP 状态码，出错时内核回 { message }。
    // source 一律带上（几个主控都有同一个 chainId 时内核要它）
    entryPin: function (source, chainId, ip) {
        return this.api('PUT', '/meowx/entries/pin', { chainId: chainId, ip: ip, source: source });
    },

    entryUnpin: function (source, chainId) {
        return this.api('DELETE', `/meowx/entries/pin?chainId=${encodeURIComponent(chainId)}&source=${encodeURIComponent(source ?? '')}`);
    },

    // 回 [{ ip, ms }]（ms 缺 = 2 秒没连上）；rpcd 把数组包成 { list }
    entryProbe: function (source, chainId) {
        return this.api('POST', '/meowx/entries/probe', { chainId: chainId, source: source }).then(function (res) {
            const list = Array.isArray(res) ? res : res?.list;
            if (!Array.isArray(list)) {
                throw new Error(res?.message || _('The core did not answer'));
            }
            return list;
        });
    },

    // 首页「主控指定入口」卡。普通记录每条一行「节点名 → 入口 · 切换时间」：节点名是内核给的 nodes（当前配置里用到这条覆盖的节点），
    // 老内核没有这个字段时写 server；入口有名称（names：IP → 入口服务器名称，只有用管理员账号登录主控时才有）写「名称（IP）」，
    // 没有只写 IP。带 candidates 的记录（管理员账号的连接）按链归并，每条链一行，可以选入口（renderEntryChain）。
    // entries 是 entryOverrides() 的结果；一条都没有时回 null，整张卡不画。
    // update(refetch)：卡片里的操作要重画时调——带 true 先重新问内核，否则用手上的数据原地重画
    renderEntryCard: function (entries, update) {
        entries = entries ?? [];
        if (!entries.length && !entryNotices.length) {
            return null;
        }
        // 「、」/「, 」随语言：整句带占位符才翻得上（LuCI 查翻译前会去掉首尾空格）
        const join = (items) => items.reduce((a, b) => _('%s, %s').format(a, b));
        const grouped = entryChains(entries);
        const chains = grouped.chains, plain = grouped.plain;
        update = update ?? (() => { });
        // 记录已经不在的链（被删了）的回退提示单独一行
        const orphans = entryNotices.filter((n) => !chains.some((c) => c.key == `${n.panel ?? ''}|${+n.chainId}`));
        return E('div', { class: 'mx-account mx-entries' }, [
            E('div', { class: 'mx-account__head' }, E('span', { class: 'mx-subcard__label' }, _('Panel-Assigned Entry'))),
            E('div', { class: 'mx-entries__list' }, orphans.map((n) => E('div', { class: 'mx-entries__row mx-epick' }, [
                E('div', { class: 'mx-entries__nodes' }, n.group || _('Chain %d').format(+n.chainId)),
                this.renderEntryNotice(n, [], update)
            ])).concat(chains.map((c) => this.renderEntryChain(c, update))).concat(plain.map(function (e) {
                const nodes = (Array.isArray(e.nodes) ? e.nodes : []).filter((n) => typeof n == 'string' && n != '');
                const names = e.names && typeof e.names == 'object' ? e.names : {};
                const via = e.ips.map(function (ip) {
                    const name = typeof names[ip] == 'string' ? names[ip].trim() : '';
                    return name ? _('%s (%s)').format(name, ip) : ip;
                });
                const at = +e.updatedAt;   // 毫秒：本机换上这份入口的时刻
                return E('div', { class: 'mx-entries__row' }, [
                    E('span', { class: 'mx-entries__nodes', title: e.server }, join(nodes.length ? nodes : [e.server])),
                    E('span', { class: 'mx-entries__via' }, '→ ' + join(via)),
                    at > 0 ? E('span', { class: 'mx-entries__time', title: new Date(at).toLocaleString() }, _('Switched %s').format(relativeTime(at / 1000))) : ''
                ]);
            })))
        ]);
    },

    // 收掉一条链的回退提示（「知道了」「换一个入口」、再固定 / 恢复这条链时）：先从手上的列表去掉，再让路由器删
    dismissEntryNotice: function (panel, chainId) {
        const before = entryNotices.length;
        entryNotices = entryNotices.filter((n) => !(n.panel == panel && +n.chainId == chainId));
        if (entryNotices.length == before) {
            return Promise.resolve();
        }
        return L.resolveDefault(callMeowXEntryPinNotice('dismiss', panel, chainId), []);
    },

    // 一条回退提示：「X 不可用」+ 原因与时间 + 现在走哪个入口，按钮「知道了」「换一个入口」（没有这条链的选择列表时只有「知道了」）。
    // following：链还在时用内核现在的在用入口，链没了用事件里带的
    renderEntryNotice: function (n, following, update, reopen) {
        const join = (items) => items.reduce((a, b) => _('%s, %s').format(a, b));
        const label = typeof n.name == 'string' && n.name ? n.name : n.ip;
        const now = following.length ? following : (Array.isArray(n.following) ? n.following : []);
        const via = now.length ? join(now) : '—';
        const when = +n.at > 0 ? reportTime(+n.at / 1000) : _('just now');
        const text = n.reason == 'deleted'
            ? _('The forwarding chain was deleted (%s). This router is back to following the panel.').format(when)
            : n.reason == 'removed'
                ? _('It was removed from the entry group (%s). This router is back to following the panel and now uses %s.').format(when, via)
                : _('The panel marked it unavailable (%s). This router is back to following the panel and now uses %s. It will not be pinned again when it recovers.').format(when, via);
        const close = () => this.dismissEntryNotice(n.panel, +n.chainId).then(() => update(false));
        return E('div', { class: 'mx-epick__notice', role: 'status' }, [
            E('div', { class: 'mx-epick__notice-title' }, _('%s is unavailable').format(label)),
            E('div', {}, text),
            E('div', { class: 'mx-epick__notice-actions' }, [
                E('button', { type: 'button', class: 'cbi-button', click: close }, _('Got it')),
                reopen ? E('button', {
                    type: 'button',
                    class: 'cbi-button',
                    click: () => {
                        this.dismissEntryNotice(n.panel, +n.chainId);
                        reopen();
                    }
                }, _('Pick another entry')) : ''
            ])
        ]);
    },

    // 一条转发链：标题（入口组名，没有用节点名）+「管理员」、现在走哪个入口、「测延迟」「选择入口」；
    // 展开后是单选列表：「跟随主控」+ 各候选（异常的不能选），选中即固定 / 恢复跟随主控（entry-pick.md §3，说明文字换成路由器的口径）
    renderEntryChain: function (c, update) {
        const st = entryUIState(c.key);
        const join = (items) => items.reduce((a, b) => _('%s, %s').format(a, b));
        const label = (ip) => entryLabel(c, ip);
        const pinned = c.pinned && c.candidates.some((x) => x.ip == c.pinned.ip) ? c.pinned : null;
        const following = c.ips.map(label);
        const title = c.group || (c.nodes.length ? join(c.nodes) : _('Chain %d').format(c.chainId));
        const disabled = !!st.busy || st.probing;
        const notice = entryNotices.find((n) => n.panel == c.source && +n.chainId == c.chainId);

        const probe = () => {
            if (st.probing) {
                return Promise.resolve();
            }
            st.probing = true;
            st.probed = true;
            st.error = '';
            update(false);
            return this.entryProbe(c.source, c.chainId).then(function (list) {
                // 新内核顺带拉了主控最新的到出口延迟（exitMs），老内核没有这个字段时用记录里的
                const got = {};
                for (const r of list) {
                    if (r && typeof r.ip == 'string') {
                        got[r.ip] = { ms: r.ms != null && +r.ms >= 0 ? +r.ms : null, exitMs: r.exitMs != null && +r.exitMs >= 0 ? +r.exitMs : null };
                    }
                }
                st.probe = got;
            }).catch(function (err) {
                st.error = _('Could not test latency: %s').format(err?.message ?? err);
            }).finally(function () {
                st.probing = false;
                update(false);
            });
        };
        // 固定 / 恢复：完了重新问内核（固定的结果、日志都以内核为准）
        const act = (key, fn) => {
            if (st.busy) {
                return;
            }
            st.busy = key;
            st.error = '';
            this.dismissEntryNotice(c.source, c.chainId);
            update(false);
            Promise.resolve().then(fn).catch(function (err) {
                st.error = err?.message ?? String(err);
            }).finally(function () {
                st.busy = '';
                update(true);
            });
        };
        const pin = (x) => act(x.ip, () => this.entryPin(c.source, c.chainId, x.ip).then(function (res) {
            if (!res?.pinned) {
                throw new Error(_('Could not pin the entry: %s').format(res?.message || _('The core did not answer')));
            }
        }));
        const unpin = () => act('follow', () => {
            return this.entryUnpin(c.source, c.chainId).then(function (res) {
                if (res?.cleared == null) {
                    throw new Error(_('Could not go back to following the panel: %s').format(res?.message || _('The core did not answer')));
                }
            });
        });
        const toggle = () => {
            st.open = !st.open;
            update(false);
            if (st.open && !st.probed) {
                probe();
            }
        };

        // 右边的延迟：测过 = 总数（本机 + 到出口）+ 第二行两段；没测过 = 主控给的到出口；异常 = 「异常」
        const delay = (x) => {
            if (x.healthy !== true) {
                return [E('span', { class: 'mx-epick__ms is-slow' }, _('Entry unhealthy')), E('span', { class: 'mx-epick__split' }, _('The panel marks it unavailable'))];
            }
            const probed = st.probe?.[x.ip];
            const exit = probed?.exitMs ?? (x.exitMs != null && +x.exitMs >= 0 ? +x.exitMs : null);
            if (probed) {
                const local = probed.ms;
                if (local == null) {
                    return [E('span', { class: 'mx-epick__ms is-slow' }, _('Timeout')), E('span', { class: 'mx-epick__split' }, _('Router timed out'))];
                }
                const total = local + (exit ?? 0);
                return [
                    E('span', { class: 'mx-epick__ms ' + entryDelayClass(total) }, total + ' ms'),
                    E('span', { class: 'mx-epick__split' }, exit != null ? _('Router %d + to exit %d').format(local, exit) : _('Router %d · to exit unknown').format(local))
                ];
            }
            if (st.probing) {
                return [E('span', { class: 'mx-epick__ms' }, '…')];
            }
            return exit != null ? [E('span', { class: 'mx-epick__split' }, _('To exit %d ms').format(exit))] : [];
        };

        const option = (checked, enabled, onPick, main, side, key) => E('button', {
            type: 'button',
            role: 'radio',
            'aria-checked': checked ? 'true' : 'false',
            class: 'mx-epick__opt' + (checked ? ' is-checked' : '') + (enabled ? '' : ' is-off') + (st.busy == key ? ' is-busy' : ''),
            disabled: !enabled || disabled ? '' : null,
            click: checked ? null : onPick
        }, [E('span', { class: 'mx-epick__radio' }), E('span', { class: 'mx-epick__main' }, main), E('span', { class: 'mx-epick__side' }, side)]);

        const list = [
            option(!pinned, true, unpin, [
                E('span', { class: 'mx-epick__name' }, _('Follow the panel')),
                E('span', { class: 'mx-epick__meta' }, _('The panel now uses %s; follows along when it switches entries').format(following.length ? join(following) : '—'))
            ], [], 'follow')
        ].concat(c.candidates.map(function (x) {
            const name = typeof x.name == 'string' && x.name.trim() ? x.name.trim() : '';
            return option(pinned?.ip == x.ip, x.healthy === true, () => pin(x), [
                E('span', { class: 'mx-epick__name' }, [
                    name || x.ip,
                    c.ips.includes(x.ip) ? E('span', { class: 'mx-badge mx-epick__inuse' }, _('In use by the panel')) : ''
                ]),
                name ? E('span', { class: 'mx-epick__ip' }, x.ip) : ''
            ], delay(x), x.ip);
        }));

        const status = pinned
            ? [E('span', { class: 'mx-epick__state is-pinned' }, _('Pinned → %s').format(label(pinned.ip))),
               +pinned.pinnedAt > 0 ? E('span', { class: 'mx-entries__time', title: new Date(+pinned.pinnedAt).toLocaleString() }, _('Pinned %s').format(relativeTime(+pinned.pinnedAt / 1000))) : '']
            : [E('span', { class: 'mx-epick__state' }, _('Following the panel → %s').format(following.length ? join(following) : '—'))];

        const meta = [_('Forwarding-chain entry')];
        if (c.strategy) {
            meta.push(entryStrategyText(c.strategy));
        }

        return E('div', { class: 'mx-entries__row mx-epick' + (st.open ? ' is-open' : '') }, [
            E('div', { class: 'mx-epick__head' }, [
                E('div', { class: 'mx-epick__titles' }, [
                    E('div', { class: 'mx-epick__title' }, [E('span', { class: 'mx-entries__nodes' }, title), E('span', { class: 'mx-badge' }, _('Panel admin'))]),
                    E('div', { class: 'mx-epick__meta' }, meta.join(' · ')),
                    c.group && c.nodes.length ? E('div', { class: 'mx-epick__meta' }, _('Nodes using it: %s').format(join(c.nodes))) : '',
                    E('div', { class: 'mx-epick__status' }, status)
                ]),
                E('div', { class: 'mx-epick__actions' }, [
                    E('button', {
                        type: 'button',
                        class: 'cbi-button' + (st.probing ? ' spinning' : ''),
                        disabled: disabled ? '' : null,
                        click: function () {
                            st.open = true;
                            probe();
                        }
                    }, _('Test latency')),
                    E('button', { type: 'button', class: 'cbi-button', 'aria-expanded': st.open ? 'true' : 'false', click: toggle }, st.open ? _('Hide entries') : _('Choose entry'))
                ])
            ]),
            notice ? this.renderEntryNotice(notice, following, update, () => {
                st.open = true;
                update(false);
                if (!st.probed) {
                    probe();
                }
            }) : '',
            st.error ? E('div', { class: 'mx-account__error' }, st.error) : '',
            st.open ? E('div', { class: 'mx-epick__body' }, [
                E('div', { class: 'mx-epick__list', role: 'radiogroup', 'aria-label': title }, list),
                E('div', { class: 'mx-epick__hint' }, pinned
                    ? _('Only this router changes (every device behind it uses this entry): new connections use "%s" right away, and it no longer follows the panel when the panel switches entries. If the panel marks it unavailable, the router goes back to following the panel and you are told here.').format(label(pinned.ip))
                    : _('The panel switches entries when they go online, are removed or fail, and this router follows. Pick an entry to pin only this router to it (every device behind it then uses that entry) — handy for testing a line.')),
                pinned ? E('div', { class: 'mx-epick__foot' }, E('button', {
                    type: 'button',
                    class: 'cbi-button' + (st.busy == 'follow' ? ' spinning' : ''),
                    disabled: disabled ? '' : null,
                    click: unpin
                }, _('Follow the panel again'))) : ''
            ]) : ''
        ]);
    },


    // po0 加白卡（同客户端「流量控制 → po0 加白」+「自定义 po0 服务器」）：开关、主控登记的列表、自己添加的列表。
    // 每台 po0 一行显示上一次上报的结果，「槽位」点开气泡看这台 po0 的白名单（规格 po0-ggy-results.md）；自己添加的可写备注。
    // 主控登记的每台可在本机修改（接口版本 / 地址 / serviceId / token / 槽位 / 开关，规格 po0-panel-override.md）：行上有开关与「编辑」，改过的标「已修改」、
    // 关掉的整行变灰标「已关闭」；只改这台路由器上的上报，不回写主控。
    // 每次操作后用回包原地重画这张卡；token 只显示脱敏写法，完整值只在路由器上
    renderPo0Card: function (po0, loggedIn) {
        const card = E('div', { class: 'mx-account mx-po0' });
        let editing = -1;   // 正在改备注的自定义条目序号
        let panelEditing = null;   // 正在编辑的主控登记条目的键
        let addVersion = 'v1';   // 添加表单选的接口版本（重画后留着）
        let current = po0 ?? {};
        // 打开开关 / 添加 / 改了主控登记的一台之后路由器在后台上报：过一会儿再取两次状态，把结果补上（正在编辑时不打断）
        const idle = () => editing < 0 && panelEditing == null;
        const refreshLater = () => {
            for (const delay of [5000, 15000]) {
                setTimeout(() => {
                    if (!card.isConnected || !idle()) {
                        return;
                    }
                    this.po0Status().then((res) => {
                        if (res?.success && card.isConnected && idle() && JSON.stringify(res) != JSON.stringify(current)) {
                            draw(res);
                        }
                    });
                }, delay);
            }
        };
        const draw = (state) => {
            current = state;
            const error = E('div', { class: 'mx-account__error', hidden: '' });
            const fail = (res) => {
                error.textContent = res?.error || _('Operation failed');
                error.hidden = false;
            };
            const act = (button, action, opts) => this.busy(button, () =>
                this.po0(action, opts).then((res) => {
                    if (!res?.success) {
                        return fail(res);
                    }
                    editing = -1;
                    draw(res);
                    if (action == 'add' || action == 'add-v2') {
                        refreshLater();
                    }
                }));
            // 主控登记的一台：set / reset。回包带 report_now（实际上报的地址变了或重新启用）时路由器在后台报了一次，过一会儿补结果
            const actPanel = (action, key, fields) => this.po0Panel(action, key, fields).then((res) => {
                if (res?.success) {
                    panelEditing = null;
                    draw(res);
                    if (res.report_now) {
                        refreshLater();
                    }
                }
                return res;
            });

            const toggle = E('input', { type: 'checkbox', 'aria-label': _('po0 Whitelist') });
            toggle.checked = !!state.enabled;
            toggle.addEventListener('change', () => {
                toggle.disabled = true;
                this.po0(toggle.checked ? 'enable' : 'disable').then((res) => {
                    if (!res?.success) {
                        toggle.checked = !toggle.checked;
                        toggle.disabled = false;
                        return fail(res);
                    }
                    draw(res);
                    if (res.enabled) {
                        refreshLater();
                    }
                }, (err) => {
                    toggle.checked = !toggle.checked;
                    toggle.disabled = false;
                    fail({ error: String(err?.message ?? err) });
                });
            });

            const children = [
                E('div', { class: 'mx-po0__head' }, [
                    E('div', { class: 'mx-po0__title' }, [
                        E('span', { class: 'mx-subcard__label' }, _('po0 Whitelist')),
                        E('div', { class: 'mx-account__hint' }, _('Report the router\'s public IP to po0 whitelist servers (registered on the panel and added by you), every 10 minutes and whenever WAN reconnects. Traffic to these po0 servers goes direct.'))
                    ]),
                    toggle
                ])
            ];

            // 开着时每台一行结果 +「槽位」气泡；关着时不报，只列条目
            const status = (server) => {
                const missing = po0MissingText(server.missing);
                return !state.enabled ? [] : [missing ? E('div', { class: 'mx-ggy__result is-warn' }, missing) : whitelistResultLine(server.result, po0ResultText)];
            };
            const slots = (title, result) => state.enabled ? renderPo0Slots(title, result) : '';

            if (state.enabled) {
                const panel = state.panel ?? [];
                children.push(E('div', { class: 'mx-po0__group' }, _('Registered on the panel (%d)').format(panel.length)));
                if (!loggedIn) {
                    children.push(E('div', { class: 'mx-po0__empty' }, _('Log in to the panel account to fetch them automatically.')));
                } else if (panel.length == 0) {
                    children.push(E('div', { class: 'mx-po0__empty' }, _('No po0 servers for this account.')));
                } else {
                    children.push(E('div', { class: 'mx-po0__list' }, panel.map((server) => {
                        const endpoint = po0Endpoint(server, server.host || '-');
                        const title = server.name || endpoint;
                        if (server.key && server.key == panelEditing) {
                            return this.renderPo0PanelEditor(server,
                                (fields) => actPanel('set', server.key, fields),
                                () => actPanel('reset', server.key),
                                () => { panelEditing = null; draw(state); });
                        }
                        // 本机关掉的：整行变灰、不报，没有结果与槽位
                        const off = server.enabled === false;
                        const flags = [];
                        if (server.modified) {
                            flags.push(E('span', { class: 'mx-po0__flag' }, _('Edited on this router')));
                        }
                        if (off) {
                            flags.push(E('span', { class: 'mx-po0__flag is-off' }, _('Turned off on this router')));
                        }
                        const row = [
                            E('div', { class: 'mx-po0__main' }, [
                                E('div', { class: 'mx-po0__headline' }, [E('div', { class: 'mx-po0__addr' }, title)].concat(flags)),
                                server.name ? E('div', { class: 'mx-po0__token' }, endpoint) : ''
                            ].concat(off ? [] : status(server))),
                            off ? '' : slots(title, server.result)
                        ];
                        // 老内核 / 还没重取过列表的老条目没有键：只能看
                        if (server.key) {
                            const enable = E('input', { type: 'checkbox', 'aria-label': _('Report this po0 server'), title: _('Report this po0 server') });
                            enable.checked = !off;
                            enable.addEventListener('change', () => {
                                enable.disabled = true;
                                const undo = (res) => {
                                    enable.checked = !enable.checked;
                                    enable.disabled = false;
                                    fail(res);
                                };
                                actPanel('set', server.key, { enabled: enable.checked }).then((res) => {
                                    if (!res?.success) {
                                        undo(res);
                                    }
                                }, (err) => undo({ error: String(err?.message ?? err) }));
                            });
                            row.push(enable, E('button', {
                                type: 'button',
                                class: 'cbi-button',
                                click: () => { panelEditing = server.key; draw(state); }
                            }, _('Edit')));
                        }
                        return E('div', { class: 'mx-po0__row' + (off ? ' is-off' : '') }, row);
                    })));
                }
            }

            const custom = state.custom ?? [];
            children.push(E('div', { class: 'mx-po0__group' }, _('Custom po0 servers (%d)').format(custom.length)));
            if (custom.length > 0) {
                children.push(E('div', { class: 'mx-po0__list' }, custom.map((server, i) => {
                    const endpoint = po0Endpoint(server, server.address);
                    const title = server.note || endpoint;
                    if (editing == i) {
                        // 同主控登记的那种编辑框，多一栏备注、没有「启用」与「恢复」；token 留空 = 不改，槽位单独一栏
                        return this.renderPo0PanelEditor(server,
                            (fields) => this.po0('edit', Object.assign({ index: i }, fields)).then((res) => {
                                if (res?.success) {
                                    editing = -1;
                                    draw(res);
                                    if (res.report_now) {
                                        refreshLater();
                                    }
                                }
                                return res;
                            }),
                            null,
                            () => { editing = -1; draw(state); });
                    }
                    return E('div', { class: 'mx-po0__row' }, [
                        E('div', { class: 'mx-po0__main' }, [
                            server.note
                                ? E('div', { class: 'mx-po0__name' }, server.note)
                                : E('div', { class: 'mx-po0__addr' }, endpoint),
                            E('div', { class: 'mx-po0__token' }, server.note ? `${endpoint} · ${server.token}` : server.token)
                        ].concat(status(server))),
                        slots(title, server.result),
                        E('button', {
                            type: 'button',
                            class: 'cbi-button',
                            click: () => { editing = i; draw(state); }
                        }, _('Edit')),
                        E('button', {
                            type: 'button',
                            class: 'cbi-button cbi-button-negative',
                            click: (ev) => act(ev.currentTarget, 'remove', { index: i })
                        }, _('Delete'))
                    ]);
                })));
            }
            if (!state.enabled && custom.length > 0) {
                children.push(E('div', { class: 'mx-po0__empty' }, _('"po0 Whitelist" is off, so these servers are not reported for now.')));
            }

            const address = E('input', { type: 'text', class: 'mx-quickadd__input', placeholder: _('Whitelist server address: IP or domain, port optional'), autocomplete: 'off', spellcheck: 'false' });
            const serviceId = E('input', { type: 'text', class: 'mx-quickadd__input', placeholder: _('serviceId, a positive integer'), autocomplete: 'off', spellcheck: 'false' });
            const token = E('input', { type: 'password', class: 'mx-quickadd__input', placeholder: _('Token, starts with pgnfw_ (@slot optional)'), autocomplete: 'new-password' });
            const note = E('input', { type: 'text', class: 'mx-quickadd__input', placeholder: _('Note (optional)'), maxlength: 40, autocomplete: 'off' });
            const add = E('button', {
                type: 'button',
                class: 'cbi-button cbi-button-action',
                click: (ev) => {
                    const v2 = version.value == 'v2';
                    const a = address.value.trim(), id = serviceId.value.trim(), t = token.value.trim();
                    address.classList.toggle('is-invalid', !v2 && !a);
                    serviceId.classList.toggle('is-invalid', v2 && !validServiceId(id));
                    token.classList.toggle('is-invalid', !/^pgnfw_[A-Za-z0-9_-]{4,200}(@[0-9]{1,2})?$/.test(t));
                    if (v2 ? !validServiceId(id) : !a) {
                        return fail({ error: v2 ? _('The serviceId should be a positive integer') : _('Enter the po0 whitelist server address') });
                    }
                    if (token.classList.contains('is-invalid')) {
                        return fail({ error: _('The token should be the whole string starting with pgnfw_, @slot optional') });
                    }
                    return act(ev.currentTarget, v2 ? 'add-v2' : 'add', { address: v2 ? '' : a, serviceId: v2 ? id : '', token: t, note: note.value.trim() });
                }
            }, _('Add'));
            token.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') add.click(); });
            note.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') add.click(); });
            const v2Hint = E('div', { class: 'mx-po0__note' }, po0V2Hint());
            const showVersion = (v) => {
                addVersion = v;
                address.hidden = v == 'v2';
                serviceId.hidden = v2Hint.hidden = v != 'v2';
            };
            const version = po0VersionSegment(addVersion, showVersion);
            showVersion(addVersion);
            // 粘整条上报链接：拆开填好，并切到对应的版本
            watchPo0Link([address, serviceId, token], (link) => {
                error.hidden = true;
                if (link.version == 'v2') {
                    serviceId.value = link.serviceId;
                } else {
                    address.value = link.address;
                }
                token.value = link.token + (link.slot != '' ? '@' + link.slot : '');
                version.select(link.version);
                showVersion(link.version);
            }, (text) => fail({ error: text }));
            children.push(E('div', { class: 'mx-quickadd mx-po0__add' }, [version, address, serviceId, token, note, add]));
            children.push(error);
            children.push(v2Hint);
            children.push(E('div', { class: 'mx-po0__note' }, _('Choose the API version the po0 dashboard gives you: v1 takes the server address, v2 the serviceId. You can also paste the whole report link.')));
            children.push(E('div', { class: 'mx-po0__note' }, _('Fill in the po0 whitelist server address (IP or domain, port optional, e.g. 1.2.3.4 or fw.example.com:8443); it is not necessarily the node address. Copy the token from the po0 dashboard.')));
            card.replaceChildren(...children);
        };
        draw(current);
        return card;
    },

    // 编辑主控登记的一台 po0（规格 po0-panel-override.md §4、po0-v2-clients.md §4）：接口版本、地址（v1）或 serviceId（v2）/ token（密码框）/
    // 槽位 /「启用」，每栏下面写主控给的原值（token 脱敏）。切来切去另一种填的值留着，保存时一起交（不合法就不交）。老内核的状态里没有 version：只有 v1。
    // 预填当前的有效值；token 框留空 = 不改（界面拿不到完整 token），槽位留空 = 不带槽位；与主控相同的值不记成修改（meowx-core 里比）。
    // 校验不过就地提示、不保存；有本机修改时底部有「恢复主控配置」。onSave(fields) / onReset() 回 meowx-core 的回包，成功时由卡片重画。
    // onReset 为 null = 改自己添加的一条（po0 edit）：不写主控原值、没有「启用」与「恢复」，多一栏备注
    renderPo0PanelEditor: function (server, onSave, onReset, onCancel) {
        const custom = onReset == null;
        const origin = server.origin ?? {};
        const error = E('div', { class: 'mx-account__error', hidden: '' });
        const fail = (text) => {
            error.textContent = text || _('Operation failed');
            error.hidden = false;
        };
        const currentToken = String(server.token ?? '').replace(/@[0-9]+$/, '');
        const address = E('input', { type: 'text', class: 'mx-quickadd__input', value: (custom ? server.address : server.host) ?? '', autocomplete: 'off', spellcheck: 'false',
            placeholder: _('Whitelist server address: IP or domain, port optional'), 'aria-label': _('po0 whitelist address') });
        const serviceId = E('input', { type: 'text', class: 'mx-quickadd__input', value: server.service_id != null ? String(server.service_id) : '',
            autocomplete: 'off', spellcheck: 'false', placeholder: _('serviceId, a positive integer'), 'aria-label': 'serviceId' });
        const token = E('input', { type: 'password', class: 'mx-quickadd__input', autocomplete: 'new-password', 'aria-label': _('po0 token'),
            placeholder: currentToken ? _('Leave empty to keep %s').format(currentToken) : _('Token, starts with pgnfw_') });
        const slot = E('input', { type: 'text', class: 'mx-quickadd__input', inputmode: 'numeric', maxlength: 2, autocomplete: 'off',
            value: server.slot != null ? String(server.slot) : '', placeholder: _('Empty = no slot'), 'aria-label': _('po0 slot') });
        const note = E('input', { type: 'text', class: 'mx-quickadd__input', value: server.note ?? '', placeholder: _('Note (optional)'), maxlength: 40,
            autocomplete: 'off', 'aria-label': _('Note (optional)') });
        const enabled = E('input', { type: 'checkbox', 'aria-label': _('Report this po0 server') });
        enabled.checked = server.enabled !== false;
        const field = (label, input, originText) => E('div', { class: 'mx-po0edit__field' }, [
            E('div', { class: 'mx-po0edit__label' }, label),
            input,
            custom ? '' : E('div', { class: 'mx-po0edit__origin' }, _('Panel value: %s').format(originText))
        ]);
        const save = E('button', {
            type: 'button',
            class: 'cbi-button cbi-button-action',
            click: (ev) => {
                const v2 = version.value == 'v2';
                const a = address.value.trim(), id = serviceId.value.trim(), t = token.value.trim(), s = slot.value.trim();
                const badAddress = !/^[\[\]A-Za-z0-9.:\/_-]{1,255}$/.test(a);
                const badServiceId = !validServiceId(id);
                const badToken = t != '' && !/^pgnfw_[A-Za-z0-9_-]{4,200}$/.test(t);
                const badSlot = !/^[0-9]{0,2}$/.test(s);
                address.classList.toggle('is-invalid', !v2 && badAddress);
                serviceId.classList.toggle('is-invalid', v2 && badServiceId);
                token.classList.toggle('is-invalid', badToken);
                slot.classList.toggle('is-invalid', badSlot);
                if (v2 && badServiceId) {
                    return fail(_('The serviceId should be a positive integer'));
                }
                if (!v2 && badAddress) {
                    return fail(a ? _('Invalid address: fill in an IP or domain, port optional') : _('Enter the po0 whitelist server address'));
                }
                if (badToken) {
                    return fail(t.includes('@') ? _('Fill the slot in its own field, not as @slot after the token') : _('The token should start with pgnfw_'));
                }
                if (badSlot) {
                    return fail(_('The slot is a whole number from 0 to 99; leave it empty for no slot'));
                }
                error.hidden = true;
                const fields = custom ? { token: t, slot: s, note: note.value.trim() } : { token: t, slot: s, enabled: enabled.checked };
                if (!badAddress) {
                    fields.address = a;
                }
                if (server.version) {
                    fields.version = version.value;
                    if (!badServiceId) {
                        fields.serviceId = id;
                    }
                }
                return this.busy(ev.currentTarget, () => onSave(fields).then((res) => {
                    if (!res?.success) {
                        fail(res?.error);
                    }
                }, (err) => fail(String(err?.message ?? err))));
            }
        }, _('Save'));
        const addressField = field(_('po0 whitelist address'), address, origin.address || '-');
        const serviceIdField = field('serviceId', serviceId, origin.service_id != null ? String(origin.service_id) : '-');
        const v2Hint = E('div', { class: 'mx-po0__token mx-po0edit__hint' }, po0V2Hint());
        const showVersion = (v) => {
            addressField.hidden = v == 'v2';
            serviceIdField.hidden = v2Hint.hidden = v != 'v2';
        };
        const version = po0VersionSegment(server.version ?? 'v1', showVersion);
        showVersion(version.value);
        // 粘整条上报链接：拆开填好，并切到对应的版本
        watchPo0Link([address, serviceId, token], (link) => {
            if (link.version == 'v2' && !server.version) {
                return fail(_('The running core does not support v2 yet'));
            }
            error.hidden = true;
            if (link.version == 'v2') {
                serviceId.value = link.serviceId;
            } else {
                address.value = link.address;
            }
            token.value = link.token;
            slot.value = link.slot;
            version.select(link.version);
            showVersion(link.version);
        }, fail);
        for (const input of [address, serviceId, token, slot, note]) {
            input.addEventListener('keydown', (ev) => {
                if (ev.key == 'Enter') {
                    ev.preventDefault();
                    save.click();
                } else if (ev.key == 'Escape') {
                    onCancel();
                }
            });
        }
        const actions = [save, E('button', { type: 'button', class: 'cbi-button', click: onCancel }, _('Cancel'))];
        if (!custom && server.override) {
            actions.push(E('button', {
                type: 'button',
                class: 'cbi-button cbi-button-negative mx-po0edit__reset',
                click: (ev) => this.busy(ev.currentTarget, () => onReset().then((res) => {
                    if (!res?.success) {
                        fail(res?.error);
                    }
                }, (err) => fail(String(err?.message ?? err))))
            }, _('Restore panel settings')));
        }
        requestAnimationFrame(() => (version.value == 'v2' ? serviceId : address).focus());
        return E('div', { class: 'mx-po0__row mx-po0__row--edit mx-po0edit' }, [
            E('div', { class: 'mx-po0__main' }, [
                E('div', { class: 'mx-po0__addr' }, custom
                    ? server.note || po0Endpoint(server, server.address || '-')
                    : server.name || po0Endpoint(server, server.host || '-')),
                custom ? '' : E('div', { class: 'mx-po0__token' }, _('Changes only apply to reports from this router and are not written back to the panel.')),
                server.version ? E('div', { class: 'mx-po0edit__version' }, [
                    field(_('po0 API version'), version, origin.version || 'v1')
                ]) : '',
                E('div', { class: 'mx-po0edit__fields' }, [
                    addressField,
                    serviceIdField,
                    field(_('po0 token'), token, origin.token || '-'),
                    field(_('po0 slot'), slot, origin.slot != null ? String(origin.slot) : _('No slot'))
                ]),
                custom ? E('div', { class: 'mx-po0edit__fields' }, [field(_('Note (optional)'), note)]) : '',
                v2Hint,
                custom ? '' : E('label', { class: 'mx-po0edit__enable' }, [enabled, E('span', {}, _('Report this po0 server'))]),
                error,
                E('div', { class: 'mx-po0edit__actions' }, actions)
            ])
        ]);
    },

    // 改备注的一行（po0 自定义服务器 / GGY token 共用）：输入框 + 保存 / 取消，空 = 清除备注；最多 40 个字
    renderNoteEditor: function (note, sub, onSave, onCancel) {
        const input = E('input', { type: 'text', class: 'mx-quickadd__input', placeholder: _('Note (optional)'), maxlength: 40, autocomplete: 'off', value: note ?? '' });
        const save = E('button', {
            type: 'button',
            class: 'cbi-button cbi-button-action',
            click: (ev) => onSave(ev.currentTarget, input.value.trim())
        }, _('Save'));
        input.addEventListener('keydown', (ev) => {
            if (ev.key == 'Enter') {
                save.click();
            } else if (ev.key == 'Escape') {
                onCancel();
            }
        });
        const row = E('div', { class: 'mx-po0__row mx-po0__row--edit' }, [
            E('div', { class: 'mx-po0__main' }, [
                E('div', { class: 'mx-po0__token' }, sub),
                E('div', { class: 'mx-quickadd' }, [input, save, E('button', { type: 'button', class: 'cbi-button', click: onCancel }, _('Cancel'))])
            ])
        ]);
        requestAnimationFrame(() => input.focus());
        return row;
    },

    // GGY 加白卡（同客户端「GGY 加白」，紧跟 po0 加白卡）：开关 + token 列表（备注 / 脱敏写法 + 上一次的结果）。
    // 打开开关、开着时添加会当场报一次，回包里带着结果，用它原地重画；列表只显示脱敏写法，完整 token 只在输入框里出现
    renderGgyCard: function (ggy) {
        const card = E('div', { class: 'mx-account mx-po0 mx-ggy' });
        let editing = -1;
        const draw = (state) => {
            const error = E('div', { class: 'mx-account__error', hidden: '' });
            const fail = (res) => {
                error.textContent = res?.error || _('Operation failed');
                error.hidden = false;
            };
            const act = (button, action, opts) => this.busy(button, () =>
                this.ggy(action, opts).then((res) => {
                    if (!res?.success) {
                        return fail(res);
                    }
                    editing = -1;
                    draw(res);
                }));

            const toggle = E('input', { type: 'checkbox', 'aria-label': _('GGY Whitelist') });
            toggle.checked = !!state.enabled;
            toggle.addEventListener('change', () => {
                toggle.disabled = true;
                this.ggy(toggle.checked ? 'enable' : 'disable').then((res) => {
                    if (!res?.success) {
                        toggle.checked = !toggle.checked;
                        toggle.disabled = false;
                        return fail(res);
                    }
                    draw(res);
                }, (err) => {
                    toggle.checked = !toggle.checked;
                    toggle.disabled = false;
                    fail({ error: String(err?.message ?? err) });
                });
            });

            const children = [
                E('div', { class: 'mx-po0__head' }, [
                    E('div', { class: 'mx-po0__title' }, [
                        E('span', { class: 'mx-subcard__label' }, _('GGY Whitelist')),
                        E('div', { class: 'mx-account__hint' }, _('Report this device\'s public IP to the firewall whitelist of GGY (Guguyun) servers: fill in the token from the share link (or paste the whole link). It is whitelisted automatically every 10 minutes and whenever the network changes; reports go direct.'))
                    ]),
                    toggle
                ])
            ];

            const tokens = state.tokens ?? [];
            children.push(E('div', { class: 'mx-po0__group' }, _('Tokens (%d)').format(tokens.length)));
            if (tokens.length > 0) {
                children.push(E('div', { class: 'mx-po0__list' }, tokens.map((item, i) => {
                    if (editing == i) {
                        return this.renderNoteEditor(item.note, item.token,
                            (button, note) => act(button, 'note', { index: i, note: note }),
                            () => { editing = -1; draw(state); });
                    }
                    return E('div', { class: 'mx-po0__row' }, [
                        E('div', { class: 'mx-po0__main' }, [
                            item.note ? E('div', { class: 'mx-po0__name' }, item.note) : E('div', { class: 'mx-po0__addr' }, item.token),
                            item.note ? E('div', { class: 'mx-po0__token' }, item.token) : '',
                            whitelistResultLine(item.result, ggyResultText)
                        ]),
                        E('button', {
                            type: 'button',
                            class: 'cbi-button',
                            click: () => { editing = i; draw(state); }
                        }, _('Note')),
                        E('button', {
                            type: 'button',
                            class: 'cbi-button cbi-button-negative',
                            click: (ev) => act(ev.currentTarget, 'remove', { index: i })
                        }, _('Delete'))
                    ]);
                })));
            }
            if (tokens.some((item) => item.result?.invalid)) {
                children.push(E('div', { class: 'mx-po0__empty' }, _('A token is invalid or expired: generate a new share link on GGY, add it, and delete the old one.')));
            }
            if (!state.enabled && tokens.length > 0) {
                children.push(E('div', { class: 'mx-po0__empty' }, _('"GGY Whitelist" is off, so these tokens are not reported for now.')));
            }

            const token = E('input', { type: 'password', class: 'mx-quickadd__input', placeholder: _('Token, or paste the whole share link'), autocomplete: 'new-password' });
            const note = E('input', { type: 'text', class: 'mx-quickadd__input', placeholder: _('Note (optional)'), maxlength: 40, autocomplete: 'off' });
            const add = E('button', {
                type: 'button',
                class: 'cbi-button cbi-button-action',
                click: (ev) => {
                    const t = this.parseGgyToken(token.value);
                    token.classList.toggle('is-invalid', !t);
                    if (!t) {
                        error.textContent = token.value.trim() ? _('Invalid token format') : _('Please enter the token');
                        error.hidden = false;
                        return;
                    }
                    return act(ev.currentTarget, 'add', { token: t, note: note.value.trim() });
                }
            }, _('Add'));
            token.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') add.click(); });
            note.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') add.click(); });
            children.push(E('div', { class: 'mx-quickadd mx-po0__add' }, [token, note, add]));
            children.push(error);
            card.replaceChildren(...children);
        };
        draw(ggy ?? {});
        return card;
    },

    mkcloudStatus: function () {
        return L.resolveDefault(callMeowXMkcloud('status', '', ''), { success: false, products: [] });
    },

    renderMkcloudCard: function (initial) {
        const card = E('div', { class: 'mx-account mx-po0' });
        let pending = false;
        const draw = (state) => {
            const products = state.products || [];
            const error = E('p', { class: 'error' });
            const toggle = E('input', { type: 'checkbox', 'aria-label': _('Mkcloud IP whitelist') });
            toggle.checked = !!state.enabled;
            toggle.disabled = products.length === 0;
            const act = async (action, id = '', key = '') => {
                if (pending) return;
                pending = true;
                toggle.disabled = true;
                try {
                    const res = await callMeowXMkcloud(action, id, key);
                    if (!res?.success) throw new Error();
                    draw(res);
                } catch (_) {
                    error.textContent = _('Check the product ID, API Key and core version.');
                    toggle.checked = !!state.enabled;
                    toggle.disabled = products.length === 0;
                } finally {
                    pending = false;
                }
            };
            toggle.addEventListener('change', () => act(toggle.checked ? 'enable' : 'disable'));
            const button = (label, click) => E('button', { type: 'button', class: 'btn', click }, label);
            const id = E('input', { type: 'text', placeholder: _('hosting_id or product API URL') });
            const key = E('input', { type: 'password', autocomplete: 'new-password', placeholder: 'API Key (pwl_…)' });
            const save = () => {
                let value = id.value.trim();
                if (!/^[1-9][0-9]{0,17}$/.test(value)) {
                    try {
                        const url = new URL(value, 'https://www.mkcloud.net/');
                        if (url.origin === 'https://www.mkcloud.net' && url.pathname === '/index.php' &&
                            url.searchParams.get('m') === 'provincewhitelist') value = url.searchParams.get('hosting_id');
                    } catch (_) { /* validated below */ }
                }
                if (!/^[1-9][0-9]{0,17}$/.test(value) || !/^pwl_[A-Za-z0-9_-]{8,256}$/.test(key.value.trim())) {
                    error.textContent = _('Check the product ID, API Key and core version.');
                    return;
                }
                act('set', value, key.value.trim());
            };
            const rows = [
                E('label', { class: 'mx-subcard__label' }, [toggle, ' ', _('Mkcloud IP whitelist')]),
                E('div', { class: 'mx-account__hint' }, _('Checks direct public IPv4 on start, WAN changes and every 10 minutes. Adding it switches to IP mode and removes the oldest rule, including manual subnets, when full.')),
                error
            ];
            for (const p of products) {
                const result = p.error || (p.ip ? _('Added %s').format(p.ip) + (p.removed_ip ? _(' (removed %s)').format(p.removed_ip) : '') : _('Not yet reported'));
                rows.push(E('div', { class: 'mx-quickadd' }, [
                    E('span', {}, '#' + p.hosting_id + ' · ' + result),
                    button(_('Remove from this device'), () => act('remove', p.hosting_id))
                ]));
            }
            rows.push(E('div', { class: 'mx-quickadd mx-po0__add' }, [id, key, button(_('Save'), save)]));
            if (state.enabled) rows.push(button(_('Whitelist now'), () => act('report')));
            card.replaceChildren(...rows);
        };
        draw(initial || {});
        return card;
    },

    // AkileCDN 白名单卡（同客户端「辅助功能 → AkileCDN 白名单」+「AkileCDN 节点」子页）：开关、API Key（只显示脱敏写法，完整值只在输入框里）、
    // 节点列表与每个节点上一次的结果、「从订阅添加节点」（订阅里的代理节点 → 按节点端口查 Akile 的规则 → 一条直接加、多条让用户选）。
    // 打开开关、换 Key、开着时添加由路由器当场查出口 IP 并写一次，回包里带着结果，用它原地重画；页面开着、开关开着时每 3 秒刷新一次结果
    renderAkileCard: function (akile) {
        const card = E('div', { class: 'mx-account mx-po0 mx-akile' });
        let state = akile ?? {};
        let picker = null;        // null / { step: 'nodes', nodes } / { step: 'rules', node, rules }
        let changingKey = false;
        let working = false;
        const text = (s) => this.akileText(s);

        const draw = () => {
            const error = E('div', { class: 'mx-account__error', hidden: '' });
            const fail = (res) => {
                error.textContent = text(res?.error) || _('Operation failed');
                error.hidden = false;
            };
            // 写操作：成功后用回包重画（收起选择器、Key 输入框）
            const act = (button, call) => this.busy(button, () => {
                working = true;
                return call().then((res) => {
                    if (!res?.success) {
                        return fail(res);
                    }
                    state = res;
                    picker = null;
                    changingKey = false;
                    draw();
                }, (err) => fail({ error: String(err?.message ?? err) })).finally(() => { working = false; });
            });

            const toggle = E('input', { type: 'checkbox', 'aria-label': _('AkileCDN Whitelist') });
            toggle.checked = !!state.enabled;
            toggle.addEventListener('change', () => {
                toggle.disabled = true;
                working = true;
                this.akile(toggle.checked ? 'enable' : 'disable').then((res) => {
                    if (!res?.success) {
                        toggle.checked = !toggle.checked;
                        toggle.disabled = false;
                        return fail(res);
                    }
                    state = res;
                    draw();
                }, (err) => {
                    toggle.checked = !toggle.checked;
                    toggle.disabled = false;
                    fail({ error: String(err?.message ?? err) });
                }).finally(() => { working = false; });
            });

            const children = [
                E('div', { class: 'mx-po0__head' }, [
                    E('div', { class: 'mx-po0__title' }, [
                        E('span', { class: 'mx-subcard__label' }, _('AkileCDN Whitelist')),
                        E('div', { class: 'mx-account__hint' }, _('Write the router\'s direct public IPv4 into the entry whitelist of the selected AkileCDN rules. It is updated right away when the service starts or the network changes, and the public IP is checked every 10 minutes and only written when it changed. A rule holds only one IP, so devices that all turn this on overwrite each other.'))
                    ]),
                    toggle
                ])
            ];

            // API Key：有了显示脱敏写法 +「更换」/「删除」，没有（或正在更换）时是密码输入框 +「保存」
            children.push(E('div', { class: 'mx-po0__group' }, _('API Key')));
            if (state.has_key && !changingKey) {
                children.push(E('div', { class: 'mx-po0__list' }, E('div', { class: 'mx-po0__row' }, [
                    E('div', { class: 'mx-po0__main' }, E('div', { class: 'mx-po0__addr' }, state.key)),
                    E('button', { type: 'button', class: 'cbi-button', click: () => { changingKey = true; draw(); } }, _('Change')),
                    E('button', {
                        type: 'button',
                        class: 'cbi-button cbi-button-negative',
                        click: (ev) => act(ev.currentTarget, () => this.akile('clearkey'))
                    }, _('Delete'))
                ])));
            } else {
                const input = E('input', { type: 'password', class: 'mx-quickadd__input', placeholder: _('API Key, starts with ak_'), autocomplete: 'new-password' });
                const save = E('button', {
                    type: 'button',
                    class: 'cbi-button cbi-button-action',
                    click: (ev) => {
                        const key = this.parseAkileKey(input.value);
                        input.classList.toggle('is-invalid', !key);
                        if (!key) {
                            error.textContent = input.value.trim() ? _('The API Key should start with ak_') : _('Enter the API Key first');
                            error.hidden = false;
                            return;
                        }
                        return act(ev.currentTarget, () => this.akile('setkey', { key: key }));
                    }
                }, _('Save'));
                input.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') save.click(); });
                const row = [input, save];
                if (changingKey) {
                    row.push(E('button', { type: 'button', class: 'cbi-button', click: () => { changingKey = false; draw(); } }, _('Cancel')));
                }
                children.push(E('div', { class: 'mx-quickadd mx-po0__add mx-akile__key' }, row));
                children.push(E('div', { class: 'mx-po0__note' }, _('Create an API Key (starting with ak_) under "Open API" in the AkileCDN dashboard. The key has the same permissions as the account and is only stored on this device.')));
            }

            // 节点列表：节点名 +「规则 #id · 说明 · 端口」+ 上一次的结果
            const resultLine = (r) => {
                if (!r) {
                    return E('div', { class: 'mx-ggy__result' }, _('Not updated yet'));
                }
                const when = +r.at > 0 ? ' · ' + relativeTime(r.at) : '';
                if (r.ok) {
                    return E('div', { class: 'mx-ggy__result is-ok' }, (r.kind == 'updated' ? _('Updated to %s') : _('Already %s')).format(r.ip) + when);
                }
                const reason = text(r.error) || _('Operation failed');
                return E('div', { class: 'mx-ggy__result is-failed', title: reason }, reason + when);
            };
            const nodes = state.nodes ?? [];
            const max = +state.max || 20;
            children.push(E('div', { class: 'mx-po0__group' }, _('AkileCDN Nodes (%d)').format(nodes.length)));
            if (nodes.length > 0) {
                children.push(E('div', { class: 'mx-po0__list' }, nodes.map((n, i) => E('div', { class: 'mx-po0__row' }, [
                    E('div', { class: 'mx-po0__main' }, [
                        E('div', { class: 'mx-akile__name' }, n.name),
                        E('div', { class: 'mx-po0__token' }, [_('Rule #%s').format(n.rule_id)].concat(n.label ? [n.label] : [], [_('Port %d').format(n.port)]).join(' · ')),
                        resultLine(n.result)
                    ]),
                    E('button', {
                        type: 'button',
                        class: 'cbi-button cbi-button-negative',
                        click: (ev) => act(ev.currentTarget, () => this.akile('remove', { index: i }))
                    }, _('Delete'))
                ]))));
            }
            if (!state.enabled && nodes.length > 0) {
                children.push(E('div', { class: 'mx-po0__empty' }, _('"AkileCDN Whitelist" is off, so the added nodes are not updated for now.')));
            }

            if (picker) {
                children.push(this.renderAkilePicker(picker, state, {
                    cancel: () => { picker = null; draw(); },
                    back: () => { picker = { step: 'nodes', nodes: picker.nodes }; draw(); },
                    fail: fail,
                    // 点了一个节点：按它的端口查规则，0 条报原因、1 条直接加、多条让用户选
                    pickNode: (button, node) => this.busy(button, () => {
                        working = true;
                        error.hidden = true;
                        return this.akile('rules', { port: node.port }).then((res) => {
                            if (!res?.success) {
                                return fail(res);
                            }
                            const rules = res.rules ?? [];
                            if (rules.length == 0) {
                                return fail({ error: _('No rule listens on port %d: make sure this node is an AkileCDN forward and the API Key belongs to the account of this rule.').format(node.port) });
                            }
                            if (rules.length == 1) {
                                return this.akile('add', { rule_id: rules[0].id, port: node.port, name: node.name, label: rules[0].summary ?? '' }).then((added) => {
                                    if (!added?.success) {
                                        return fail(added);
                                    }
                                    state = added;
                                    picker = null;
                                    draw();
                                });
                            }
                            picker = { step: 'rules', node: node, rules: rules, nodes: picker.nodes };
                            draw();
                        }, (err) => fail({ error: String(err?.message ?? err) })).finally(() => { working = false; });
                    }),
                    pickRule: (button, node, rule) => act(button, () => this.akile('add', { rule_id: rule.id, port: node.port, name: node.name, label: rule.summary ?? '' }))
                }));
            } else {
                const add = E('button', {
                    type: 'button',
                    class: 'cbi-button cbi-button-action',
                    click: (ev) => this.busy(ev.currentTarget, () => {
                        error.hidden = true;
                        return this.akile('nodes').then((res) => {
                            if (!res?.success) {
                                return fail(res);
                            }
                            picker = { step: 'nodes', nodes: res.nodes ?? [] };
                            draw();
                        }, (err) => fail({ error: String(err?.message ?? err) }));
                    })
                }, _('Add Node from Subscription'));
                const blocked = !state.has_key ? _('Enter the API Key first') : (nodes.length >= max ? _('20 nodes at most') : '');
                if (blocked) {
                    add.disabled = true;
                }
                children.push(E('div', { class: 'mx-akile__actions' }, [add, blocked ? E('span', { class: 'mx-po0__empty' }, blocked) : '']));
            }
            children.push(error);
            card.replaceChildren(...children);
        };
        draw();

        // 页面开着、开关开着时每 3 秒刷新一次结果（定时 / 换网报过之后跟上）；正在操作、选节点、改 Key 时不打断
        let seen = false;
        const timer = setInterval(() => {
            if (!card.isConnected) {
                if (seen) {
                    clearInterval(timer);
                }
                return;
            }
            seen = true;
            if (document.hidden || card.offsetParent === null || !state.enabled || working || picker || changingKey || !(state.nodes ?? []).length) {
                return;
            }
            this.akileStatus().then((res) => {
                if (res?.success && !working && !picker && !changingKey && JSON.stringify([res.enabled, res.key, res.nodes]) != JSON.stringify([state.enabled, state.key, state.nodes])) {
                    state = res;
                    draw();
                }
            });
        }, 3000);
        return card;
    },

    // 「从订阅添加节点」的两步：选节点（带搜索）→ 同一端口有多条规则时选规则（「选择要加白的规则」）
    renderAkilePicker: function (picker, state, handlers) {
        const box = E('div', { class: 'mx-akile__picker' });
        const cancel = E('button', { type: 'button', class: 'cbi-button', click: handlers.cancel }, _('Cancel'));
        const added = {};
        for (const n of state.nodes ?? []) {
            added[String(n.rule_id)] = true;
        }
        if (picker.step == 'rules') {
            const node = picker.node;
            box.appendChild(E('div', { class: 'mx-akile__pickhead' }, [
                E('div', { class: 'mx-akile__picktitle' }, [
                    E('div', {}, _('Choose the rule to whitelist')),
                    E('div', { class: 'mx-po0__token' }, `${node.name} · ${node.server}:${node.port}`)
                ]),
                E('button', { type: 'button', class: 'cbi-button', click: handlers.back }, _('Back')),
                cancel
            ]));
            box.appendChild(E('div', { class: 'mx-akile__options' }, picker.rules.map((rule) => {
                const parts = [_('Rule #%s').format(rule.id)];
                if (rule.summary) {
                    parts.push(rule.summary);
                }
                if (rule.node_id) {
                    parts.push(_('Node %s').format(rule.node_id));
                }
                parts.push(_('Current whitelist %s').format(rule.entry_whitelist || _('Not set')));
                const done = added[String(rule.id)];
                const option = E('button', {
                    type: 'button',
                    class: 'mx-akile__option',
                    click: (ev) => handlers.pickRule(ev.currentTarget, node, rule)
                }, [
                    E('div', { class: 'mx-akile__optname' }, parts.join(' · ')),
                    done ? E('div', { class: 'mx-po0__token' }, _('This rule has already been added')) : ''
                ]);
                if (done) {
                    option.disabled = true;
                }
                return option;
            })));
            return box;
        }

        const nodes = picker.nodes ?? [];
        const search = E('input', { type: 'search', class: 'mx-quickadd__input', placeholder: _('Search nodes'), autocomplete: 'off', spellcheck: 'false' });
        const list = E('div', { class: 'mx-akile__options' });
        const fill = () => {
            const q = search.value.trim().toLowerCase();
            const shown = nodes.filter((n) => !q || String(n.name).toLowerCase().includes(q) || `${n.server}:${n.port}`.toLowerCase().includes(q));
            if (nodes.length == 0) {
                list.replaceChildren(E('div', { class: 'mx-po0__empty' }, _('No nodes to choose from in the current subscription')));
                return;
            }
            if (shown.length == 0) {
                list.replaceChildren(E('div', { class: 'mx-po0__empty' }, _('No matching nodes')));
                return;
            }
            list.replaceChildren(...shown.map((n) => E('button', {
                type: 'button',
                class: 'mx-akile__option',
                click: (ev) => handlers.pickNode(ev.currentTarget, n)
            }, [
                E('div', { class: 'mx-akile__optname' }, n.name),
                E('div', { class: 'mx-po0__token' }, `${n.server}:${n.port}` + (n.type ? ` · ${n.type}` : ''))
            ])));
        };
        search.addEventListener('input', fill);
        fill();
        box.appendChild(E('div', { class: 'mx-akile__pickhead' }, [
            E('div', { class: 'mx-akile__picktitle' }, _('Choose a node in the current subscription')),
            cancel
        ]));
        if (nodes.length > 0) {
            box.appendChild(E('div', { class: 'mx-quickadd' }, search));
        }
        box.appendChild(list);
        return box;
    },

    // 订阅显示名：没名字时用链接的主机名（同客户端 SubProfile 的缺省名）
    subscriptionName: function (section) {
        if (section.name) {
            return section.name;
        }
        const m = String(section.url || '').match(/^[a-z][a-z0-9+.-]*:\/\/([^\/:?#]+)/i);
        return m ? m[1] : _('Subscription');
    },

    // 用量条 + 剩余 / 到期 / 更新时间（同客户端首页订阅条）。section 是 uci 里的订阅节
    renderUsage: function (section, onRefresh) {
        const used = +section.used_bytes, total = +section.total_bytes;
        const hasTotal = isFinite(total) && total > 0;
        const ratio = hasTotal ? Math.min(1, Math.max(0, used / total)) : 0;
        const parts = [];
        if (hasTotal) {
            parts.push(_('Remaining %s').format(formatBytes(Math.max(0, total - used))));
        } else if (section.success == '1') {
            parts.push(_('Unlimited'));
        }
        if (+section.expire_ts > 0) {
            const days = Math.floor((+section.expire_ts - Date.now() / 1000) / 86400);
            parts.push(days < 0 ? _('Expired') : _('Expires in %d days').format(days));
        }
        // 上次更新失败：按钮上是短原因（下载失败 / 内容无效 / 内核测试没过），悬停看具体原因；用的仍是上次下载成功的那份
        const failed = section.success == '0';
        const updated = E('button', {
            type: 'button',
            class: 'mx-sub__updated' + (failed ? ' is-failed' : ''),
            title: failed ? this.subscriptionError(section) : _('Update'),
            click: onRefresh ? (ev) => this.busy(ev.currentTarget, onRefresh) : null
        }, failed ? this.subscriptionErrorLabel(section) : (+section.update_ts > 0 ? _('Updated %s').format(relativeTime(section.update_ts)) : _('Never updated')));
        return E('div', { class: 'mx-sub__usage' }, [
            E('div', { class: 'mx-sub__bar' + (hasTotal ? '' : ' is-empty') }, E('span', { style: `transform: scaleX(${ratio})` })),
            E('div', { class: 'mx-sub__line' }, [
                E('span', { class: 'mx-sub__amount' }, hasTotal ? `${formatBytes(used)} / ${formatBytes(total)}` : (used > 0 ? formatBytes(used) : '')),
                E('span', { class: 'mx-sub__meta' }, parts.join(' · ')),
                updated
            ])
        ]);
    },

    // 「粘贴订阅链接 → 添加」：名字下载后自动取（同客户端导入订阅）。onAdded(section_id) 在成功后调
    renderQuickAdd: function (onAdded) {
        const input = E('input', { type: 'url', class: 'mx-quickadd__input', placeholder: _('Paste subscription link') });
        const add = E('button', {
            type: 'button',
            class: 'cbi-button cbi-button-action',
            click: (ev) => this.busy(ev.currentTarget, () => {
                const url = input.value.trim();
                if (!/^https?:\/\/\S+$/.test(url)) {
                    input.focus();
                    input.classList.add('is-invalid');
                    return;
                }
                input.classList.remove('is-invalid');
                return this.addSubscription(url).then((res) => {
                    if (!res?.success) {
                        ui.addNotification(null, E('p', _('Subscription added, but the update failed: %s. Check the link and update it again.').format(this.subscriptionError(res))), 'warning');
                    }
                    input.value = '';
                    return onAdded ? onAdded(res?.section_id) : null;
                });
            })
        }, _('Add Subscription'));
        input.addEventListener('keydown', (ev) => { if (ev.key == 'Enter') add.click(); });
        return E('div', { class: 'mx-quickadd' }, [input, add]);
    },

    // MeowX 页面主题（view/meowx/meowx.css，与客户端同一套设计语言）：注入样式、按主题实际底色定深浅、
    // 卡片错峰进场。每个页面 render 都经它：return meowx.decorate(m.render(), { hero })。
    decorate: function (rendered, options) {
        options = options || {};
        // 样式表每次按 no-cache 取（uhttpd 有 ETag，没变只回 304）：LuCI 的 resource_version 升级我们的包时不一定变，
        // 用 <link> 会一直拿缓存里的旧样式。页面等样式就位再出来，不闪一下无样式的样子。
        if (!this.themeReady) {
            this.themeReady = fetch(L.resource('view/meowx/meowx.css'), { cache: 'no-cache', credentials: 'same-origin' })
                .then(function (res) { return res.ok ? res.text() : ''; })
                .then(function (css) { document.head.appendChild(E('style', { id: 'mx-css' }, css)); })
                .catch(function () { });
        }
        // 先读主题自己的底色（加 .mx-page 之前），按亮度判断深浅：不依赖 bootstrap / argon 等各自的深色写法
        // 主题标了 data-darkmode（bootstrap）就由 CSS 跟着它走；没标的才按底色亮度判断
        if (!document.body.classList.contains('mx-page') && !document.documentElement.hasAttribute('data-darkmode')) {
            const rgb = (getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g) || ['255', '255', '255']).map(Number);
            const transparent = rgb.length > 3 && rgb[3] === 0;
            const luma = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
            document.body.classList.toggle('mx-dark', !transparent && luma < 0.45);
        }
        document.body.classList.add('mx-page');
        return Promise.all([rendered, this.themeReady]).then(function (results) {
            const node = results[0];
            const map = node.id === 'cbi-meowx' ? node : node.querySelector('#cbi-meowx');
            if (!map) {
                return node;
            }
            map.classList.add('mx');
            // 画布挂在 #view 上：这时 #view 里还是「加载中」，LuCI 紧接着在同一轮里换成内容，样式随内容一起出现
            document.getElementById('view')?.classList.add('mx-view');
            // 主卡 / 订阅卡收进一个容器（display: contents，不影响布局）。LuCI 点「保存」等按钮后会重画整张表单、
            // 把地图下的子节点全换掉，容器跟着没了——盯住它，没了就原样放回（不重播进场动画），否则主卡消失、页面跳一下
            let head = null;
            if (options.hero) {
                map.classList.add('mx-has-hero');
                head = E('div', { class: 'mx-head' }, [].concat(options.hero));
                const place = function () {
                    const descr = map.querySelector(':scope > .cbi-map-descr');
                    map.insertBefore(head, descr ? descr.nextSibling : map.firstChild);
                };
                place();
                new MutationObserver(function () {
                    if (!head.isConnected || head.parentNode !== map) {
                        place();
                    }
                }).observe(map, { childList: true });
            }
            // 只给前 12 张卡错峰，后面的随第 12 张一起出来（同客户端节点卡的 StaggerIn）；页面在后台时不播，直接显示。
            // 只在第一次渲染时播：表单重画出来的新卡直接显示
            if (!document.hidden) {
                const cards = map.querySelectorAll(':scope > .mx-head > .mx-hero, :scope > .mx-head > .mx-cards > *, :scope > .cbi-section, :scope > .cbi-section-create');
                cards.forEach(function (card, i) {
                    card.style.setProperty('--mx-i', Math.min(i, 12));
                    card.classList.add('mx-enter');
                });
            }
            return node;
        });
    },

    // 原地刷新整张表单：重新读 uci、按新值重画（主卡 / 订阅卡由 decorate 的容器保住）。用来代替整页刷新——
    // 整页刷新会白屏一下、卡片进场动画重播
    reloadMap: function (map) {
        uci.unload('meowx');
        return map.load().then(function () {
            return map.reset();
        });
    },

    // 按钮执行期间转圈、禁止重复点；结束（成功或失败）恢复
    busy: function (button, action) {
        if (button.disabled) {
            return Promise.resolve();
        }
        button.disabled = true;
        button.classList.add('spinning');
        return Promise.resolve().then(action).finally(function () {
            button.disabled = false;
            button.classList.remove('spinning');
        });
    },
})
