#!/usr/bin/ucode

// 内核起来后给全部节点测一次延迟（init 的 service_started 放后台调），结果由内核记进各节点的延迟历史，节点页打开就有数字。
// 内核重启后历史是空的，所以每次起内核都测一次；热重载不算。
// 逐个节点调 /proxies/{节点}/delay，不用 /group/{组}/delay——那个接口会把自动组里用户固定的节点取消掉，自动测速不能动用户的选择

'use strict';

import { readfile, writefile, open, popen } from 'fs';
import { load_profile } from '/etc/meowx/ucode/include.uc';
import { controller_base } from '/etc/meowx/ucode/proxy_server.uc';
import { latency_targets, encode } from '/etc/meowx/ucode/latency.uc';

const APP_LOG_PATH = '/var/log/meowx/app.log';
const TEMP_DIR = '/var/run/meowx';
const PID_PATH = `${TEMP_DIR}/meowx.pid`;
// 先让出几秒：装劫持、第一批连接都在这时候；重载时旧内核最多再活 5 秒（procd 的 term_timeout），等它退了再认 pidfile 里的内核
const START_DELAY = 8;
// 等内核外部控制接口就绪的次数（每次 1 秒）
const API_WAIT = 30;
// 同时测几个，同内核健康检查的并发；超时同节点页手动测速（毫秒）
const BATCH = 10;
const TIMEOUT = 5000;

function log(msg) {
	const t = localtime();
	const fd = open(APP_LOG_PATH, 'a');
	if (fd) {
		fd.write(sprintf('[%04d-%02d-%02d %02d:%02d:%02d] [Latency] %s\n', t.year, t.mon, t.mday, t.hour, t.min, t.sec, msg));
		fd.close();
	}
}

function shell_quote(value) {
	return "'" + replace(`${value ?? ''}`, "'", "'\\''") + "'";
}

function read_command(cmd) {
	const p = popen(cmd);
	if (!p) {
		return null;
	}
	const out = p.read('all');
	p.close();
	return out;
}

function parse_json(text) {
	try {
		return json(text);
	} catch (e) {
		return null;
	}
}

function run(dir) {
	const profile = load_profile();
	const api = controller_base(profile);
	const pid = trim(readfile(PID_PATH) ?? '');
	if (!api || !match(pid, /^[0-9]+$/)) {
		return;
	}
	// 密钥写进只有 root 能进的临时目录、经 -H @文件 带上，不出现在进程参数里
	let curl = api.tls ? 'curl -s -k' : 'curl -s';
	if (type(profile?.secret) == 'string' && profile.secret != '') {
		writefile(`${dir}/header`, `Authorization: Bearer ${profile.secret}\n`);
		curl += ` -H @${dir}/header`;
	}
	let proxies = null;
	for (let i = 0; i < API_WAIT && !proxies; i++) {
		proxies = parse_json(read_command(`${curl} -m 5 ${shell_quote(api.base + '/proxies')} 2>/dev/null`) || 'null')?.proxies;
		if (!proxies) {
			sleep(1000);
		}
	}
	const targets = latency_targets(proxies);
	if (length(targets) == 0) {
		return;
	}
	// 每批开头看一眼内核还是不是这一个：停了 / 重启了就不测了（新起的那个自己会测）
	const alive = `[ "$(cat ${PID_PATH} 2>/dev/null)" = ${pid} ] && kill -0 ${pid} 2>/dev/null || exit 1`;
	const lines = [ '#!/bin/sh' ];
	for (let i = 0; i < length(targets); i++) {
		if (i % BATCH == 0) {
			push(lines, 'wait', alive);
		}
		const t = targets[i];
		const url = `${api.base}/proxies/${encode(t.name)}/delay?url=${encode(t.url)}&timeout=${TIMEOUT}`;
		push(lines, `${curl} -m 10 -o /dev/null ${shell_quote(url)} 2>/dev/null &`);
	}
	push(lines, 'wait', alive, '');
	writefile(`${dir}/test.sh`, join('\n', lines));
	if (system([ 'sh', `${dir}/test.sh` ]) == 0) {
		log(`Tested the latency of ${length(targets)} nodes after the core started.`);
	}
}

sleep(START_DELAY * 1000);
system([ 'mkdir', '-p', TEMP_DIR ]);
const dir = trim(read_command(`mktemp -d ${TEMP_DIR}/latency.XXXXXX`) ?? '');
if (dir != '') {
	run(dir);
	system([ 'rm', '-rf', dir ]);
}
