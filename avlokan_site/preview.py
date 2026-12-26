"""Look at a local build with its audio, before anything is published.

    AVLOKAN_MEDIA_BASE=http://127.0.0.1:8798 python3 -m avlokan_site.build --drafts --out work/site-preview
    python3 -m avlokan_site.preview --dir work/site-preview

Serves the built pages, and /audio/<id>.m4a from the light copies on this drive, with the byte ranges a
player needs in order to seek. Loopback only; it serves nothing else and changes nothing.
"""
from __future__ import annotations

import argparse
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIGHT = ROOT / "work" / "media-light"


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        hit = re.fullmatch(r"/audio/(\d+\.m4a)", self.path.split("?")[0])
        if not hit:
            return super().do_GET()
        path = LIGHT / hit.group(1)
        if not path.is_file():
            return self.send_error(404)
        size = path.stat().st_size
        a, b, code = 0, size - 1, 200
        r = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if r and (r[1] or r[2]):
            code = 206
            if r[1]:
                a, b = int(r[1]), min(int(r[2] or b), b)
            else:
                a = max(0, size - int(r[2]))
            if a > b:
                return self.send_error(416)
        self.send_response(code)
        self.send_header("Content-Type", "audio/mp4")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(b - a + 1))
        if code == 206:
            self.send_header("Content-Range", f"bytes {a}-{b}/{size}")
        self.end_headers()
        left = b - a + 1
        try:
            with path.open("rb") as f:
                f.seek(a)
                while left > 0:
                    chunk = f.read(min(1 << 16, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass                                    # the player stopped reading: normal when seeking


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dir", default=str(ROOT / "work" / "site-preview"))
    ap.add_argument("--port", type=int, default=8798)
    a = ap.parse_args()
    ThreadingHTTPServer(("127.0.0.1", a.port), partial(Handler, directory=a.dir)).serve_forever()


if __name__ == "__main__":
    main()
