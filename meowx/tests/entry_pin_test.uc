#!/usr/bin/ucode

// 入口固定回退提示的单元测试（不装进包里）。在路由器上部署 /etc/meowx/ucode/entry_pin.uc 之后跑：
//   ucode -S entry_pin_test.uc
// 全部通过退出码 0，否则逐条打印失败的用例并退出 1

'use strict';

import { parse_event, log_line, add_notice, remove_notice, remove_panel, list_notices, MAX_NOTICES } from '/etc/meowx/ucode/entry_pin.uc';

let passed = 0, failed = 0;

function eq(name, got, want) {
	if (sprintf('%J', got) == sprintf('%J', want)) {
		passed++;
	} else {
		failed++;
		printf('FAIL %s\n  got:  %J\n  want: %J\n', name, got, want);
	}
}

function host_of(url) {
	const m = match(lc(`${url ?? ''}`), /^[a-z]+:\/\/(\[[^\]]+\]|[^\/:?#]+)/);
	return m ? m[1] : null;
}

const ev = json('{"kind":"entry_pin_released","panel":"https://panel.example.com","chainId":7,"ip":"198.51.100.7","name":"深圳入口 C","group":"香港入口组","reason":"unhealthy","following":["香港入口 A"],"ips":["203.0.113.11"],"at":1796378108321}');
const e = parse_event(ev);
eq('解析', e, { panel: 'https://panel.example.com', chainId: 7, ip: '198.51.100.7', name: '深圳入口 C', group: '香港入口组', reason: 'unhealthy', following: [ '香港入口 A' ], ips: [ '203.0.113.11' ], at: 1796378108321 });
eq('不是这个事件', parse_event({ kind: 'subscription_changed', chainId: 7, ip: '1.1.1.1' }), null);
eq('缺 chainId', parse_event({ kind: 'entry_pin_released', ip: '1.1.1.1' }), null);
eq('缺 ip', parse_event({ kind: 'entry_pin_released', chainId: 7 }), null);
eq('不是对象', parse_event(null), null);
eq('认不得的原因按异常算、缺的列表为空', parse_event({ kind: 'entry_pin_released', chainId: 3, ip: '1.1.1.1', reason: 'x' }),
	{ panel: '', chainId: 3, ip: '1.1.1.1', name: '', group: '', reason: 'unhealthy', following: [], ips: [], at: 0 });

eq('日志行（规格 §4）', log_line(e), 'chain 7：固定的入口 深圳入口 C（198.51.100.7）不可用（主控判定异常），回到跟随主控（香港入口 A）');
eq('日志行：没有名字、移出入口组、几个在用入口', log_line(parse_event({ kind: 'entry_pin_released', chainId: 9, ip: '9.9.9.9', reason: 'removed', following: [ 'A', '1.2.3.4' ] })),
	'chain 9：固定的入口 9.9.9.9 不可用（已移出入口组），回到跟随主控（A、1.2.3.4）');
eq('日志行：链删了、没有在用入口', log_line(parse_event({ kind: 'entry_pin_released', chainId: 9, ip: '9.9.9.9', reason: 'deleted' })),
	'chain 9：固定的入口 9.9.9.9 不可用（链已删除），回到跟随主控（回到 DNS）');

let st = add_notice({}, e);
eq('记一条', list_notices(st), [ e ]);
const e9 = parse_event({ kind: 'entry_pin_released', panel: 'https://panel.example.com', chainId: 9, ip: '9.9.9.9', reason: 'removed' });
st = add_notice(st, e9);
eq('新的在前', map(list_notices(st), (n) => n.chainId), [ 9, 7 ]);
const e7b = parse_event({ kind: 'entry_pin_released', panel: 'https://panel.example.com', chainId: 7, ip: '1.1.1.1', reason: 'unhealthy' });
st = add_notice(st, e7b);
eq('同一条链只留最近一条', map(list_notices(st), (n) => [ n.chainId, n.ip ]), [ [ 7, '1.1.1.1' ], [ 9, '9.9.9.9' ] ]);
const other = parse_event({ kind: 'entry_pin_released', panel: 'https://other.example.com', chainId: 7, ip: '5.5.5.5' });
st = add_notice(st, other);
eq('别的主控同一个 chainId 分开记', length(list_notices(st)), 3);
eq('收掉一条（按主控 + chainId）', map(list_notices(remove_notice(st, 'https://panel.example.com', 7)), (n) => n.ip), [ '5.5.5.5', '9.9.9.9' ]);
eq('退出主控：按主机名收掉它的全部', map(list_notices(remove_panel(st, host_of, 'HTTPS://Panel.Example.com/')), (n) => n.ip), [ '5.5.5.5' ]);
let many = {};
for (let i = 1; i <= MAX_NOTICES + 5; i++) {
	many = add_notice(many, parse_event({ kind: 'entry_pin_released', chainId: i, ip: '1.1.1.1' }));
}
eq('最多留 MAX_NOTICES 条', length(list_notices(many)), MAX_NOTICES);
eq('状态文件坏了当空的', [ list_notices(null), list_notices({ notices: 3 }), list_notices({ notices: [ 1, { chainId: 'x' } ] }) ], [ [], [], [] ]);

printf('%d passed, %d failed\n', passed, failed);
exit(failed ? 1 : 0);
