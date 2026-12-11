# Local server for "Play on this computer.bat". Like python -m http.server, but:
#  - tells the browser never to keep old copies, so you always get the latest files
#  - if port 8000 is taken (say, a window left open from before), it moves to the next free one
#    instead of quietly leaving you on whatever is already running there
#  - opens the game in your browser only once it's actually ready
import http.server, os, sys, webbrowser, threading
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):                     # keep the window quiet
        pass

class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = False                     # on Windows, reuse would let two servers share a port

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
for p in range(port, port + 20):
    try:
        srv = Server(('127.0.0.1', p), NoCache); break
    except OSError:
        continue
else:
    sys.exit(f'No free port between {port} and {port + 19}.')

import re
try: ver = re.search(r"VERSION\s*=\s*'wordy-(\d+)'", open('sw.js').read()).group(1)
except Exception: ver = '?'
url = f'http://localhost:{p}/'
print(f'Some Like It Wordy, version {ver}, is running at {url}')
print('Close this window to stop.')
threading.Timer(0.3, lambda: webbrowser.open(url)).start()
try:
    srv.serve_forever()
except KeyboardInterrupt:
    pass
