#!/usr/bin/ucode

// 「本地规则」纯函数的单元测试（不装进包里）。在路由器上部署 /etc/meowx/ucode/local_rules.uc 之后跑：
//   ucode -S local_rules_test.uc
// 全部通过退出码 0，否则逐条打印失败的用例并退出 1

'use strict';

import { MAX_RULES, parse_target, make_rule, stored_rule, rule_id, signature, rule_text, wire_rule, upsert, group_context, resolve, rule_line, rule_lines, mixin_context, compose, sync_scope, is_synced, mark_synced, forget_synced, sync_availability, reload_result } from '/etc/meowx/ucode/local_rules.uc';

let passed = 0, failed = 0;

function eq(name, got, want) {
	if (sprintf('%J', got) == sprintf('%J', want)) {
		passed++;
	} else {
		failed++;
		printf('FAIL %s\n  got:  %J\n  want: %J\n', name, got, want);
	}
}

// ---------- 规范化（同客户端 CustomRule.parse） ----------
const dom = (v) => ({ value: v, is_ip: false });
const ip = (v) => ({ value: v, is_ip: true });
eq('域名', parse_target('example.com'), dom('example.com'));
eq('大写 + 首尾空白', parse_target('  Example.COM '), dom('example.com'));
eq('网址：协议头 / 路径 / 查询', parse_target('https://www.example.com/a/b?c=1#d'), dom('www.example.com'));
eq('用户名与端口', parse_target('http://user:pass@example.com:8443/x'), dom('example.com'));
eq('域名:端口', parse_target('example.com:443'), dom('example.com'));
eq('结尾的点', parse_target('example.com.'), dom('example.com'));
eq('下划线标签', parse_target('_dmarc.example.com'), dom('_dmarc.example.com'));
eq('单个标签', parse_target('localhost'), dom('localhost'));
eq('v4', parse_target('1.2.3.4'), ip('1.2.3.4'));
eq('v4:端口', parse_target('1.2.3.4:443'), ip('1.2.3.4'));
eq('网址里的 v4 带路径', parse_target('http://10.0.0.1/24'), ip('10.0.0.1'));
eq('裸 v6', parse_target('2001:DB8:0:0::1'), ip('2001:db8::1'));
eq('[v6]:端口', parse_target('[2001:db8::1]:443'), ip('2001:db8::1'));
eq('[v6]', parse_target('[::1]'), ip('::1'));
eq('网段不合法', parse_target('10.0.0.0/8'), null);
eq('v6 网段不合法', parse_target('2001:db8::/32'), null);
eq('通配符 *.', parse_target('*.example.com'), null);
eq('通配符 +.', parse_target('+.example.com'), null);
eq('前导点', parse_target('.example.com'), null);
eq('带 zone 的 v6', parse_target('fe80::1%eth0'), null);
eq('方括号里不是 v6', parse_target('[1.2.3.4]:80'), null);
eq('端口不是数字', parse_target('example.com:abc'), null);
eq('空', parse_target('   '), null);
eq('空标签', parse_target('a..b'), null);
eq('带空格', parse_target('a b.com'), null);
eq('带逗号', parse_target('a.com,DIRECT'), null);
eq('中文域名不收', parse_target('例子.com'), null);
eq('不是字符串', parse_target(443), null);
eq('标签太长', parse_target(sprintf('%s.com', join('', map([ 1, 2, 3, 4, 5, 6, 7, 8 ], () => 'abcdefgh')))), null);

// ---------- 建规则 ----------
eq('含子域名 + 直连', make_rule('https://Example.com/x', 'suffix', 'direct'), { match: 'suffix', value: 'example.com', action: 'direct' });
eq('仅此域名 + 代理（跟随）', make_rule('a.example.com', 'domain', 'proxy', ''), { match: 'domain', value: 'a.example.com', action: 'proxy' });
eq('代理 + 指定组', make_rule('openai.com', 'suffix', 'proxy', ' 🤖 AI '), { match: 'suffix', value: 'openai.com', action: 'proxy', group: '🤖 AI' });
eq('group 只对代理保留', make_rule('openai.com', 'suffix', 'direct', '🤖 AI'), { match: 'suffix', value: 'openai.com', action: 'direct' });
eq('输入是 IP 自动按 IP', make_rule('203.0.113.8:443', 'suffix', 'reject'), { match: 'ip', value: '203.0.113.8', action: 'reject' });
eq('域名选了 ip 不行', make_rule('example.com', 'ip', 'direct'), null);
eq('动作不认识', make_rule('example.com', 'suffix', 'pass'), null);
eq('匹配方式不认识', make_rule('example.com', 'keyword', 'direct'), null);
eq('组名带换行不要', make_rule('example.com', 'suffix', 'proxy', "a\nb"), { match: 'suffix', value: 'example.com', action: 'proxy' });

eq('存着的：合法', stored_rule({ '.type': 'local_rule', match: 'ip', value: '2001:db8::1', action: 'proxy', group: 'G' }), { match: 'ip', value: '2001:db8::1', action: 'proxy', group: 'G' });
eq('存着的：值不是规范写法', stored_rule({ match: 'suffix', value: 'Example.com', action: 'direct' }), null);
eq('存着的：值里夹了规则目标', stored_rule({ match: 'suffix', value: 'a.com,DIRECT', action: 'direct' }), null);
eq('存着的：ip 配域名', stored_rule({ match: 'ip', value: 'example.com', action: 'direct' }), null);
eq('存着的：域名配 IP', stored_rule({ match: 'domain', value: '1.2.3.4', action: 'direct' }), null);
eq('存着的：缺动作', stored_rule({ match: 'domain', value: 'example.com' }), null);

const r_sfx = { match: 'suffix', value: 'openai.com', action: 'proxy', group: '🤖 AI' };
eq('id', rule_id(r_sfx), 'suffix:openai.com');
eq('指纹', [ signature(r_sfx), signature({ match: 'domain', value: 'a.b', action: 'direct' }) ], [ 'proxy|🤖 AI', 'direct|' ]);
eq('规则文本', [ rule_text(r_sfx), rule_text({ match: 'domain', value: 'a.b' }), rule_text({ match: 'ip', value: '1.2.3.4' }), rule_text({ match: 'ip', value: '2001:db8::1' }) ],
	[ 'DOMAIN-SUFFIX,openai.com', 'DOMAIN,a.b', 'IP-CIDR,1.2.3.4/32', 'IP-CIDR6,2001:db8::1/128' ]);
eq('线上写法', [ wire_rule(r_sfx), wire_rule({ match: 'ip', value: '1.2.3.4', action: 'direct', group: '' }) ],
	[ { match: 'suffix', value: 'openai.com', action: 'proxy', group: '🤖 AI' }, { match: 'ip', value: '1.2.3.4', action: 'direct' } ]);

// ---------- 增改（同客户端 CustomRule.upserting） ----------
const a = { match: 'suffix', value: 'a.com', action: 'direct' };
const b = { match: 'domain', value: 'b.com', action: 'proxy' };
const c = { match: 'ip', value: '1.2.3.4', action: 'reject' };
const ids = (list) => map(list, (r) => `${rule_id(r)}=${signature(r)}`);
eq('新加的放最前', ids(upsert([ a, b ], c)), [ 'ip:1.2.3.4=reject|', 'suffix:a.com=direct|', 'domain:b.com=proxy|' ]);
eq('同一个原地改去向', ids(upsert([ a, b, c ], { match: 'domain', value: 'b.com', action: 'reject' })), [ 'suffix:a.com=direct|', 'domain:b.com=reject|', 'ip:1.2.3.4=reject|' ]);
eq('同一个 + 挪到最前（连接页）', ids(upsert([ a, b, c ], { match: 'domain', value: 'b.com', action: 'proxy', group: 'G' }, null, true)), [ 'domain:b.com=proxy|G', 'suffix:a.com=direct|', 'ip:1.2.3.4=reject|' ]);
eq('编辑改了域名：留在原位', ids(upsert([ a, b, c ], { match: 'domain', value: 'bb.com', action: 'proxy' }, 'domain:b.com')), [ 'suffix:a.com=direct|', 'domain:bb.com=proxy|', 'ip:1.2.3.4=reject|' ]);
eq('编辑改成已有的那条：合并', ids(upsert([ a, b, c ], { match: 'suffix', value: 'a.com', action: 'reject' }, 'domain:b.com')), [ 'suffix:a.com=reject|', 'ip:1.2.3.4=reject|' ]);
eq('不改原列表', ids([ a, b ]), [ 'suffix:a.com=direct|', 'domain:b.com=proxy|' ]);
const full = [];
for (let i = 0; i < MAX_RULES; i++) {
	push(full, { match: 'domain', value: `h${i}.example`, action: 'direct' });
}
eq('上限', [ length(full), upsert(full, c) ], [ 1000, null ]);
eq('满了仍能改已有的', length(upsert(full, { match: 'domain', value: 'h5.example', action: 'reject' })), 1000);

// ---------- 代理组与主代理组（同客户端 CustomRule.mainProxyGroup / selectableGroups） ----------
const profile = {
	'proxy-groups': [
		{ name: '♻️ 自动', type: 'url-test' },
		{ name: '🚀 节点选择', type: 'select' },
		{ name: '🤖 AI', type: 'select' },
		{ name: '隐藏组', type: 'select', hidden: true },
		{ name: 'GLOBAL', type: 'select' }
	],
	rules: [ 'DOMAIN-SUFFIX,cn,DIRECT', 'MATCH,🤖 AI' ]
};
const ctx = group_context(profile, []);
eq('MATCH 指向的代理组', ctx.main, '🤖 AI');
eq('可选的组：去掉隐藏的与 GLOBAL，订阅里的顺序', ctx.selectable, [ '♻️ 自动', '🚀 节点选择', '🤖 AI' ]);
eq('隐藏的组照样能当目标', [ ctx.names['隐藏组'], ctx.names['GLOBAL'], ctx.names['不存在'] ?? false ], [ true, true, false ]);
eq('MATCH 指向 DIRECT → 第一个 select 组', group_context({ 'proxy-groups': profile['proxy-groups'], rules: [ 'MATCH,DIRECT' ] }).main, '🚀 节点选择');
eq('MATCH 指向不存在的组 → 第一个 select 组', group_context({ 'proxy-groups': profile['proxy-groups'], rules: [ 'MATCH,没有' ] }).main, '🚀 节点选择');
eq('没有 MATCH → 第一个 select 组', group_context({ 'proxy-groups': profile['proxy-groups'], rules: [] }).main, '🚀 节点选择');
eq('只看第一条 MATCH', group_context({ 'proxy-groups': profile['proxy-groups'], rules: [ 'MATCH,DIRECT', 'MATCH,🤖 AI' ] }).main, '🚀 节点选择');
eq('没有 select 组 → GLOBAL', group_context({ 'proxy-groups': [ { name: 'A', type: 'url-test' }, { name: 'GLOBAL', type: 'url-test' } ] }).main, 'GLOBAL');
eq('都没有 → 第一个组', group_context({ 'proxy-groups': [ { name: 'A', type: 'url-test' }, { name: 'B', type: 'fallback' } ] }).main, 'A');
eq('一个组都没有', [ group_context({}).main, group_context(null).main, group_context({ 'proxy-groups': 'x', rules: 3 }).selectable ], [ null, null, [] ]);
eq('混入规则里的 MATCH 排在订阅的前面', group_context(profile, [ 'DOMAIN,x.com,DIRECT', ' MATCH , 🚀 节点选择 ' ]).main, '🚀 节点选择');
eq('MATCH 前缀的别的规则类型不算', group_context({ 'proxy-groups': profile['proxy-groups'], rules: [ 'MATCHX,🤖 AI' ] }).main, '🚀 节点选择');

// ---------- 去向与规则行 ----------
eq('直连', resolve({ action: 'direct' }, ctx), { target: 'DIRECT' });
eq('拒绝', resolve({ action: 'reject' }, ctx), { target: 'REJECT' });
eq('代理：跟随主代理组', resolve({ action: 'proxy' }, ctx), { target: '🤖 AI' });
eq('代理：指定的组在', resolve({ action: 'proxy', group: '🚀 节点选择' }, ctx), { target: '🚀 节点选择' });
eq('代理：指定隐藏的组也算在', resolve({ action: 'proxy', group: '隐藏组' }, ctx), { target: '隐藏组' });
eq('代理：指定的组不在 → 不生效，不退回主代理组', resolve({ action: 'proxy', group: '🇯🇵 日本' }, ctx), { inactive: 'missing_group', group: '🇯🇵 日本' });
eq('代理：跟随，但没有代理组', resolve({ action: 'proxy' }, group_context({})), { inactive: 'no_group' });
eq('没有环境时直连照样生效', resolve({ action: 'direct' }, null), { target: 'DIRECT' });

const rules = [
	{ match: 'suffix', value: 'openai.com', action: 'proxy', group: '🚀 节点选择' },
	{ match: 'suffix', value: 'abema.tv', action: 'proxy', group: '🇯🇵 日本' },
	{ match: 'suffix', value: 'googlevideo.com', action: 'proxy' },
	{ match: 'domain', value: 'api.example.cn', action: 'direct' },
	{ match: 'suffix', value: 'ads.example.net', action: 'reject' },
	{ match: 'ip', value: '203.0.113.7', action: 'direct' },
	{ match: 'ip', value: '2001:db8::7', action: 'proxy' },
	{ match: 'suffix', value: 'bad.com,DIRECT', action: 'reject' }
];
const lines = [
	'DOMAIN-SUFFIX,openai.com,🚀 节点选择',
	'DOMAIN-SUFFIX,googlevideo.com,🤖 AI',
	'DOMAIN,api.example.cn,DIRECT',
	'DOMAIN-SUFFIX,ads.example.net,REJECT',
	'IP-CIDR,203.0.113.7/32,DIRECT,no-resolve',
	'IP-CIDR6,2001:db8::7/128,🤖 AI,no-resolve'
];
eq('规则行：指定组存在 / 不存在（不生成）/ 跟随主代理组 / IP / 不合法的跳过', rule_lines(rules, ctx), lines);
eq('没有代理组：只剩直连与拒绝', rule_lines(rules, group_context({})), [ 'DOMAIN,api.example.cn,DIRECT', 'DOMAIN-SUFFIX,ads.example.net,REJECT', 'IP-CIDR,203.0.113.7/32,DIRECT,no-resolve' ]);
eq('组名带逗号的不生成', rule_line({ match: 'domain', value: 'a.com', action: 'proxy', group: 'a,b' }, group_context({ 'proxy-groups': [ { name: 'a,b', type: 'select' } ] })), null);

// ---------- 生成运行配置时的环境与顺序 ----------
const sub = { 'proxy-groups': [ { name: 'S1', type: 'select' }, { name: 'S2', type: 'select' } ], rules: [ 'MATCH,S2' ], 'has-proxy-groups': true, 'has-rules': true, 'meowx-proxy-groups': [] };
eq('没有混入文件：用订阅的', [ mixin_context(sub, null, null).main, mixin_context(sub, null, null).selectable ], [ 'S2', [ 'S1', 'S2' ] ]);
eq('混入文件加的组（meowx-proxy-groups）排在前面、算存在', mixin_context(sub, { 'meowx-proxy-groups': [ { name: 'M1', type: 'select' } ], 'proxy-groups': [], rules: [] }, null).selectable, [ 'M1', 'S1', 'S2' ]);
eq('混入文件写了 proxy-groups / rules：整个取代订阅的', (() => {
	const m = mixin_context(sub, { 'proxy-groups': [ { name: 'X', type: 'url-test' } ], 'has-proxy-groups': true, rules: [ 'MATCH,X' ], 'has-rules': true }, null);
	return [ m.main, m.selectable, m.names['S1'] ?? false ];
})(), [ 'X', [ 'X' ], false ]);
eq('混入选项里的 MATCH 优先', mixin_context(sub, null, [ 'MATCH,S1' ]).main, 'S1');
eq('订阅读不出来：没有代理组', mixin_context(null, null, null).main, null);
eq('顺序：po0 直连 → 本地规则 → 混入规则', compose([ 'IP-CIDR,9.9.9.9/32,DIRECT,no-resolve' ], [ 'DOMAIN,a.com,DIRECT' ], [ 'DOMAIN,m.com,REJECT' ]),
	[ 'IP-CIDR,9.9.9.9/32,DIRECT,no-resolve', 'DOMAIN,a.com,DIRECT', 'DOMAIN,m.com,REJECT' ]);
eq('顺序：缺哪段都行', compose(null, [ 'DOMAIN,a.com,DIRECT' ], null), [ 'DOMAIN,a.com,DIRECT' ]);

// ---------- 同步状态（同客户端 LocalRulesSyncState） ----------
const scope = sync_scope('Panel.Example', 'pkg:27');
eq('scope：主机小写|订阅键', scope, 'panel.example|pkg:27');
const mine = [ rules[0], rules[2], rules[3] ];
let st = mark_synced(null, [ { match: 'suffix', value: 'openai.com' }, { match: 'domain', value: 'api.example.cn' }, { match: 'domain', value: '本机没有.example' } ], mine, scope);
eq('同步成功：按现在的去向记，本机没有的不留', st, { scope: scope, entries: { 'suffix:openai.com': 'proxy|🚀 节点选择', 'domain:api.example.cn': 'direct|' } });
eq('已同步 / 没在 synced 里的未同步', [ is_synced(st, mine[0], scope), is_synced(st, mine[1], scope), is_synced(st, mine[2], scope) ], [ true, false, true ]);
eq('改了组 → 未同步', is_synced(st, { match: 'suffix', value: 'openai.com', action: 'proxy', group: '🤖 AI' }, scope), false);
eq('改了动作 → 未同步', is_synced(st, { match: 'domain', value: 'api.example.cn', action: 'reject' }, scope), false);
eq('换了订阅 → 未同步', is_synced(st, mine[0], sync_scope('panel.example', 'pkg:28')), false);
eq('没有 scope（没登录 / 不是订阅）→ 未同步', is_synced(st, mine[0], null), false);
st = mark_synced(st, [ { match: 'suffix', value: 'googlevideo.com' } ], mine, scope);
eq('同一份订阅再同步：在原来的上面加', length(keys(st.entries)), 3);
eq('换订阅后同步：先清空旧的', mark_synced(st, [ { match: 'suffix', value: 'googlevideo.com' } ], mine, 'panel.example|pkg:28'), { scope: 'panel.example|pkg:28', entries: { 'suffix:googlevideo.com': 'proxy|' } });
eq('删掉一条：不再记', sort(keys(forget_synced(st, 'suffix:openai.com').entries)), [ 'domain:api.example.cn', 'suffix:googlevideo.com' ]);
eq('状态文件坏了当空的', [ is_synced('x', mine[0], scope), mark_synced({ scope: 3 }, [], mine, scope) ], [ false, { scope: scope, entries: {} } ]);

// ---------- 能不能同步到主控（同客户端 LocalRulesSyncStore.availability） ----------
const host_of = (u) => {
	const m = match(u ?? '', /^[a-z]+:\/\/([^\/:?#]+)/);
	return m ? lc(m[1]) : null;
};
const panel = { base: 'https://Panel.Example', token: 't', sub_base: 'https://sub.example' };
const my_sub = { key: 'pkg:27', urls: [ 'https://sub.example/x/abc', 'https://sub.example' ] };
eq('能同步：订阅挂在主控的订阅域名上', sync_availability(panel, my_sub, host_of), { ok: true, scope: 'panel.example|pkg:27' });
eq('能同步：订阅挂在主控域名上', sync_availability(panel, { key: 'file:a.yaml', urls: [ 'https://panel.example/api/clash/subscribe?token=x' ] }, host_of), { ok: true, scope: 'panel.example|file:a.yaml' });
eq('能同步：只有实时通道地址对得上', sync_availability(panel, { key: 'pkg:1', urls: [ 'https://cdn.other/x/abc', 'wss://panel.example/rt' ] }, host_of), { ok: true, scope: 'panel.example|pkg:1' });
eq('没登录', sync_availability(null, my_sub, host_of), { ok: false, reason: 'not_logged_in' });
eq('登录状态文件缺 token 当没登录', sync_availability({ base: 'https://panel.example' }, my_sub, host_of), { ok: false, reason: 'not_logged_in' });
eq('登录状态文件坏了当没登录', sync_availability('x', my_sub, host_of), { ok: false, reason: 'not_logged_in' });
eq('没登录优先于「不是订阅」', sync_availability(null, null, host_of), { ok: false, reason: 'not_logged_in' });
eq('在用的不是订阅（本地文件 / 没选）', sync_availability(panel, null, host_of), { ok: false, reason: 'no_subscription' });
eq('别家机场的订阅（没有订阅键）', sync_availability(panel, { key: '', urls: [ 'https://airport.example/sub?token=x' ] }, host_of), { ok: false, reason: 'other_panel' });
eq('别的主控的订阅（订阅键会撞号，按地址认）', sync_availability(panel, { key: 'pkg:27', urls: [ 'https://sub.another.example/x/abc' ] }, host_of), { ok: false, reason: 'other_panel' });
eq('这台主控的订阅但没带订阅标识（旧主控 / 还没刷新）', sync_availability(panel, { key: '', urls: [ 'https://sub.example/x/abc' ] }, host_of), { ok: false, reason: 'no_sub_key' });
eq('老的登录状态没有订阅域名：只认主控域名', sync_availability({ base: 'https://panel.example', token: 't' }, my_sub, host_of), { ok: false, reason: 'other_panel' });

// ---------- 热重载：内核对 PUT /configs 的应答 ----------
eq('204 = 换上了', reload_result('204', ''), { ok: true });
eq('200 也算', reload_result(200, '{}'), { ok: true });
eq('400 = 没收，原因是内核的原文', reload_result('400', '{"message":"proxy group[0]: `🚀 X` not found"}'), { ok: false, unreachable: false, error: 'proxy group[0]: `🚀 X` not found' });
eq('不是 JSON 的出错正文原样给', reload_result('400', "path is not a absolute path\n"), { ok: false, unreachable: false, error: 'path is not a absolute path' });
eq('没有正文给状态码', reload_result('401', ''), { ok: false, unreachable: false, error: 'HTTP 401' });
eq('JSON 里没有 message 给正文', reload_result('500', '{"error":"x"}'), { ok: false, unreachable: false, error: '{"error":"x"}' });
eq('连不上（curl 报 000）', reload_result('000', '').unreachable, true);
eq('连不上（什么都没拿到）', [ reload_result('', '').ok, reload_result(null, null).unreachable ], [ false, true ]);

printf('%d passed, %d failed\n', passed, failed);
exit(failed > 0 ? 1 : 0);
