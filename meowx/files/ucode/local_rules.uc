'use strict';

// 本地规则（规格 miaomiaowuC/Design/local-rules.md，五端 + 主控同一份）：「这个域名走 直连 / 代理（跟随主代理组）/ 指定的代理组 / 拒绝」。
// 存 UCI 的 `config local_rule`（match = domain / suffix / ip、value、action = direct / proxy / reject、group 可缺省），
// 顺序 = 匹配顺序，新加的在最前，同一个（match, value）只有一条，上限 1000。
// 生效：mixin.uc 生成运行配置时把它们放在 po0 直连规则之后、混入规则之前（rules 只在规则模式下被内核查，全局 / 直连模式不看）。
// 这里除了 load_brief（调 yq 读配置里的代理组）都是纯函数：mixin.uc、rpcd（luci.meowx）与测试（tests/local_rules_test.uc）共用

import { popen } from 'fs';

export const MAX_RULES = 1000;

const MATCHES = [ 'domain', 'suffix', 'ip' ];
const ACTIONS = [ 'direct', 'proxy', 'reject' ];

// ---------- 规范化 ----------

// rindex 在匹配位置为 0 时给 -1，自己找最后一个
function last_index(s, ch) {
	for (let i = length(s) - 1; i >= 0; i--) {
		if (substr(s, i, 1) == ch) {
			return i;
		}
	}
	return -1;
}

function count_char(s, ch) {
	let n = 0;
	for (let i = 0; i < length(s); i++) {
		if (substr(s, i, 1) == ch) {
			n++;
		}
	}
	return n;
}

// IP 字面量 → 规范写法（v4 点分十进制不带前导 0；v6 小写压缩）。want = 4 / 16 只认那一族；不是 IP 返回 null
function canonical_ip(s, want) {
	const arr = iptoarr(s);
	if (arr == null || (want != null && length(arr) != want)) {
		return null;
	}
	return arrtoip(arr);
}

// 把用户输入规范化：去协议头、用户名、路径 / 查询、端口，小写，去掉结尾的点。返回 { value, is_ip }，不合法返回 null。
// IP 字面量（含 [v6]:端口 与裸 v6）出 IP；其余按域名校验（标签只含 a-z 0-9 - _）。
// 通配符（*. / +. / 前导点）、网段（10.0.0.0/8）、带 zone 的 v6（fe80::1%eth0）一律不合法（同客户端 CustomRule.parse）
export function parse_target(raw) {
	if (type(raw) != 'string') {
		return null;
	}
	let s = lc(trim(raw));
	let had_scheme = false;
	const scheme = index(s, '://');
	if (scheme >= 0) {
		s = substr(s, scheme + 3);
		had_scheme = true;
	}
	let cut = -1;
	for (let i = 0; i < length(s); i++) {
		const c = substr(s, i, 1);
		if (c == '/' || c == '?' || c == '#') {
			cut = i;
			break;
		}
	}
	if (cut >= 0) {
		// 没有协议头、斜杠后全是数字的是网段写法：别把 /8 当路径切掉、悄悄变成单个地址
		const tail = substr(s, cut + 1);
		if (!had_scheme && substr(s, cut, 1) == '/' && match(tail, /^[0-9]+$/)) {
			return null;
		}
		s = substr(s, 0, cut);
	}
	const at = last_index(s, '@');
	if (at >= 0) {
		s = substr(s, at + 1);
	}
	if (index(s, '%') >= 0) {
		return null;
	}
	// 端口：[v6]:443、host:443；两个以上冒号、又没有方括号的是裸 v6
	if (substr(s, 0, 1) == '[') {
		const close = index(s, ']');
		if (close < 0 || !match(substr(s, close + 1), /^(:[0-9]*)?$/)) {
			return null;
		}
		const v6 = canonical_ip(substr(s, 1, close - 1), 16);
		return v6 != null ? { value: v6, is_ip: true } : null;
	} else if (count_char(s, ':') == 1) {
		const colon = index(s, ':');
		if (!match(substr(s, colon + 1), /^[0-9]*$/)) {
			return null;
		}
		s = substr(s, 0, colon);
	}
	const ip = canonical_ip(s);
	if (ip != null) {
		return { value: ip, is_ip: true };
	}
	while (substr(s, -1) == '.') {
		s = substr(s, 0, length(s) - 1);
	}
	if (s == '' || length(s) > 253 || !match(s, /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/)) {
		return null;
	}
	for (let label in split(s, '.')) {
		if (length(label) > 63) {
			return null;
		}
	}
	return { value: s, is_ip: false };
};

// 代理组名：去首尾空白；带控制字符（换行会写坏 UCI）或太长的不要
function clean_group(group) {
	if (type(group) != 'string') {
		return '';
	}
	const g = trim(group);
	if (length(g) > 255 || match(g, /[[:cntrl:]]/)) {
		return '';
	}
	return g;
}

// 新增 / 编辑：输入规范化后建规则。输入是 IP 时自动按 IP 匹配、忽略所选的域名匹配方式；输入是域名而选了 ip、
// 输入不合法、动作不认识都返回 null。group 只对 proxy 保留（别的动作清掉），空 = 跟随主代理组
export function make_rule(input, match_kind, action, group) {
	const target = parse_target(input);
	if (target == null || index(ACTIONS, action) < 0) {
		return null;
	}
	let kind;
	if (target.is_ip) {
		kind = 'ip';
	} else if (match_kind == 'domain' || match_kind == 'suffix') {
		kind = match_kind;
	} else {
		return null;
	}
	const rule = { match: kind, value: target.value, action: action };
	const g = action == 'proxy' ? clean_group(group) : '';
	if (g != '') {
		rule.group = g;
	}
	return rule;
};

// 存着的一条（UCI 里读出来的、可能被手改过）：值必须已经是规范写法、匹配方式与值对得上，否则返回 null（静默跳过）
export function stored_rule(obj) {
	if (type(obj) != 'object' || index(MATCHES, obj.match) < 0) {
		return null;
	}
	const rule = make_rule(obj.value, obj.match == 'ip' ? 'suffix' : obj.match, obj.action, obj.group);
	if (rule == null || rule.value != obj.value || rule.match != obj.match) {
		return null;
	}
	return rule;
};

// 身份：同一个（匹配方式, 值）只有一条
export function rule_id(rule) {
	return `${rule.match}:${rule.value}`;
};

// 同步状态的指纹：去向变了（动作或组）就不再算「已同步」
export function signature(rule) {
	return `${rule.action}|${rule.group ?? ''}`;
};

// DOMAIN-SUFFIX,example.com 这种写法（界面列表用）；IP 写成单个地址的网段（v4 /32、v6 /128）
export function rule_text(rule) {
	if (rule.match == 'domain') {
		return `DOMAIN,${rule.value}`;
	}
	if (rule.match == 'suffix') {
		return `DOMAIN-SUFFIX,${rule.value}`;
	}
	return index(rule.value, ':') >= 0 ? `IP-CIDR6,${rule.value}/128` : `IP-CIDR,${rule.value}/32`;
};

// 上主控的线上写法：{ match, value, action, group? }（UCI 里存的 match 就是线上那三个）
export function wire_rule(rule) {
	const out = { match: rule.match, value: rule.value, action: rule.action };
	if (rule.group != null && rule.group != '') {
		out.group = rule.group;
	}
	return out;
};

// 把一条规则加进列表：同一个（匹配方式, 值）已有就原地改去向，否则放到最前。超过上限返回 null。
// replacing：编辑前那条的 id（改了域名或匹配方式时，新规则留在旧规则的位置）。
// to_front：已有的那条也挪到最前（连接页里点的：原地改的话可能被排在前面、更宽的规则挡住，点了没效果）
export function upsert(rules, rule, replacing, to_front) {
	const out = [ ...rules ];
	const id = rule_id(rule);
	const find = (want) => {
		for (let i = 0; i < length(out); i++) {
			if (rule_id(out[i]) == want) {
				return i;
			}
		}
		return -1;
	};
	let at = find(id);
	if (to_front && replacing == null && at >= 0) {
		splice(out, at, 1);
		unshift(out, rule);
		return out;
	}
	if (at >= 0) {
		out[at] = rule;
		if (replacing != null && replacing != id) {
			const old = find(replacing);
			if (old >= 0) {
				splice(out, old, 1);
			}
		}
		return out;
	}
	if (replacing != null) {
		at = find(replacing);
		if (at >= 0) {
			out[at] = rule;
			return out;
		}
	}
	if (length(out) >= MAX_RULES) {
		return null;
	}
	unshift(out, rule);
	return out;
};

// ---------- 代理组 ----------

// 配置里的代理组与兜底规则。profile = { 'proxy-groups': [ { name, type, hidden } ], rules: [ 规则行 ] }（load_brief 的结果，
// 或整份配置）；extra_rules = 排在它的 rules 之前的规则行（混入规则）。返回：
//   groups      全部代理组 [ { name, type, hidden } ]（订阅里的顺序）
//   names       { 组名: true }（含隐藏的：隐藏的组照样能当目标，只是不进菜单）
//   selectable  菜单里可选的组名：不列隐藏的与 GLOBAL
//   main        「代理 · 跟随主代理组」实际走的组：兜底规则 MATCH 指向的代理组；MATCH 指向 DIRECT / REJECT 等内置出站、
//               不存在的组、单个节点，或没有 MATCH 时，用第一个 select 组；再没有用名叫 GLOBAL 的组，否则第一个组；
//               一个代理组都没有是 null（同客户端 CustomRule.mainProxyGroup）
export function group_context(profile, extra_rules) {
	const groups = [];
	const names = {};
	const list = type(profile?.['proxy-groups']) == 'array' ? profile['proxy-groups'] : [];
	for (let g in list) {
		if (type(g) != 'object' || type(g.name) != 'string' || g.name == '' || names[g.name]) {
			continue;
		}
		names[g.name] = true;
		push(groups, { name: g.name, type: lc(`${g.type ?? ''}`), hidden: g.hidden === true });
	}
	let main = null;
	const rules = [ ...(type(extra_rules) == 'array' ? extra_rules : []), ...(type(profile?.rules) == 'array' ? profile.rules : []) ];
	for (let line in rules) {
		if (type(line) != 'string') {
			continue;
		}
		const parts = split(line, ',');
		if (trim(parts[0]) != 'MATCH') {
			continue;
		}
		const target = trim(parts[1] ?? '');
		if (names[target]) {
			main = target;
		}
		break;
	}
	if (main == null) {
		for (let g in groups) {
			if (g.type == 'select') {
				main = g.name;
				break;
			}
		}
	}
	if (main == null && names['GLOBAL']) {
		main = 'GLOBAL';
	}
	if (main == null && length(groups) > 0) {
		main = groups[0].name;
	}
	return {
		groups: groups,
		names: names,
		selectable: map(filter(groups, (g) => !g.hidden && g.name != 'GLOBAL'), (g) => g.name),
		main: main
	};
};

// 这条规则落到哪里：{ target }（DIRECT / REJECT / 组名）生效；{ inactive: 'missing_group', group } 指定的组不在当前配置里；
// { inactive: 'no_group' } 跟随主代理组，但配置里一个代理组都没有。不生效的不退回主代理组，交给后面的订阅规则
export function resolve(rule, ctx) {
	if (rule.action == 'direct') {
		return { target: 'DIRECT' };
	}
	if (rule.action == 'reject') {
		return { target: 'REJECT' };
	}
	if (rule.group != null && rule.group != '') {
		return ctx?.names?.[rule.group] ? { target: rule.group } : { inactive: 'missing_group', group: rule.group };
	}
	return ctx?.main != null ? { target: ctx.main } : { inactive: 'no_group' };
};

// 落到内核配置里的那一行；不生效的、值不合法的、目标名带逗号的（规则行按逗号分段，写进去整份配置加载失败）返回 null。
// 域名 = DOMAIN / DOMAIN-SUFFIX，IP = IP-CIDR,x/32,…,no-resolve / IP-CIDR6,x/128,…,no-resolve
export function rule_line(rule, ctx) {
	const stored = stored_rule(rule);
	if (stored == null) {
		return null;
	}
	const target = resolve(stored, ctx).target;
	if (target == null || index(target, ',') >= 0) {
		return null;
	}
	const line = `${rule_text(stored)},${target}`;
	return stored.match == 'ip' ? line + ',no-resolve' : line;
};

export function rule_lines(rules, ctx) {
	const out = [];
	for (let rule in rules) {
		const line = rule_line(rule, ctx);
		if (line != null) {
			push(out, line);
		}
	}
	return out;
};

// 生成运行配置时的代理组环境（mixin.uc 用）。合并顺序是「订阅 * 混入文件 * 混入选项」（yq 的 *：对象逐键合并、列表整个替换），
// 再把 meowx-proxy-groups 接到 proxy-groups 前面：混入文件写了 proxy-groups / rules 就整个取代订阅的。
// profile / mixin_file = load_brief 的结果（没启用混入文件时 mixin_file 为 null），mixin_rules = 混入选项里的规则行
export function mixin_context(profile, mixin_file, mixin_rules) {
	const pick = (key, has) => (mixin_file?.[has] ? mixin_file[key] : profile?.[key]) ?? [];
	const extra = length(mixin_file?.['meowx-proxy-groups'] ?? []) > 0 ? mixin_file['meowx-proxy-groups'] : (profile?.['meowx-proxy-groups'] ?? []);
	return group_context({
		'proxy-groups': [ ...extra, ...pick('proxy-groups', 'has-proxy-groups') ],
		rules: pick('rules', 'has-rules')
	}, mixin_rules);
};

// 运行配置的规则前缀：po0 直连 → 本地规则 → 混入规则（阻止 QUIC 由 mixin.uc 另外放到最前）
export function compose(po0_rules, local_lines, mixin_rules) {
	return [ ...(po0_rules ?? []), ...(local_lines ?? []), ...(mixin_rules ?? []) ];
};

// 读配置文件里的代理组（名字 / 类型 / hidden）与兜底规则（MATCH 行），外加混入文件可能带的 meowx-proxy-groups：
// 只让 yq 吐这几样，不把整份订阅搬进 ucode。文件不在、不是 YAML 返回 null
export function load_brief(path) {
	if (type(path) != 'string' || path == '') {
		return null;
	}
	const quoted = "'" + replace(path, "'", "'\\''") + "'";
	const groups = (key) => `[(.["${key}"] // [])[] | select(tag == "!!map") | {"name": .name, "type": .type, "hidden": .hidden}]`;
	const expr = 'explode(.) | {' +
		`"proxy-groups": ${groups('proxy-groups')}, ` +
		`"meowx-proxy-groups": ${groups('meowx-proxy-groups')}, ` +
		'"rules": [(.rules // [])[] | select(tag == "!!str") | select(test("^ *MATCH *,"))], ' +
		'"has-proxy-groups": has("proxy-groups"), "has-rules": has("rules")}';
	const process = popen(`yq -M -o json '${expr}' ${quoted} 2>/dev/null`);
	if (!process) {
		return null;
	}
	const output = process.read('all');
	process.close();
	let brief = null;
	try {
		brief = json(trim(output) || 'null');
	} catch (e) {
		brief = null;
	}
	return type(brief) == 'object' ? brief : null;
};

// ---------- 同步状态（存路由器上） ----------
// { scope: '主控主机|订阅键', entries: { 规则 id: 上次同步成功时的去向指纹 } }。
// 「已同步」= 还是那份订阅、且这条规则现在的（去向, 组）与记下的一样；换了订阅 / 改了去向就变回「未同步」（同客户端 LocalRulesSyncState）

export function sync_scope(panel_host, sub_key) {
	return lc(panel_host) + '|' + sub_key;
};

function sync_state(state) {
	return {
		scope: type(state?.scope) == 'string' ? state.scope : '',
		entries: type(state?.entries) == 'object' ? state.entries : {}
	};
}

export function is_synced(state, rule, scope) {
	const st = sync_state(state);
	if (scope == null || scope != st.scope) {
		return false;
	}
	return st.entries[rule_id(rule)] == signature(rule);
};

// 同步成功：synced（[{ match, value }]，主控应答里这次生效的条目）按 rules 现在的去向记下；换了订阅时先清空旧的。
// 本机已经没有的规则不留记录
export function mark_synced(state, synced, rules, scope) {
	const st = sync_state(state);
	const entries = scope == st.scope ? st.entries : {};
	const by_id = {};
	for (let rule in rules) {
		by_id[rule_id(rule)] = rule;
	}
	for (let item in (type(synced) == 'array' ? synced : [])) {
		if (type(item) != 'object') {
			continue;
		}
		const id = `${item.match}:${item.value}`;
		if (by_id[id]) {
			entries[id] = signature(by_id[id]);
		}
	}
	const kept = {};
	for (let id in keys(entries)) {
		if (by_id[id]) {
			kept[id] = entries[id];
		}
	}
	return { scope: scope, entries: kept };
};

export function forget_synced(state, id) {
	const st = sync_state(state);
	const entries = {};
	for (let key in keys(st.entries)) {
		if (key != id) {
			entries[key] = st.entries[key];
		}
	}
	return { scope: st.scope, entries: entries };
};

// ---------- 能不能同步到主控（外壳这边便宜就能判断的；同客户端 LocalRulesSyncStore.availability 的顺序与原因） ----------
// panel = /etc/meowx/panel.json 的内容（base / token / sub_base），没登录是 null；
// sub = 在用的订阅 { key: 订阅键（应答头 mmwx-sub-key，没有是空串）, urls: [ 订阅地址, 实时通道地址 ] }，在用的不是订阅是 null；
// host_of(url) 取主机名（小写）。返回 { ok: true, scope } 或 { ok: false, reason }：
//   not_logged_in    没登录主控
//   no_subscription  当前没有在用的订阅（本地文件 / 没选配置）
//   other_panel      在用的不是登录的这台主控的订阅（别家机场、别的主控：地址的主机名既不是主控地址也不是它的订阅域名）
//   no_sub_key       是这台主控的订阅，但没带订阅标识（旧主控，或订阅是旧版本下载的、还没刷新过）
// 判断不了的（登录过期、主控太旧没有这组接口、内核太旧）不在这里：点开同步后由内核说
export function sync_availability(panel, sub, host_of) {
	const panel_host = type(panel) == 'object' && type(panel.token) == 'string' && panel.token != '' ? host_of(panel.base) : null;
	if (!panel_host) {
		return { ok: false, reason: 'not_logged_in' };
	}
	if (type(sub) != 'object') {
		return { ok: false, reason: 'no_subscription' };
	}
	const mine = [ panel_host, host_of(panel.sub_base) ];
	let belongs = false;
	for (let u in (type(sub.urls) == 'array' ? sub.urls : [])) {
		const h = host_of(u);
		if (h && index(mine, h) >= 0) {
			belongs = true;
			break;
		}
	}
	if (!belongs) {
		return { ok: false, reason: 'other_panel' };
	}
	if (type(sub.key) != 'string' || sub.key == '') {
		return { ok: false, reason: 'no_sub_key' };
	}
	return { ok: true, scope: sync_scope(panel_host, sub.key) };
};

// ---------- 热重载（改了本地规则后让正在跑的内核重新读配置：PUT /configs，不带 force） ----------
// 内核的应答 → 结果。code = curl 报的 HTTP 状态码（连不上是 000 / 空），body = 应答正文。
//   204 / 200   收下了（内核先整份解析，通过才换上）
//   000 / 空    连不上外部控制接口（没开、内核没在跑）：unreachable
//   其余        内核没收，error 是它的原文（{"message": "..."}，如 400 = 配置解析不过；不是 JSON 就用正文）
export function reload_result(code, body) {
	const status = int(code ?? 0);
	if (status == 204 || status == 200) {
		return { ok: true };
	}
	if (!status) {
		return { ok: false, unreachable: true, error: 'the external controller of the core is not reachable' };
	}
	let message = null;
	try {
		message = json(trim(body ?? '') || 'null')?.message;
	} catch (e) {
		message = null;
	}
	if (type(message) != 'string' || message == '') {
		message = trim(body ?? '') || `HTTP ${status}`;
	}
	return { ok: false, unreachable: false, error: message };
};
