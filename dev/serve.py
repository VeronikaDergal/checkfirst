"""Local preview only. Puts the story into the pages, as dev/build.py does for GitHub Pages."""
import http.server, pathlib, re
SITE = pathlib.Path(__file__).resolve().parent.parent / "site"
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(SITE), **k)
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()
    def do_GET(self):
        p = self.path.split("?")[0]; p = "/index.html" if p == "/" else p
        if p not in ("/index.html", "/text.html"): return super().do_GET()
        story = re.search(r'<article id="story">.*</article>', (SITE / "content.html").read_text(), re.S).group(0)
        body = re.sub(r"<p:include[^>]*></p:include>", lambda m: story, (SITE / p[1:]).read_text()).encode()
        self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
http.server.ThreadingHTTPServer(("127.0.0.1", 3018), H).serve_forever()
