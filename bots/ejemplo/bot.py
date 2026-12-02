"""Bot de ejemplo para Fronteras.

Arranque (lo hace el juego, dentro de esta carpeta):
    python bot.py PUERTO

El juego envía un POST a http://127.0.0.1:PUERTO/decidir con la situación de la
partida (ver REGLAS.md). El bot contesta con un JSON.

Estrategia de este bot, sencilla a propósito:
- Cartas (si la partida las tiene): cambia un trío en cuanto puede.
- Colocar: pone todos los refuerzos en el territorio propio que tiene al lado
  al enemigo más débil.
- Atacar: ataca si tiene al menos 2 ejércitos más que el defensor. Si no, para.
- Ocupar: si el territorio de origen ya no toca enemigos, mueve todo lo que
  puede. Si aún toca enemigos, mueve el mínimo.
- Maniobra: lleva los ejércitos del territorio interior más grande a la
  frontera más cercana.

Solo usa la librería estándar de Python. Cópialo y mejóralo.
"""
import json
import sys
from collections import deque
from http.server import BaseHTTPRequestHandler, HTTPServer

# El mapa (vecinos y continentes) llega una vez, en la fase "inicio".
MAPA = {}


# ---------- ayudas ----------

def mios(p):
    return [t for t, v in p["territorios"].items() if v["dueno"] == p["yo"]]


def ejercitos(p, t):
    return p["territorios"][t]["ejercitos"]


def vecinos(t):
    return MAPA["territorios"][t]["vecinos"]


def enemigos_al_lado(p, t):
    return [v for v in vecinos(t) if p["territorios"][v]["dueno"] != p["yo"]]


# ---------- una función por fase ----------

def cartas(p):
    # Solo llega esta fase si la partida tiene cartas y el bot puede cambiar un trío.
    # Trío válido: 3 iguales, 3 distintas, o cualquiera con un comodín.
    # Este bot cambia en cuanto puede. Esperar a que el cambio valga más es una idea para mejorarlo.
    from itertools import combinations
    for trio in combinations(p["cartas"]["mias"], 3):
        if "comodin" in trio or len(set(trio)) != 2:
            return {"cambiar": list(trio)}
    return {}


def colocar(p):
    frontera = [t for t in mios(p) if enemigos_al_lado(p, t)]
    if not frontera:
        return {}

    def debilidad(t):
        # Cuantos menos ejércitos tiene el enemigo más débil de al lado, mejor.
        mas_debil = min(ejercitos(p, v) for v in enemigos_al_lado(p, t))
        return (mas_debil, -ejercitos(p, t))

    mejor = min(frontera, key=debilidad)
    return {mejor: p["refuerzos_por_colocar"]}


def atacar(p):
    mejor, ventaja_mejor = None, 1
    for t in mios(p):
        for v in enemigos_al_lado(p, t):
            ventaja = ejercitos(p, t) - ejercitos(p, v)
            if ventaja > ventaja_mejor:
                mejor, ventaja_mejor = (t, v), ventaja
    if mejor is None:
        return {"parar": True}
    desde, hasta = mejor
    return {"desde": desde, "hasta": hasta, "dados": min(3, ejercitos(p, desde) - 1)}


def ocupar(p):
    if enemigos_al_lado(p, p["desde"]):
        return {"ejercitos": p["minimo"]}
    return {"ejercitos": p["maximo"]}


def maniobra(p):
    propios = set(mios(p))
    interiores = [t for t in propios if not enemigos_al_lado(p, t) and ejercitos(p, t) > 1]
    if not interiores:
        return {"nada": True}
    desde = max(interiores, key=lambda t: ejercitos(p, t))
    # Busca la frontera más cercana, pasando solo por territorios propios.
    vistos, cola = {desde}, deque([desde])
    while cola:
        t = cola.popleft()
        if enemigos_al_lado(p, t):
            return {"desde": desde, "hasta": t, "ejercitos": ejercitos(p, desde) - 1}
        for v in vecinos(t):
            if v in propios and v not in vistos:
                vistos.add(v)
                cola.append(v)
    return {"nada": True}


def decidir(p):
    fase = p["fase"]
    if fase == "inicio":
        MAPA.clear()
        MAPA.update(p["mapa"])
        return {}
    if fase == "cartas":
        return cartas(p)
    if fase == "colocar":
        return colocar(p)
    if fase == "atacar":
        return atacar(p)
    if fase == "ocupar":
        return ocupar(p)
    if fase == "maniobra":
        return maniobra(p)
    return {}  # "fin" y cualquier fase nueva


# ---------- servidor: no hace falta tocarlo ----------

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
        pass  # no escribe una línea por cada pregunta


if __name__ == "__main__":
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8001
    print(f"Bot escuchando en http://127.0.0.1:{puerto}/decidir")
    HTTPServer(("127.0.0.1", puerto), Manejador).serve_forever()
