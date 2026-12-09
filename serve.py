# Local server for "Play on this computer.bat": like python -m http.server,
# but tells the browser never to cache, so you always get the latest files.
import http.server, functools, os, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f'Serving on http://localhost:{port}  (close this window to stop)')
http.server.ThreadingHTTPServer(('', port), NoCache).serve_forever()
