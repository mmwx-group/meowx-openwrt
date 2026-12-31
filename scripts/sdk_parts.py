"""Fetch the OpenWrt SDK in resumable chunks. setup.sh still verifies the archive."""
from concurrent.futures import ThreadPoolExecutor, as_completed
import os
from http.client import IncompleteRead
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

BLOCK = 4 * 1024 * 1024


def fetch(url, opener=urlopen, block=BLOCK, workers=4):
    source = urlsplit(url)
    if source.scheme != "https" or source.hostname not in ("downloads.cdn.openwrt.org", "downloads.openwrt.org"):
        raise ValueError("unexpected SDK host")
    filename = Path(source.path).name
    if not re.fullmatch(r"openwrt-sdk-[-a-zA-Z0-9._+]+\.tar\.(xz|zst)", filename):
        raise ValueError("unexpected SDK filename")
    urls = list(dict.fromkeys((url, "https://downloads.openwrt.org" + source.path)))
    temp = Path(filename + ".part")
    # A closing connection can still have delivered a valid prefix of its
    # requested range. Advance the offset by exactly that many bytes.
    def part(begin, total):
        start = begin
        end = begin + block - 1
        if total is not None:
            end = min(end, total - 1)
        result = bytearray()
        failed = 0
        turn = 0
        while start <= end:
            before = start
            try:
                req = Request(urls[turn % len(urls)], headers={"Range": f"bytes={start}-{end}", "Accept-Encoding": "identity"})
                turn += 1
                with opener(req, timeout=85) as resp:
                    if resp.status != 206:
                        raise OSError(f"expected range, got {resp.status}")
                    m = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", resp.headers.get("Content-Range", ""))
                    if not m:
                        raise OSError("missing Content-Range")
                    lo, hi, size = map(int, m.groups())
                    if (total is not None and total != size) or not 0 < size < 2147483648:
                        raise OSError("archive size changed")
                    if lo != start or hi != min(size - 1, end):
                        raise OSError("incorrect range")
                    total, end = size, hi
                    while start <= end:
                        try:
                            chunk = resp.read(min(end-start+1, 65536))
                        except IncompleteRead as exc:
                            chunk = exc.partial
                        if not chunk or len(chunk) > end-start+1:
                            raise OSError("early EOF")
                        result.extend(chunk)
                        start += len(chunk)
            except (OSError, ValueError, IncompleteRead) as err:
                if start > before:
                    failed = 0
                    continue
                failed += 1
                if failed >= 12:
                    raise
                print(f"retry {failed} at {start}: {err}", flush=True)
                time.sleep(min(2**failed, 20))
        if len(result) != end - begin + 1:
            raise OSError("range length mismatch")
        return begin, result, total

    offset, initial, size = part(0, None)
    received = len(initial)
    print(f"{filename}: {received} / {size}", flush=True)
    with temp.open("wb") as output:
        output.write(initial)
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {pool.submit(part, pos, size) for pos in range(block, size, block)}
            for task in as_completed(futures):
                offset, data, _ = task.result()
                futures.remove(task)
                output.seek(offset)
                output.write(data)
                received += len(data)
                if received // (block * 8) != (received-len(data)) // (block*8) or received==size:
                    print(f"{filename}: {received} / {size}", flush=True)
    if received != size or temp.stat().st_size != size:
        raise OSError("archive length mismatch")
    os.replace(temp, filename)


if __name__ == "__main__":
    fetch(sys.argv[1])
