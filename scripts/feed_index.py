"""生成发布根目录下的 OpenWrt 软件包索引。"""

from html import escape
from pathlib import Path
import sys
from urllib.parse import quote


def render(root: Path) -> str:
    title = 'MeowX OpenWrt Feed'
    lines = [
        '<!doctype html>',
        '<html lang="en"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        f'<title>{title}</title>',
        '<style>body{font:1rem/1.6 system-ui;max-width:70rem;margin:2rem auto;'
        'padding:0 1rem;overflow-wrap:anywhere}h2{font-size:1.1rem}</style>',
        f'</head><body><h1>{title}</h1>',
    ]
    previous = None
    for package in sorted(root.rglob('*')):
        if package.suffix not in {'.apk', '.ipk'} or not package.is_file():
            continue
        # CDN 上传的是根目录内的文件，不带暂存目录名。对象存储没有可浏览的子目录。
        key = package.relative_to(root)
        if key.parent != previous:
            if previous is not None:
                lines.append('</ul>')
            lines.append(f'<h2>{escape(key.parent.as_posix())}</h2><ul>')
            previous = key.parent
        lines.append(f'<li><a href="{quote(key.as_posix())}">{escape(key.name)}</a></li>')
    if previous is None:
        raise ValueError('软件源内没有 apk 或 ipk')
    lines.append('</ul></body></html>')
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    feed = Path(sys.argv[1])
    (feed / 'index.html').write_text(render(feed), encoding='utf-8')
