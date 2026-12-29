#!/usr/bin/env python3
"""算 meowx-core/Makefile 的 PKG_MIRROR_HASH（只换内核时用，不用装 OpenWrt SDK）。

OpenWrt 对 GitHub 上 PKG_SOURCE_PROTO:=git 的包走 scripts/dl_github_archive.py：取 GitHub 的归档 → umask 022 解包 →
顶层目录改名成 PKG_SOURCE_SUBDIR（<PKG_NAME>-<PKG_VERSION>）→ GNU tar `--numeric-owner --owner=0 --group=0
--sort=name --mode=a-s --mtime=@<提交时间>` 重新打包 → `zstd -T0 --ultra -20`，PKG_MIRROR_HASH 是这个文件的 sha256。
macOS 没有 GNU tar，这里按 GNU 格式自己写 tar 头，再交给 zstd 命令压缩。

用 openwrt/packages 里 poemgr、coredns 两个包核对过（与它们 Makefile 里的哈希逐字节一致，见 --self-test）。
超过 100 字节的路径要写 GNU 的 @LongLink 头，那一段没有核对过，遇到就报错退出，改用 SDK：
`make package/meowx-core/check FIXUP=1`。zstd 的版本不同压出来可能不同，--self-test 不过就别信这里的结果。

用法：
  scripts/mirror_hash.py <tag 或提交>              # 校验当前锁定的提交时沿用 Makefile 的 PKG_VERSION
  scripts/mirror_hash.py --self-test
需要能访问 api.github.com，以及 zstd 命令。
"""
import argparse
import calendar
import datetime
import hashlib
import io
import json
import re
import subprocess
import sys
import tarfile
import urllib.request
from pathlib import Path

BLOCK = 512
RECORD = 20 * BLOCK


def _get(url):
    req = urllib.request.Request(url, headers={'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'OpenWrt'})
    with urllib.request.urlopen(req, timeout=300) as resp:
        return resp.read()


def commit_ts(owner, repo, ref):
    """与 dl_github_archive.py 一样取提交者时间：完整提交号走 git/commits，tag 等走 commits。"""
    if re.fullmatch(r'[0-9a-f]{40}', ref):
        date = json.loads(_get('https://api.github.com/repos/%s/%s/git/commits/%s' % (owner, repo, ref)))['committer']['date']
    else:
        date = json.loads(_get('https://api.github.com/repos/%s/%s/commits/%s' % (owner, repo, ref)))['commit']['committer']['date']
    return calendar.timegm(datetime.datetime.strptime(date, '%Y-%m-%dT%H:%M:%SZ').timetuple())


def _octal(n, size):
    return ('%0*o' % (size - 1, n)).encode() + b'\0'


def _header(name, mode, size, mtime, typeflag, linkname=b''):
    # GNU 格式；--numeric-owner：uname / gname 留空；普通文件的 devmajor / devminor 全 NUL
    h = bytearray(BLOCK)
    h[0:len(name)] = name
    h[100:108] = _octal(mode, 8)
    h[108:116] = _octal(0, 8)
    h[116:124] = _octal(0, 8)
    h[124:136] = _octal(size, 12)
    h[136:148] = _octal(mtime, 12)
    h[148:156] = b' ' * 8
    h[156:157] = typeflag
    h[157:157 + len(linkname)] = linkname
    h[257:265] = b'ustar  \0'
    h[148:156] = ('%06o' % sum(h)).encode() + b'\0 '
    return bytes(h)


def repack(archive, subdir, ts):
    """把 GitHub 归档（.tar.gz 字节）按 OpenWrt 的做法重新打成 tar（未压缩字节）。"""
    nodes = {subdir: ('d', 0o755, None)}
    src = tarfile.open(fileobj=io.BytesIO(archive), mode='r:gz')
    top = None
    for m in src.getmembers():
        if m.type in (tarfile.XGLTYPE, tarfile.XHDTYPE):
            continue
        parts = m.name.split('/')
        top = top or parts[0]
        if parts[0] != top:
            raise SystemExit('归档里不止一个顶层目录：%s' % m.name)
        path = '/'.join([subdir] + parts[1:]).rstrip('/')
        mode = m.mode & ~0o022 & ~0o6000  # umask 022 解包、--mode=a-s
        if m.isdir():
            nodes[path] = ('d', mode, None)
        elif m.issym():
            nodes[path] = ('l', 0o777, m.linkname)
        elif m.isfile():
            nodes[path] = ('f', mode, src.extractfile(m).read())
        else:
            raise SystemExit('不支持的条目类型 %r：%s' % (m.type, m.name))
        parent = path
        while '/' in parent:
            parent = parent.rsplit('/', 1)[0]
            nodes.setdefault(parent, ('d', 0o755, None))

    children = {}
    for path in nodes:
        if path != subdir:
            children.setdefault(path.rsplit('/', 1)[0], []).append(path)

    out = bytearray()

    def emit(path):
        kind, mode, content = nodes[path]
        name = (path + '/' if kind == 'd' else path).encode()
        linkname = content.encode() if kind == 'l' else b''
        if len(name) > 100 or len(linkname) > 100:
            raise SystemExit('路径超过 100 字节（要写 @LongLink 头，这里没核对过），改用 SDK 算：%s' % path)
        size = len(content) if kind == 'f' else 0
        out.extend(_header(name, mode, size, ts, {'d': b'5', 'f': b'0', 'l': b'2'}[kind], linkname))
        if kind == 'f':
            out.extend(content)
            if len(content) % BLOCK:
                out.extend(b'\0' * (BLOCK - len(content) % BLOCK))
        elif kind == 'd':
            # --sort=name：同一目录下按名字的字节序
            for child in sorted(children.get(path, []), key=lambda p: p.rsplit('/', 1)[1].encode()):
                emit(child)

    emit(subdir)
    out.extend(b'\0' * (2 * BLOCK))
    if len(out) % RECORD:
        out.extend(b'\0' * (RECORD - len(out) % RECORD))
    return bytes(out)


def mirror_hash(owner, repo, ref, subdir):
    tar = repack(_get('https://api.github.com/repos/%s/%s/tarball/%s' % (owner, repo, ref)), subdir,
                 commit_ts(owner, repo, ref))
    zst = subprocess.run(['zstd', '-T0', '--ultra', '-20', '-c', '-q'], input=tar, stdout=subprocess.PIPE, check=True).stdout
    return hashlib.sha256(zst).hexdigest()


# openwrt/packages 里的样本：(owner, repo, PKG_SOURCE_VERSION, PKG_SOURCE_SUBDIR, PKG_MIRROR_HASH)
SELF_TEST = [
    ('blocktrron', 'poemgr', '17771dd7b3a74a64c14351d1cbf8e61676934cbe', 'poemgr-2025.09.27~17771dd7',
     '4c49491037d3250f740a9420bff6f09ab0cd0f5ccead6bdf0fba33de03f1c7a2'),
    ('coredns', 'coredns', 'v1.15.0', 'coredns-1.15.0',
     '93aa34fee51cd478365859810f239e6a86ed4d88c93ca8a48f7a83a48ed1c0bc'),
]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('ref', nargs='?', help='meowx-core 的 tag（如 v0.4.7）或完整提交号')
    ap.add_argument('--self-test', action='store_true', help='用 openwrt/packages 里的样本核对算法')
    args = ap.parse_args()

    if args.self_test:
        ok = True
        for owner, repo, ref, subdir, want in SELF_TEST:
            got = mirror_hash(owner, repo, ref, subdir)
            print('%s %s/%s@%s' % ('ok  ' if got == want else 'FAIL', owner, repo, ref))
            ok = ok and got == want
        return 0 if ok else 1
    if not args.ref:
        ap.error('需要 tag 或提交号')

    makefile = (Path(__file__).resolve().parent.parent / 'meowx-core' / 'Makefile').read_text()
    name = re.search(r'^PKG_NAME:=(\S+)', makefile, re.M).group(1)
    owner, repo = re.search(r'^PKG_SOURCE_URL:=https://github\.com/([^/]+)/([^/.]+)', makefile, re.M).groups()
    sha = args.ref
    version = args.ref[1:] if re.fullmatch(r'v\d+(\.\d+)*', args.ref) else args.ref
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        sha = json.loads(_get('https://api.github.com/repos/%s/%s/commits/%s' % (owner, repo, args.ref)))['sha']
    elif sha == re.search(r'^PKG_SOURCE_VERSION:=(\S+)', makefile, re.M).group(1):
        # SDK 按包版本命名归档目录。用已锁定的 SHA 复核时不能把 SHA 当包版本。
        version = re.search(r'^PKG_VERSION:=(\S+)', makefile, re.M).group(1)
    print('PKG_VERSION:=%s' % version)
    print('PKG_SOURCE_VERSION:=%s' % sha)
    print('PKG_MIRROR_HASH:=%s' % mirror_hash(owner, repo, sha, '%s-%s' % (name, version)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
