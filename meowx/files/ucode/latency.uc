#!/usr/bin/ucode

// 「内核起来后自动测一次延迟」的纯函数（命令行入口是 latency_cli.uc，测试是 tests/latency_test.uc）

'use strict';

// 同节点页（nodes.js）的 DEFAULT_URL
export const DEFAULT_URL = 'https://www.gstatic.com/generate_204';

// 没有延迟可测的内置出站；DIRECT 照测（它是组的成员时节点页也显示它的延迟）
const SKIP = [ 'Reject', 'RejectDrop', 'Pass', 'Dns', 'Compatible' ];

// 内核 /proxies 的节点表 → 要测的 [{ name, url }]：节点页看得到的组（不含 GLOBAL 与隐藏组）里的全部节点，用那个组的测速地址，
// 同一节点同一地址只测一次。成员是组的取它当前一路选到的节点——节点页显示的就是那个节点的延迟
export function latency_targets(proxies) {
	const seen = {};
	const targets = [];
	for (let group in sort(keys(proxies ?? {}))) {
		const g = proxies[group];
		if (type(g?.all) != 'array' || g.hidden || group == 'GLOBAL') {
			continue;
		}
		const url = g.testUrl || DEFAULT_URL;
		for (let member in g.all) {
			let name = member;
			for (let i = 0; i < 8 && proxies[name]?.now; i++) {
				name = proxies[name].now;
			}
			const p = proxies[name];
			const key = url + '\n' + name;
			if (!p || type(p.all) == 'array' || p.type in SKIP || seen[key]) {
				continue;
			}
			seen[key] = true;
			push(targets, { name: name, url: url });
		}
	}
	return targets;
};

// 百分号编码（按字节），节点名里什么字符都有；编完只剩 [A-Za-z0-9_.~%-]，可以直接拼进 shell 的单引号里
export function encode(text) {
	let out = '';
	for (let i = 0; i < length(text); i++) {
		const c = substr(text, i, 1);
		out += match(c, /[A-Za-z0-9_.~-]/) ? c : sprintf('%%%02X', ord(c));
	}
	return out;
};
