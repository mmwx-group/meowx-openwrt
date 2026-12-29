"""R2 对象的条件写入。ETag 只用于并发控制，相同内容以实际字节的 SHA-256 为准。"""
from __future__ import annotations

import hashlib
import json
import re
import tempfile
from pathlib import Path


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def strong_tag(tag: str) -> str:
    if not isinstance(tag, str) or not re.fullmatch(r'"[!#-~]+"', tag):
        raise SystemExit('源站没有返回有效的强 ETag，停止发布')
    return tag


class ConditionalFiles:
    """复用发布工具的 _aws 和 bucket，不从 CDN 判断目标是否存在。"""

    def fetch(self, key: str, dest: Path) -> str | None:
        r = self._aws('s3api', 'get-object', '--bucket', self.bucket, '--key', key, str(dest))
        if r.returncode:
            if 'NoSuchKey' in r.stderr:
                return None
            raise SystemExit(f'读取 {key} 失败：{r.stderr.strip()}')
        return strong_tag(json.loads(r.stdout).get('ETag'))

    def put_if(self, key: str, path: Path, content_type: str, cache: str, tag: str | None) -> bool:
        condition = ['--if-none-match', '*'] if tag is None else ['--if-match', strong_tag(tag)]
        r = self._aws('s3api', 'put-object', '--bucket', self.bucket, '--key', key, '--body', str(path),
                      '--content-type', content_type, '--cache-control', cache, *condition)
        if not r.returncode:
            return True
        if re.search(r'\b(?:ConditionalRequestConflict|PreconditionFailed|409|412)\b', r.stderr):
            return False
        raise SystemExit(f'写入 {key} 失败：{r.stderr.strip()}')

    def put_once(self, key: str, path: Path, content_type: str, cache: str, sha256: str) -> None:
        if digest(path) != sha256:
            raise SystemExit(f'{key} 本地文件在预检后发生变化')
        for _ in range(3):
            if self.put_if(key, path, content_type, cache, None):
                return
            with tempfile.TemporaryDirectory() as tmp:
                existing = Path(tmp) / 'existing'
                if self.fetch(key, existing) is None:  # 409 后目标可能尚不存在
                    continue
                if digest(existing) != sha256:
                    raise SystemExit(f'{key} 已存在且内容不同，拒绝覆盖')
                return
        raise SystemExit(f'{key} 多次发生创建冲突，停止发布')
