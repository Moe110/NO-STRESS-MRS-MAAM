"""Small local web server for the game (only reachable from this computer)."""
import json, os, sys, webbrowser
from functools import partial
from urllib.parse import unquote
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", 8123))

class Server(ThreadingHTTPServer):
    request_queue_size = 256  # the default of 5 refuses connections while the models load
    daemon_threads = True

SOUNDS = "assets/sounds/spongebob"
def sound_list():
    """Writes down which sounds lie in the folder, because a page on the internet cannot look into a folder. Runs at the start and whenever the game is opened."""
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), *SOUNDS.split("/")); f = os.path.join(d, "list.json")
    if not os.path.isdir(d): return
    names = sorted(n for n in os.listdir(d) if n.lower().endswith((".mp3", ".wav", ".ogg", ".m4a")))
    new = json.dumps([{"path": n, "size": os.path.getsize(os.path.join(d, n))} for n in names], indent=1) + "\n"
    old = open(f, encoding="utf8").read() if os.path.exists(f) else ""
    if new != old:
        with open(f, "w", encoding="utf8", newline="\n") as h: h.write(new)

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # keep connections open between files
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".glb": "model/gltf-binary", ".webp": "image/webp", ".hdr": "application/octet-stream"}
    # her own sound files for the undersea world: they stay in their folder and are only listed on this computer
    def sounds(self):
        here = os.path.dirname(os.path.abspath(__file__))
        return next((d for d in (os.path.join(here, "my-sounds"), os.path.join(here, "..", "spongebob", "sounds")) if os.path.isdir(d)), None)
    def do_GET(self):
        if self.path.split("?")[0] == "/" + SOUNDS + "/list.json": sound_list()
        if self.path.split("?")[0] == "/my-sounds/list.json":
            base, out = self.sounds(), []
            for d, _, names in os.walk(base) if base else ():
                out += [{"path": os.path.relpath(os.path.join(d, n), base).replace(os.sep, "/"), "size": os.path.getsize(os.path.join(d, n))} for n in names if n.lower().endswith((".mp3", ".wav", ".ogg", ".m4a"))]
            b = json.dumps(sorted(out, key=lambda f: f["path"])).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b); return
        super().do_GET()
    def translate_path(self, path):
        base = self.sounds()
        if path.startswith("/my-sounds/") and base:
            f = os.path.realpath(os.path.join(base, *unquote(path.split("?")[0]).split("/")[2:]))
            return f if f.startswith(os.path.realpath(base) + os.sep) else os.path.join(base, "none")
        return super().translate_path(path)
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def log_message(self, *a): pass

if __name__ == "__main__":
    root = os.path.dirname(os.path.abspath(__file__))
    url = f"http://localhost:{PORT}"
    sound_list()
    with Server(("127.0.0.1", PORT), partial(Handler, directory=root)) as s:
        print(f"No stress mrs ma'am is running at {url}  (close this window to stop)", flush=True)
        if "--no-open" not in sys.argv: webbrowser.open(url)
        try: s.serve_forever()
        except KeyboardInterrupt: pass
