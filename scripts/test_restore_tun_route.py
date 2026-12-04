"""meowx.init 的 restore_tun_route：核心崩溃后被 procd 拉起、重建 TUN 网卡时把路由补回来。

用 sh 真的跑启动脚本里的这个函数，ip / nft / yq / jsonfilter / mount / sleep 换成桩（记下调用、按场景回话），
uci 配置与 include.sh 也用桩。cgroup v1 那一段写的是 /sys 下的绝对路径，这里测不到。
"""
import os
import shutil
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

INIT = Path(__file__).resolve().parent.parent / 'meowx' / 'files' / 'meowx.init'

STUBS = {
    # ip：route show 回当前表里的路由，route replace 记下来并写进表，link show 什么都不回（UP 由 jsonfilter 判）
    'ip': r'''
        echo "ip $*" >> "$T/calls"
        case "$*" in
            "-4 route show table "*) cat "$T/route4" 2>/dev/null ;;
            "-6 route show table "*) cat "$T/route6" 2>/dev/null ;;
            "-4 route replace "*) echo "default dev x" > "$T/route4" ;;
            "-6 route replace "*) echo "default dev x" > "$T/route6" ;;
        esac
        exit 0
    ''',
    'jsonfilter': '[ -f "$T/up" ]',
    'nft': '[ "$*" = "list table inet meowx" ] && [ -f "$T/hijack" ]',
    'yq': 'echo "$TUN_DEVICE"',
    'mount': 'echo "cgroup2 on /sys/fs/cgroup type cgroup2 (rw)"',
    'sleep': 'exit 0',
}

INCLUDE = r'''
STARTED_FLAG_PATH="$T/started.flag"
PID_FILE_PATH="$T/meowx.pid"
RUN_PROFILE_PATH="$T/config.yaml"
log() { echo "[$1] $2" >> "$T/log"; }
config_load() { :; }
config_get() { eval "_v=\${CFG_$2_$3-}"; [ -n "$_v" ] || _v="$4"; eval "$1=\$_v"; }
config_get_bool() { config_get "$@"; }
'''


class RestoreTunRouteTest(unittest.TestCase):
    def setUp(self):
        self.t = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.t)
        bin_dir = self.t / 'bin'
        bin_dir.mkdir()
        for name, body in STUBS.items():
            stub = bin_dir / name
            stub.write_text('#!/bin/sh\n' + textwrap.dedent(body))
            stub.chmod(0o755)
        include = self.t / 'etc' / 'meowx' / 'scripts' / 'include.sh'
        include.parent.mkdir(parents=True)
        include.write_text(INCLUDE)
        self.env = {
            'PATH': f'{bin_dir}:/usr/bin:/bin',
            'T': str(self.t),
            'IPKG_INSTROOT': str(self.t),
            'TUN_DEVICE': 'meowx',
            'CFG_proxy_enabled': '1',
            'CFG_config_core_only': '0',
            'CFG_proxy_tcp_mode': 'tun',
            'CFG_proxy_udp_mode': 'tun',
            'CFG_proxy_ipv4_proxy': '1',
            'CFG_proxy_ipv6_proxy': '1',
            'CFG_proxy_tun_timeout': '3',
            'CFG_proxy_tun_interval': '1',
        }
        # 核心已经跑过一轮：启动标记、劫持都在，TUN 网卡是 UP 的，路由表是空的（随旧网卡一起没了）
        for flag in ('started.flag', 'hijack', 'up'):
            (self.t / flag).touch()

    def run_restore(self, device='meowx'):
        script = f'extra_command() {{ :; }}; . "{INIT}"; restore_tun_route "$1"'
        return subprocess.run(['sh', '-c', script, 'sh', device], env=self.env,
                              capture_output=True, text=True, timeout=20)

    def calls(self, prefix='ip '):
        path = self.t / 'calls'
        lines = path.read_text().splitlines() if path.exists() else []
        return [line for line in lines if line.startswith(prefix)]

    def replaced(self):
        return [line for line in self.calls() if ' route replace ' in line]

    def log(self):
        path = self.t / 'log'
        return path.read_text() if path.exists() else ''

    def test_core_respawned(self):
        r = self.run_restore()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.replaced(), [
            'ip -4 route replace unicast default dev meowx table 81',
            'ip -6 route replace unicast default dev meowx table 81',
        ])
        self.assertIn('routes restored', self.log())

    def test_custom_route_table(self):
        self.env['CFG_routing_tun_route_table'] = '181'
        self.env['CFG_proxy_ipv6_proxy'] = '0'
        self.run_restore()
        self.assertEqual(self.replaced(), ['ip -4 route replace unicast default dev meowx table 181'])

    def test_first_start_is_left_to_service_started(self):
        (self.t / 'hijack').unlink()
        self.run_restore()
        self.assertEqual(self.calls(), [])

    def test_not_started(self):
        (self.t / 'started.flag').unlink()
        self.run_restore()
        self.assertEqual(self.calls(), [])

    def test_other_device(self):
        self.run_restore('eth0')
        self.assertEqual(self.replaced(), [])

    def test_not_tun_mode(self):
        self.env['CFG_proxy_tcp_mode'] = 'tproxy'
        self.env['CFG_proxy_udp_mode'] = 'tproxy'
        self.run_restore()
        self.assertEqual(self.replaced(), [])

    def test_proxy_disabled(self):
        self.env['CFG_proxy_enabled'] = '0'
        self.run_restore()
        self.assertEqual(self.calls(), [])

    def test_routes_already_there(self):
        # 首次启动时 hotplug 落在劫持装好之后：路由 service_started 已经加了，replace 无害，也不该报「补回」
        (self.t / 'route4').write_text('default dev meowx\n')
        (self.t / 'route6').write_text('default dev meowx\n')
        r = self.run_restore()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(len(self.replaced()), 2)
        self.assertNotIn('routes restored', self.log())

    def test_device_never_up(self):
        (self.t / 'up').unlink()
        r = self.run_restore()
        self.assertEqual(r.returncode, 1)
        self.assertEqual(self.replaced(), [])
        self.assertIn('not online', self.log())


if __name__ == '__main__':
    unittest.main()
