"""Small local web server for the game (only reachable from this computer)."""
import os, sys, webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", 8123))

class Server(ThreadingHTTPServer):
    request_queue_size = 256  # the default of 5 refuses connections while the models load
    daemon_threads = True

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # keep connections open between files
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".glb": "model/gltf-binary", ".webp": "image/webp", ".hdr": "application/octet-stream"}
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def log_message(self, *a): pass

if __name__ == "__main__":
    root = os.path.dirname(os.path.abspath(__file__))
    url = f"http://localhost:{PORT}"
    with Server(("127.0.0.1", PORT), partial(Handler, directory=root)) as s:
        print(f"No stress mrs ma'am is running at {url}  (close this window to stop)", flush=True)
        if "--no-open" not in sys.argv: webbrowser.open(url)
        try: s.serve_forever()
        except KeyboardInterrupt: pass
