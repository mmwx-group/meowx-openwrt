from contextlib import chdir
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from sdk_parts import fetch


class TransferTest(unittest.TestCase):
    @patch("sdk_parts.time.sleep")
    def test_short_read_retries_only_that_range(self, sleep):
        data = b"abcdefg"
        calls = []

        def serve(req, timeout):
            r = req.get_header("Range")
            calls.append(r)
            start, end = map(int, r[6:].split("-"))
            res = BytesIO(b"" if len(calls) == 2 else data[start:end+1])
            res.headers = {"Content-Range": f"bytes {start}-{end}/{len(data)}"}
            res.status = 206
            return res

        with TemporaryDirectory() as folder, chdir(folder):
            name = "openwrt-sdk-test.tar.zst"
            fetch("https://downloads.cdn.openwrt.org/" + name, serve, block=3, workers=1)
            self.assertEqual(calls, ["bytes=0-2", "bytes=3-5", "bytes=3-5", "bytes=6-6"])
            self.assertEqual(Path(name).read_bytes(), data)

    def test_reject_unexpected_paths(self):
        for url in ["https://example.org/openwrt-sdk-example.tar.zst",
                    "https://downloads.openwrt.org/sha256sums"]:
            with self.assertRaises(ValueError):
                fetch(url)



class ProgressTest(unittest.TestCase):
    @patch("sdk_parts.time.sleep")
    def test_keeps_received_bytes_across_short_reads(self, sleep):
        data = b"an example that gets cut every two bytes"
        def serve(req, timeout):
            start, end = map(int, req.get_header("Range")[6:].split("-"))
            high = min(end,len(data)-1)
            resp = BytesIO(data[start:min(start+2,high+1)])
            resp.status = 206
            resp.headers = {"Content-Range": f"bytes {start}-{high}/{len(data)}"}
            return resp
        with TemporaryDirectory() as folder, chdir(folder):
            name = "openwrt-sdk-test.tar.zst"
            fetch("https://downloads.cdn.openwrt.org/"+name,serve,block=8)
            self.assertEqual(Path(name).read_bytes(), data)


if __name__ == "__main__":
    unittest.main()
