"""Simulate the OpenWrt init functions without touching a live router."""
from pathlib import Path
import os
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
INIT = (ROOT / 'meowx/files/meowx.init').read_text()
FETCH = INIT[INIT.index('subscription_fetch() {'):INIT.index('update_subscription_locked() {')]


class DeviceFetch(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        core = self.root / 'core'
        core.write_text("""#!/bin/sh
case "$*" in *secret*) exit 1;; esac
[ "$1 $2 $3" = "panel subscription-fetch openwrt" ] || exit 1
read -r url; read -r ua; read -r mesh; read -r push
[ "$ua $mesh $push" = "meowx on push" ] || exit 1
case "$url" in
    */x/revoked) printf 403; exit 22;;
    */x/failed) exit 1;;
    */x/unrelated) exit 3;;
esac
printf 'Mmwx-Sub-Rev: abc\r\n' >"$4"
printf protected
""")
        core.chmod(0o755)

    def run_fetch(self, link, previous=''):
        return subprocess.run(
            ['sh', '-c', FETCH + """
PROG=./core
fetch=ordinary; mesh_mark=' on'; refresh_mark=' push'
ordinary() { printf ordinary >body; printf 200; }
subscription_fetch meowx header body "$previous"
"""],
            cwd=self.root, env=dict(os.environ, subscription_url=link, previous=previous),
            capture_output=True, text=True)

    def test_protected_and_manual(self):
        for url in ('https://host/x/secret', 'https://host/api/user/device-subscribe?device_token=secret'):
            result = self.run_fetch(url)
            self.assertEqual((result.returncode, result.stdout), (0, 'device'))
            self.assertEqual((self.root / 'body').read_text(), 'protected')
            self.assertIn('Mmwx-Sub-Rev', (self.root / 'header').read_text())

    def test_refusal_never_falls_back(self):
        result = self.run_fetch('https://host/x/revoked')
        self.assertEqual((result.returncode, result.stdout), (22, '403'))
        self.assertEqual(self.run_fetch('https://host/x/failed').returncode, 91)
        self.assertEqual(self.run_fetch('https://host/x/unrelated', 'device').returncode, 91)
        self.assertNotEqual((self.root / 'body').read_text(), 'ordinary')

    def test_ordinary_links(self):
        for url in ('https://site/x/unrelated', 'https://airport/subscription'):
            self.assertEqual(self.run_fetch(url).returncode, 0)
            self.assertEqual((self.root / 'body').read_text(), 'ordinary')

    def test_wan_retry(self):
        script = (ROOT / 'meowx/files/hotplug-iface').read_text()
        for path, replacement in (
            ('/etc/init.d/meowx', 'panelmock'),
            ('/usr/bin/meowx-core', 'coremock'),
            ('/etc/meowx/mkcloud.json', './state'),
            ('/var/run/meowx/mkcloud-results.json', './result'),
        ):
            script = script.replace(path, replacement)
        script = """panelmock() { echo "$*" >>calls; }
coremock() { echo "$*" >>calls; }
sleep() { :; }
""" + script + '\nwait\n'
        (self.root / 'state').write_text('{"enabled":true}')
        for event, changed, transient, report, retry in (
            ('ifup', '0', True, True, True), ('ifupdate', '1', False, True, False),
            ('ifupdate', '0', True, False, False), ('ifdown', '1', True, False, False),
        ):
            (self.root / 'result').write_text('{"retry":true}' if transient else '{}')
            calls = self.root / 'calls'
            calls.write_text('')
            subprocess.run(['sh', '-c', script], cwd=self.root, check=True,
                           env=dict(os.environ, ACTION=event, INTERFACE='wan', IFUPDATE_ADDRESSES=changed))
            self.assertEqual('panel_report' in calls.read_text(), report)
            self.assertEqual('panel mkcloud report --timer' in calls.read_text(), retry)


if __name__ == '__main__':
    unittest.main()
