#!/usr/bin/ucode

// 「内核起来后自动测一次延迟」纯函数的单元测试（不装进包里）。在路由器上部署 /etc/meowx/ucode/latency.uc 之后跑：
//   ucode -S latency_test.uc
// 全部通过退出码 0，否则逐条打印失败的用例并退出 1

'use strict';

import { DEFAULT_URL, latency_targets, encode } from '/etc/meowx/ucode/latency.uc';

let passed = 0, failed = 0;

function eq(name, got, want) {
	if (sprintf('%J', got) == sprintf('%J', want)) {
		passed++;
	} else {
		failed++;
		printf('FAIL %s\n  got:  %J\n  want: %J\n', name, got, want);
	}
}

const proxies = {
	GLOBAL: { type: 'Selector', all: [ 'hk', 'only-global' ], now: 'hk' },
	main: { type: 'Selector', all: [ 'auto', 'hk', 'DIRECT', 'REJECT', 'missing' ], now: 'auto', testUrl: 'https://a.example/204' },
	auto: { type: 'URLTest', all: [ 'hk', 'jp' ], now: 'jp', testUrl: 'https://b.example/204' },
	hidden: { type: 'Selector', all: [ 'only-hidden' ], now: 'only-hidden', hidden: true },
	nourl: { type: 'Selector', all: [ 'hk' ], now: 'hk' },
	hk: { type: 'Vless' }, jp: { type: 'Trojan' }, 'only-global': { type: 'Vless' }, 'only-hidden': { type: 'Vless' },
	DIRECT: { type: 'Direct' }, REJECT: { type: 'Reject' }
};
eq('各组用自己的地址、嵌套组取选到的节点、隐藏组与 GLOBAL 不测', latency_targets(proxies), [
	{ name: 'hk', url: 'https://b.example/204' }, { name: 'jp', url: 'https://b.example/204' },
	{ name: 'jp', url: 'https://a.example/204' }, { name: 'hk', url: 'https://a.example/204' }, { name: 'DIRECT', url: 'https://a.example/204' },
	{ name: 'hk', url: DEFAULT_URL }
]);
eq('同一节点同一地址只测一次', latency_targets({ a: { all: [ 'n' ] }, b: { all: [ 'n' ] }, n: { type: 'Ss' } }), [ { name: 'n', url: DEFAULT_URL } ]);
eq('读不到节点表', latency_targets(null), []);
eq('组互相引用不绕圈', latency_targets({ a: { all: [ 'b' ], now: 'b' }, b: { all: [ 'a' ], now: 'a' } }), []);

eq('编码：中文 / 空格 / 斜杠 / 引号', encode("港 1/2'&?"), '%E6%B8%AF%201%2F2%27%26%3F');
eq('编码：地址', encode('https://a.b/c-d_e~'), 'https%3A%2F%2Fa.b%2Fc-d_e~');

printf('%d passed, %d failed\n', passed, failed);
exit(failed > 0 ? 1 : 0);
