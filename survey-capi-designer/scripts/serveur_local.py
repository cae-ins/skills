"""Sert un dossier local à une page Survey Solutions Designer ouverte dans le navigateur.

    python -I serveur_local.py <dossier> [--port 8791] [--origine https://designer.mysurvey.solutions]

La page Designer charge ensuite la bibliothèque et les spécifications par
fetch('http://127.0.0.1:<port>/<fichier>'). Le serveur n'écoute que sur 127.0.0.1, ne sert que
des lectures (GET) et n'autorise que l'origine indiquée. L'arrêter quand la construction est finie.
"""
import argparse
import functools
import http.server

p = argparse.ArgumentParser()
p.add_argument("dossier")
p.add_argument("--port", type=int, default=8791)
p.add_argument("--origine", default="https://designer.mysurvey.solutions")
a = p.parse_args()


class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", a.origine)
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()


print(f"http://127.0.0.1:{a.port}/ -> {a.dossier} (origine autorisée : {a.origine})", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", a.port), functools.partial(H, directory=a.dossier)).serve_forever()
