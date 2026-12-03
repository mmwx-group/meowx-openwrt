#!/usr/bin/ucode

'use strict';

// 让正在跑的内核不重启进程地换一份配置（init 的 hot_reload 调）：
//   ucode -S core_reload.uc <现在的运行配置> <要换上的配置>
// 外部控制地址 / 密钥从现在的运行配置里读，向内核发 PUT /configs（不带 force），正文 {"path": 要换上的配置}。
// 内核先把那份配置整份解析一遍：不通过回 400 + 原因，正在用的配置原样不动；通过才换上——规则、代理组、DNS 设置按新的来，
// 入站端口 / TUN 没变就不重建（不带 force 时端口监听根本不碰），DNS 服务地址没变只换处理逻辑，已有的连接不关。
// 要换上的配置必须在内核的工作目录（run 目录）里，否则内核按「不安全的路径」拒收。
// 退出码：0 换上了；2 内核没收（标准输出是内核的原文）；3 连不上外部控制接口（标准输出是一句原因）

import { popen } from 'fs';
import { controller_base } from '/etc/meowx/ucode/proxy_server.uc';
import { reload_result } from '/etc/meowx/ucode/local_rules.uc';

function shell_quote(value) {
	return "'" + replace(`${value ?? ''}`, "'", "'\\''") + "'";
}

function read_command(command) {
	const process = popen(command);
	if (!process) {
		return null;
	}
	const output = process.read('all');
	process.close();
	return output;
}

const running = ARGV[0];
const next = ARGV[1];
if (!running || !next) {
	print('usage: core_reload.uc <running config> <next config>\n');
	exit(1);
}

// 只取外部控制的三项，不把整份配置搬进来
let controller = null;
try {
	controller = json(trim(read_command(`yq -M -o json '{"external-controller": .external-controller, "external-controller-tls": .external-controller-tls, "secret": .secret}' ${shell_quote(running)} 2>/dev/null`) ?? '') || 'null');
} catch (e) {
	controller = null;
}
const api = controller_base(controller);
if (!api) {
	print('the running config has no external controller\n');
	exit(3);
}

// 最后一行是状态码，前面是正文。等内核换完才返回（它要重新载入代理集 / 规则集），给足时间
let command = `curl -s -m 120 ${api.tls ? '-k ' : ''}-X PUT -H 'Content-Type: application/json'`;
if (type(controller?.secret) == 'string' && controller.secret != '') {
	command += ` -H ${shell_quote('Authorization: Bearer ' + controller.secret)}`;
}
command += ` --data ${shell_quote(sprintf('%J', { path: next }))} -w '\\n%{http_code}' ${shell_quote(api.base + '/configs?force=false')} 2>/dev/null`;
const output = read_command(command) ?? '';
// 最后一个换行（rindex 在匹配位置为 0 时给 -1，而 204 空包时换行正好在开头）
let cut = -1;
for (let i = length(output) - 1; i >= 0; i--) {
	if (substr(output, i, 1) == '\n') {
		cut = i;
		break;
	}
}
const result = reload_result(cut >= 0 ? trim(substr(output, cut + 1)) : '', cut >= 0 ? substr(output, 0, cut) : '');
if (result.ok) {
	exit(0);
}
print(result.error, '\n');
exit(result.unreachable ? 3 : 2);
