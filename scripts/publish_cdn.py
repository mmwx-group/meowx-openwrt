#!/usr/bin/env python3
"""把 OpenWrt 版登记进 MeowX 的发布清单 dl.miaomiaowux.com/meowx/latest.json（platforms.openwrt）。

工作流通过 --feed-dir 先条件写入软件源（各架构的 ipk / apk、签名、安装脚本），最后更新清单。
文档站的「客户端下载」页读它显示版本与安装命令。清单里还有 MeowX 其它端（macos / android / windows）的条目，
由别的仓库写——这里只改 openwrt 一段，其余原样保留；用 If-Match 条件写，别的仓库同时发版时重读重试。

openwrt 条目：
  {"version", "build", "core", "releasedAt", "feed", "install", "files": []}
files 留空：软件源按架构分了几十个目录，用户用安装脚本或软件源装，不逐个列包。

依赖：python3 + aws cli（GitHub runner 自带）。环境变量：R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY，
可选 R2_BUCKET（默认 mmwx-dl）。

用法：
  python3 scripts/publish_cdn.py --version 0.1.0 --build 1 --core 0.3.1
  python3 scripts/publish_cdn.py --version 0.1.0 --build 1 --core 0.3.1 --dry-run   # 只打印，不写 R2
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import hashlib
import mimetypes
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

if __package__:
    from .r2_files import ConditionalFiles, digest
else:
    from r2_files import ConditionalFiles, digest

PUBLIC_BASE = 'https://dl.miaomiaowux.com'
PREFIX = 'meowx'
MANIFEST_KEY = f'{PREFIX}/latest.json'
# 11 个平台独立发布时，最后一方可能连续遇到 10 次 ETag 冲突。
MANIFEST_ATTEMPTS = 11
FEED_URL = f'{PUBLIC_BASE}/{PREFIX}/openwrt'
PLATFORM = 'openwrt'
PLAN_KEY = f'{PREFIX}/_publish/openwrt.json'


def version_key(v: str) -> tuple[int, ...]:
    return tuple(int(x) for x in re.findall(r'\d+', v.split('+')[0]))


def openwrt_entry(version: str, build: str, core: str, now: str) -> dict:
    return {
        'version': version,
        'build': build,
        'core': core,
        'releasedAt': now,
        'feed': FEED_URL,
        'install': f'wget -O - {FEED_URL}/install.sh | ash',
        'files': [],
    }


def merge_manifest(manifest: dict, entry: dict, now: str, original: dict | None = None) -> dict:
    """并进 openwrt 一段；比线上旧的版本拒绝（避免在老提交上手动发布把所有人「更新」回旧版）。"""
    platforms = dict(manifest.get('platforms') or {})
    current = str((platforms.get(PLATFORM) or {}).get('version') or '')
    if current and version_key(entry['version']) < version_key(current):
        raise SystemExit(f'{PLATFORM}: 线上已是 {current}，不发布更旧的 {entry["version"]}')
    prev = platforms.get(PLATFORM) or {}
    if not str(entry['build']).isdigit():
        raise SystemExit('OpenWrt 构建号无效')
    if current == entry['version']:
        before, after = int(prev.get('build', 0)), int(entry['build'])
        if after < before:
            raise SystemExit('OpenWrt 构建号不能回退')
        if after == before:
            for key in ('core', 'feed', 'install', 'feedSha256'):
                if key in prev and key in entry and entry[key] != prev[key]:
                    raise SystemExit(f'OpenWrt 同版本同构建号 {key} 不一致')
            if 'feedSha256' not in entry or 'feedSha256' in prev:
                return manifest
            entry = {**prev, 'feedSha256': entry['feedSha256']}
    if original is not None and prev != (original.get('platforms', {}).get(PLATFORM) or {}):
        raise SystemExit('OpenWrt 预检后已有其他版本发布，停止更新')
    if 'feedSha256' in prev and 'feedSha256' not in entry:
        raise SystemExit('更新已受保护的软件源必须提供 --feed-dir')
    platforms[PLATFORM] = entry
    # 上传耗时不同，晚写入的任务可能更早开始。只比较各端约定的 UTC 时间，忽略无效旧值。
    previous = manifest.get('updatedAt')
    try:
        dt.datetime.strptime(previous, '%Y-%m-%dT%H:%M:%SZ')
    except (TypeError, ValueError):
        previous = now
    return {**manifest, 'platforms': platforms, 'updatedAt': max(previous, now)}


class R2(ConditionalFiles):
    def __init__(self) -> None:
        missing = [k for k in ('R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY') if not os.environ.get(k)]
        if missing:
            raise SystemExit(f'缺少仓库 secret：{", ".join(missing)}')
        self.bucket = os.environ.get('R2_BUCKET') or 'mmwx-dl'
        self.endpoint = f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com"
        self.env = {
            **os.environ,
            'AWS_ACCESS_KEY_ID': os.environ['R2_ACCESS_KEY_ID'],
            'AWS_SECRET_ACCESS_KEY': os.environ['R2_SECRET_ACCESS_KEY'],
            'AWS_DEFAULT_REGION': 'auto',
            # aws cli 2.23 起默认带 CRC 校验头，R2 不一定认；只在 API 要求时才算
            'AWS_REQUEST_CHECKSUM_CALCULATION': 'when_required',
            'AWS_RESPONSE_CHECKSUM_VALIDATION': 'when_required',
        }

    def _aws(self, *args: str) -> subprocess.CompletedProcess:
        return subprocess.run(['aws', '--endpoint-url', self.endpoint, *args], env=self.env, capture_output=True, text=True)

    def get_manifest(self) -> tuple[dict, str | None]:
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'latest.json'
            etag = self.fetch(MANIFEST_KEY, out)
            if etag is None:
                return {}, None
            manifest = json.loads(out.read_bytes())
            if not isinstance(manifest, dict) or not isinstance(manifest.get('platforms'), dict):
                raise SystemExit('latest.json 格式无效，停止发布')
            return manifest, etag

    def put_manifest(self, manifest: dict, etag: str | None) -> bool:
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'latest.json'
            out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            return self.put_if(MANIFEST_KEY, out, 'application/json', 'no-cache', etag)


def feed_files(root: Path) -> dict[str, str]:
    files = {}
    for path in sorted(root.rglob('*')):
        if path.is_symlink():
            raise SystemExit('软件源中不能有符号链接')
        if path.is_file():
            files[path.relative_to(root).as_posix()] = digest(path)
    required = {'index.html', 'feed.sh', 'install.sh', 'uninstall.sh', 'public-key.pem', 'key-build.pub'}
    if not required <= files.keys() or not any(k.endswith(('.ipk', '.apk')) for k in files):
        raise SystemExit('软件源不完整，停止发布')
    return files


def read_plan(r2: R2) -> tuple[dict, str | None]:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'plan'
        tag = r2.fetch(PLAN_KEY, path)
        return (json.loads(path.read_bytes()) if tag else {}), tag


def publish_feed(r2: R2, root: Path, files: dict, entry: dict, original: dict) -> None:
    """源内固定地址必须整体属于同一批。相同输入可续传，异批只能接替已登记的批次。"""
    identity = {k: entry[k] for k in ('version', 'build', 'core', 'feedSha256')}
    published = original.get('platforms', {}).get(PLATFORM) or {}
    plan, etag = read_plan(r2)
    resuming = plan.get('release') == identity
    if etag and not resuming:
        if not plan.get('release') or any(published.get(k) != v for k, v in plan['release'].items()):
            raise SystemExit('其他 OpenWrt 批次尚未登记完成，拒绝混写软件源')
    same = all(published.get(k) == identity[k] for k in ('version', 'build'))
    base = f'{PREFIX}/{PLATFORM}/'
    pending = {}
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / 'remote'
        for name, sha in files.items():
            key, path = base + name, root / name
            if name.endswith(('.apk', '.ipk', '.pem', '.pub')):
                r2.put_once(key, path, 'application/octet-stream', 'no-cache', sha)
                continue
            # 索引、签名与入口脚本保持原 URL。只提交预检过的对象版本。
            prior = r2.fetch(key, copy)
            if prior and digest(copy) == sha:
                continue
            if same and prior:
                raise SystemExit(f'{name} 在已发布的相同版本中内容不同，拒绝覆盖')
            pending[name] = prior

        if not resuming:
            plan = {'release': identity, 'expected': pending}
            path = Path(tmp) / 'plan'
            path.write_text(json.dumps(plan, sort_keys=True), encoding='utf-8')
            if not r2.put_if(PLAN_KEY, path, 'application/json', 'no-cache', etag):
                plan, _ = read_plan(r2)
        # 也处理同一批两个重试中较晚者，防止恢复时接管下一个批次。
        active, _ = read_plan(r2)
        if active != plan or active.get('release') != identity:
            raise SystemExit('OpenWrt 软件源批次已改变，停止更新')
        for name in sorted(pending, key=lambda n: (n == 'index.html', n)):
            path, key = root / name, base + name
            if (name not in plan['expected'] or pending[name] != plan['expected'][name]
                    or digest(path) != files[name]):
                raise SystemExit(f'{name} 已变更，停止更新软件源')
            ctype = mimetypes.guess_type(name)[0] or 'application/octet-stream'
            if not r2.put_if(key, path, ctype, 'no-cache', plan['expected'][name]):
                if not r2.fetch(key, copy) or digest(copy) != files[name]:
                    raise SystemExit(f'{name} 并发更新，拒绝覆盖')


def _open(url: str, timeout: int):
    # Cloudflare 会拦 Python-urllib 默认 UA（403），带一个明确的 UA
    req = urllib.request.Request(f'{url}?t={int(time.time())}', headers={'User-Agent': 'MeowX-publish/1.0'})
    return urllib.request.urlopen(req, timeout=timeout)


def fetch_public_manifest() -> dict:
    with _open(f'{PUBLIC_BASE}/{MANIFEST_KEY}', 30) as resp:
        return json.load(resp)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--version', required=True)
    ap.add_argument('--build', required=True)
    ap.add_argument('--core', required=True)
    ap.add_argument('--feed-dir', type=Path, help='已签名的 public 软件源目录')
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    now = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    entry = openwrt_entry(args.version, args.build, args.core, now)
    if args.feed_dir:
        files = feed_files(args.feed_dir)
        entry['feedSha256'] = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()

    if args.dry_run:
        print(json.dumps(merge_manifest(fetch_public_manifest(), entry, now), ensure_ascii=False, indent=2))
        return

    r2 = R2()
    original, _ = r2.get_manifest()
    merge_manifest(original, entry, now)
    if args.feed_dir:
        publish_feed(r2, args.feed_dir, files, entry, original)
    for attempt in range(1, MANIFEST_ATTEMPTS + 1):
        manifest, etag = r2.get_manifest()
        updated = merge_manifest(manifest, entry, now, original)
        if updated == manifest or r2.put_manifest(updated, etag):
            break
        if attempt < MANIFEST_ATTEMPTS:
            print(f'清单并发冲突（{attempt}/{MANIFEST_ATTEMPTS}），将重读合并')
            time.sleep(min(2 * attempt, 6))
    else:
        raise SystemExit(f'latest.json 连续 {MANIFEST_ATTEMPTS} 次条件写冲突，停止发布')
    print(f'已更新 {MANIFEST_KEY}：{PLATFORM} {args.version}')

    # 公网回读：安装脚本与软件源公钥能下到，清单里是这一版
    for name in ('install.sh', 'feed.sh', 'uninstall.sh', 'key-build.pub', 'public-key.pem'):
        with _open(f'{FEED_URL}/{name}', 60) as resp:
            if resp.status != 200 or not resp.read():
                raise SystemExit(f'公网校验失败：{FEED_URL}/{name}')
        print(f'  OK {FEED_URL}/{name}')
    got = fetch_public_manifest()['platforms'][PLATFORM]['version']
    if got != args.version:
        raise SystemExit(f'公网 latest.json 的 {PLATFORM} 还是 {got}（CDN 缓存？）')
    print('完成')


if __name__ == '__main__':
    sys.exit(main())
