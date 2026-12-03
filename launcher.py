"""Open the browser after the local server actually starts."""
import threading
import time
import urllib.request
import webbrowser
import socket
import uvicorn
from app import app


def open_when_ready():
    for _ in range(100):
        try:
            with urllib.request.urlopen('http://127.0.0.1:8000/api/state', timeout=1) as response:
                if response.status == 200:
                    webbrowser.open('http://127.0.0.1:8000/')
                    return
        except OSError:
            time.sleep(.2)


if __name__ == '__main__':
    with socket.socket() as s:
        if s.connect_ex(('127.0.0.1', 8000)) == 0:
            raise SystemExit('Port 8000 is already in use. Close the other server first.')
    threading.Thread(target=open_when_ready, daemon=True).start()
    uvicorn.run(app, host='127.0.0.1', port=8000)
