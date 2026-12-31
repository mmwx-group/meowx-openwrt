"""Fetch the OpenWrt SDK in resumable chunks. setup.sh still verifies the archive."""
import os
from http.client import IncompleteRead
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

BLOCK = 8 * 1024 * 1024


def fetch(url, opener=urlopen, block=BLOCK):
    source = urlsplit(url)
    if source.scheme != "https" or source.hostname not in ("downloads.cdn.openwrt.org", "downloads.openwrt.org"):
        raise ValueError("unexpected SDK host")
    filename = Path(source.path).name
    if not re.fullmatch(r"openwrt-sdk-[-a-zA-Z0-9._+]+\.tar\.(xz|zst)", filename):
        raise ValueError("unexpected SDK filename")
    urls = list(dict.fromkeys((url, "https://downloads.openwrt.org" + source.path)))
    temp = Path(filename + ".part")
    total = None
    start = 0
    with temp.open("wb") as output:
        while total is None or start < total:
            end = start + block - 1
            if total is not None:
                end = min(end, total - 1)
            for attempt in range(7):
                try:
                    req = Request(urls[attempt % len(urls)], headers={"Range": f"bytes={start}-{end}"})
                    with opener(req, timeout=65) as resp:
                        if resp.status != 206:
                            raise OSError(f"HTTP {resp.status}, expected 206")
                        m = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", resp.headers.get("Content-Range", ""))
                        if not m:
                            raise OSError("missing Content-Range")
                        lo, hi, size = map(int, m.groups())
                        if (total is not None and total != size) or not 0 < size < 2147483648:
                            raise OSError("archive size changed")
                        if lo != start or hi != min(size - 1, end):
                            raise OSError("incorrect range")
                        data = resp.read(block + 1)
                        if len(data) != hi - lo + 1:
                            raise OSError("incomplete range")
                    break
                except (OSError, ValueError, IncompleteRead) as err:
                    if attempt == 6:
                        raise
                    print(f" retry {attempt + 1} at {start}: {err}", flush=True)
                    time.sleep(min(2 ** attempt, 15))
            output.write(data)
            total = size
            start += len(data)
            if start % (block * 8) == 0 or start == size:
                print(f"{filename}: {start} / {size}", flush=True)
    os.replace(temp, filename)


if __name__ == "__main__":
    fetch(sys.argv[1])
