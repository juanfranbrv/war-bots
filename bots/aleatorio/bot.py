"""Bot aleatorio para Fronteras: hace jugadas legales al azar.

Sirve de rival flojo para entrenar. Si tu bot no le gana casi siempre, algo falla.

Arranque (lo hace el juego, dentro de esta carpeta):
    python bot.py PUERTO
"""
import json
import random
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

MAPA = {}


def mios(p):
    return [t for t, v in p["territorios"].items() if v["dueno"] == p["yo"]]


def ejercitos(p, t):
    return p["territorios"][t]["ejercitos"]


def vecinos(t):
    return MAPA["territorios"][t]["vecinos"]


def decidir(p):
    fase = p["fase"]
    if fase == "inicio":
        MAPA.clear()
        MAPA.update(p["mapa"])
        return {}

    if fase == "cartas":
        from itertools import combinations
        trios = [list(t) for t in combinations(p["cartas"]["mias"], 3)
                 if "comodin" in t or len(set(t)) != 2]
        if trios and random.random() < 0.5:
            return {"cambiar": random.choice(trios)}
        return {}

    if fase == "colocar":
        reparto = {}
        propios = mios(p)
        for _ in range(p["refuerzos_por_colocar"]):
            t = random.choice(propios)
            reparto[t] = reparto.get(t, 0) + 1
        return reparto

    if fase == "atacar":
        if random.random() < 0.25:
            return {"parar": True}
        posibles = [(t, v) for t in mios(p) if ejercitos(p, t) > 1
                    for v in vecinos(t) if p["territorios"][v]["dueno"] != p["yo"]]
        if not posibles:
            return {"parar": True}
        desde, hasta = random.choice(posibles)
        return {"desde": desde, "hasta": hasta, "dados": random.randint(1, min(3, ejercitos(p, desde) - 1))}

    if fase == "ocupar":
        return {"ejercitos": random.randint(p["minimo"], p["maximo"])}

    if fase == "maniobra":
        # Solo mueve a un vecino propio, así siempre hay camino.
        posibles = [(t, v) for t in mios(p) if ejercitos(p, t) > 1
                    for v in vecinos(t) if p["territorios"][v]["dueno"] == p["yo"]]
        if not posibles or random.random() < 0.5:
            return {"nada": True}
        desde, hasta = random.choice(posibles)
        return {"desde": desde, "hasta": hasta, "ejercitos": random.randint(1, ejercitos(p, desde) - 1)}

    return {}


class Manejador(BaseHTTPRequestHandler):
    def do_POST(self):
        largo = int(self.headers.get("Content-Length", 0))
        pregunta = json.loads(self.rfile.read(largo).decode("utf-8"))
        respuesta = json.dumps(decidir(pregunta), ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(respuesta)))
        self.end_headers()
        self.wfile.write(respuesta)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8001
    print(f"Bot escuchando en http://127.0.0.1:{puerto}/decidir")
    HTTPServer(("127.0.0.1", puerto), Manejador).serve_forever()
