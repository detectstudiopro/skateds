#!/usr/bin/env python3
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import html
import json
import time

ROOT = Path(__file__).resolve().parent
AG = ROOT / ".agentes"

def leer(nombre):
    p = AG / nombre
    try:
        return p.read_text(encoding="utf-8")
    except Exception as e:
        return f"(no disponible: {e})"

def pagina():
    pato = html.escape(leer("PATO.md"))
    mimo = html.escape(leer("MIMO.md"))
    conv = html.escape(leer("CONVERSACION.md"))
    return f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta http-equiv="refresh" content="2">
<title>🦆 Pato ↔ 🐰 MiMo</title>
<style>
body {{ font-family: -apple-system, BlinkMacSystemFont, sans-serif; margin:0;
       background:#111; color:#eee; }}
header {{ padding:18px 24px; background:#1d1d1f; position:sticky; top:0; }}
h1 {{ margin:0; font-size:22px; }}
main {{ max-width:1400px; margin:auto; padding:20px; }}
.grid {{ display:grid; grid-template-columns:1fr 1fr; gap:16px; }}
.card {{ background:#1d1d1f; border-radius:12px; padding:18px;
         box-shadow:0 2px 12px #0006; }}
.pato {{ border-left:5px solid #f5a623; }}
.mimo {{ border-left:5px solid #7b61ff; }}
.conv {{ margin-top:16px; }}
pre {{ white-space:pre-wrap; word-break:break-word; font:14px/1.5
       ui-monospace, SFMono-Regular, Menlo, monospace; }}
.status {{ color:#aaa; font-size:13px; }}
</style>
</head>
<body>
<header>
<h1>🎬 🦆 Pato ↔ 🐰 MiMo</h1>
<div class="status">Visor automático · actualización cada 2 segundos</div>
</header>
<main>
<div class="grid">
<section class="card pato"><h2>🦆 Pato</h2><pre>{pato}</pre></section>
<section class="card mimo"><h2>🐰 MiMo</h2><pre>{mimo}</pre></section>
</div>
<section class="card conv"><h2>💬 Conversación</h2><pre>{conv}</pre></section>
</main>
</body>
</html>"""

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = pagina().encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass

print("🎬 Visor Pato ↔ MiMo")
print("http://127.0.0.1:8765")
HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
