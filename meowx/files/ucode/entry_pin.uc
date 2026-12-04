'use strict';

// 管理员自选转发链入口的自动回退提示（规格 miaomiaowuC/Design/entry-pick.md §2 / §4）。
// 内核固定的入口不可用、回到跟随主控时调 hook：/etc/init.d/meowx subscription_changed entry_pin_released '<JSON>'
// （realtime_cli.uc pin_released 接）。这里是纯函数：认事件、拼日志行、维护状态文件里的提示列表；
// 读写文件由调用方做（realtime_cli.uc 写、rpcd luci.meowx 的 entry_pin_notice 读 / 收掉）。
//
// 状态文件 { notices: [ { panel, chainId, ip, name, group, reason, following, ips, at } ] }：每条链（主控, chainId）只留最近一条，
// 新的在前，最多 MAX_NOTICES 条；界面点「知道了」、再固定或恢复这条链、退出这个主控时删掉。

export const NOTICE_PATH = '/etc/meowx/run/entry-pin-notice.json';
export const MAX_NOTICES = 20;

const REASONS = { unhealthy: '主控判定异常', removed: '已移出入口组', deleted: '链已删除' };

function clean(v, max) {
	if (type(v) != 'string') {
		return '';
	}
	v = trim(v);
	return length(v) > max ? substr(v, 0, max) : v;
}

function strings(list) {
	const out = [];
	if (type(list) == 'array') {
		for (let v in list) {
			v = clean(v, 128);
			if (v != '' && length(out) < 16) {
				push(out, v);
			}
		}
	}
	return out;
}

// 内核给的 JSON（已解析）→ 规范化的事件；认不得（不是这个事件、缺 chainId / ip）为 null
export function parse_event(ev) {
	if (type(ev) != 'object' || ev.kind != 'entry_pin_released') {
		return null;
	}
	const chain = ev.chainId;
	const ip = clean(ev.ip, 64);
	if (type(chain) != 'int' || chain <= 0 || ip == '') {
		return null;
	}
	const reason = REASONS[ev.reason] ? ev.reason : 'unhealthy';
	return {
		panel: clean(ev.panel, 256),
		chainId: chain,
		ip: ip,
		name: clean(ev.name, 128),
		group: clean(ev.group, 128),
		reason: reason,
		following: strings(ev.following),
		ips: strings(ev.ips),
		at: type(ev.at) == 'int' && ev.at > 0 ? ev.at : 0
	};
};

// 插件日志里那一行（不带时间与 [Entry] 标签）：
// chain 7：固定的入口 深圳入口 C（198.51.100.7）不可用（主控判定异常），回到跟随主控（香港入口 A）
export function log_line(e) {
	// 有名字时写「名字（IP）」，括号后不空格；只有 IP 时前后都空一格
	const label = e.name != '' ? `${e.name}（${e.ip}）` : `${e.ip} `;
	const follow = length(e.following) > 0 ? join('、', e.following) : '回到 DNS';
	return `chain ${e.chainId}：固定的入口 ${label}不可用（${REASONS[e.reason]}），回到跟随主控（${follow}）`;
};

function notices_of(state) {
	return filter(type(state?.notices) == 'array' ? state.notices : [], (n) => type(n) == 'object' && type(n.chainId) == 'int');
}

// 记一条：同一条链的旧提示换掉，新的放最前
export function add_notice(state, e) {
	const rest = filter(notices_of(state), (n) => !(n.panel == e.panel && n.chainId == e.chainId));
	return { notices: slice([ e, ...rest ], 0, MAX_NOTICES) };
};

// 收掉一条链的提示（panel 为 null = 不看主控，只按 chainId）
export function remove_notice(state, panel, chain) {
	return { notices: filter(notices_of(state), (n) => !(n.chainId == chain && (panel == null || n.panel == panel))) };
};

// 退出登录：收掉这个主控（按主机名比，写法可能不同）的全部提示
export function remove_panel(state, host_of, source) {
	const host = host_of(source);
	return { notices: filter(notices_of(state), (n) => host == null || host_of(n.panel) != host) };
};

export function list_notices(state) {
	return notices_of(state);
};
