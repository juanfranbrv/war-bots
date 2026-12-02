"""Fronteras: el árbitro del juego.

Con pantalla (abre http://localhost:8000 en el navegador):
    python fronteras.py

Sin pantalla, muchas partidas seguidas y lo más rápido posible:
    python fronteras.py --sin-pantalla --partidas 100 bots/ejemplo bots/aleatorio

Opciones sin pantalla:
    --partidas N     número de partidas (por defecto, el de los ajustes)
    --semilla N      semilla de los dados; la partida i usa N + i
    --cartas         juega con cartas aunque ajustes.json no las tenga
    sin carpetas     usa los jugadores de ajustes.json

Los ajustes se guardan en ajustes.json. Se cambian desde la pantalla o a mano.
"""
import argparse
import json
import os
import random
import sys
import threading
import time
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from jugadores import REGISTROS, BotNoArranca, JugadorBot, JugadorPersona
from motor import COLORES, Mapa, Parada, Partida

AQUI = os.path.dirname(os.path.abspath(__file__))
FICHERO_AJUSTES = os.path.join(AQUI, "ajustes.json")
WEB = os.path.join(AQUI, "web")

AJUSTES_POR_DEFECTO = {
    "jugadores": [
        {"tipo": "bot", "destino": "bots/ejemplo", "nombre": ""},
        {"tipo": "bot", "destino": "bots/aleatorio", "nombre": ""},
        {"tipo": "nadie", "destino": "", "nombre": ""},
        {"tipo": "nadie", "destino": "", "nombre": ""},
    ],
    "tiempo_bot": 2,
    "tiempo_persona": 60,
    "ejercitos_iniciales": {"2": 40, "3": 35, "4": 30},
    "bonus": {},
    "limite_rondas": 100,
    "cartas": False,
    "valores_cartas": [4, 6, 8, 10, 12, 15],
    "incremento_cartas": 5,
    "velocidad": "normal",
    "partidas": 20,
    "semilla": None,
    "mapa": "mapa.json",
    "primer_puerto_bots": 8001,
}

# Segundos de espera después de cada cambio en el mapa, según la velocidad.
ESPERA = {"lenta": 1.5, "normal": 0.6, "rápida": 0.12, "sin pantalla": 0}


def cargar_ajustes():
    a = json.loads(json.dumps(AJUSTES_POR_DEFECTO))
    if os.path.isfile(FICHERO_AJUSTES):
        with open(FICHERO_AJUSTES, encoding="utf-8") as f:
            a.update(json.load(f))
    return a


def guardar_ajustes(a):
    with open(FICHERO_AJUSTES, "w", encoding="utf-8") as f:
        json.dump(a, f, ensure_ascii=False, indent=2)


def ruta_mapa(a):
    return a["mapa"] if os.path.isabs(a["mapa"]) else os.path.join(AQUI, a["mapa"])


def crear_jugadores(a, filas, permitir_personas=True):
    """Crea los jugadores (y arranca los bots). filas: lista de {tipo, destino, nombre}."""
    filas = [f for f in filas if f.get("tipo") in ("bot", "persona")]
    if not 2 <= len(filas) <= 4:
        raise ValueError("Hacen falta de 2 a 4 jugadores.")
    jugadores = []
    puerto = int(a.get("primer_puerto_bots", 8001))
    try:
        for color, f in zip(COLORES, filas):
            if f["tipo"] == "persona":
                if not permitir_personas:
                    raise ValueError("Sin pantalla no puede jugar una persona.")
                j = JugadorPersona(f.get("nombre") or "Persona", color, float(a["tiempo_persona"]))
            else:
                if not f.get("destino"):
                    raise ValueError(f"Falta la carpeta del bot {color}.")
                j = JugadorBot(f["destino"], color, puerto, float(a["tiempo_bot"]))
                puerto += 1
                if f.get("nombre"):
                    j.nombre = f["nombre"]
            jugadores.append(j)
    except Exception:
        for j in jugadores:
            j.cerrar()
        raise
    # Dos bots iguales: se distinguen por el color.
    nombres = [j.nombre for j in jugadores]
    for j in jugadores:
        if nombres.count(j.nombre) > 1:
            j.nombre = f"{j.nombre}-{j.color}"
    return jugadores


def semilla_de(a, i):
    s = a.get("semilla")
    if s in (None, ""):
        return random.randrange(1_000_000_000)
    return int(s) + i


def guardar_fallos(resultados):
    fallos = [dict(partida=i + 1, **f) for i, r in enumerate(resultados) for f in r["fallos"]]
    if not fallos:
        return None
    os.makedirs(REGISTROS, exist_ok=True)
    ruta = os.path.join(REGISTROS, datetime.now().strftime("fallos-%Y%m%d-%H%M%S.txt"))
    with open(ruta, "w", encoding="utf-8") as f:
        for x in fallos:
            f.write(f"Partida {x['partida']}, ronda {x['ronda']}, {x['nombre']} ({x['jugador']}), "
                    f"fase «{x['fase']}»: {x['motivo']}\n")
    return ruta


def resumen(jugadores, resultados):
    """Tabla con victorias, empates, fallos y tiempos de cada jugador."""
    filas = []
    for j in jugadores:
        c = j.color
        ts = [r["tiempos"][c] for r in resultados if c in r["tiempos"]]
        n = sum(t["preguntas"] for t in ts)
        filas.append({
            "color": c, "nombre": j.nombre,
            "victorias": sum(1 for r in resultados if r["ganador"] == c),
            "empates": sum(1 for r in resultados if r["ganador"] is None),
            "fallos": sum(1 for r in resultados for f in r["fallos"] if f["jugador"] == c),
            "tiempo_medio": (sum(t["media"] * t["preguntas"] for t in ts) / n) if n else 0,
            "tiempo_maximo": max((t["maximo"] for t in ts), default=0),
        })
    return filas


# ---------------------------------------------------------------- sin pantalla

def sin_pantalla(args):
    a = cargar_ajustes()
    if args.semilla is not None:
        a["semilla"] = args.semilla
    if args.cartas:
        a["cartas"] = True
    filas = ([{"tipo": "bot", "destino": d, "nombre": ""} for d in args.bots]
             if args.bots else a["jugadores"])
    n = args.partidas or int(a["partidas"])
    mapa = Mapa(ruta_mapa(a), a.get("bonus"))
    jugadores = crear_jugadores(a, filas, permitir_personas=False)
    resultados = []
    t0 = time.time()
    try:
        for i in range(n):
            p = Partida(mapa, jugadores, a, semilla=semilla_de(a, i))
            r = p.jugar()
            resultados.append(r)
            quien = next((j.nombre for j in jugadores if j.color == r["ganador"]), "empate")
            print(f"Partida {i + 1:>4}/{n}: {quien:<20} rondas {r['rondas']:>3}  semilla {r['semilla']}",
                  flush=True)
    finally:
        for j in jugadores:
            j.cerrar()
    print()
    print(f"{n} partidas en {time.time() - t0:.0f} s. "
          f"Rondas de media: {sum(r['rondas'] for r in resultados) / max(1, n):.0f}")
    print(f"{'Jugador':<22}{'Victorias':>10}{'Empates':>9}{'Fallos':>8}{'T. medio':>10}{'T. máx':>9}")
    for f in resumen(jugadores, resultados):
        print(f"{f['nombre']:<22}{f['victorias']:>10}{f['empates']:>9}{f['fallos']:>8}"
              f"{f['tiempo_medio'] * 1000:>8.0f}ms{f['tiempo_maximo'] * 1000:>7.0f}ms")
    ruta = guardar_fallos(resultados)
    if ruta:
        print(f"\nRegistro de fallos: {ruta}")


# ---------------------------------------------------------------- con pantalla

class Arena:
    """La partida que se ve en la pantalla. Corre en un hilo aparte."""

    def __init__(self):
        self.cerrojo = threading.Lock()
        self.hilo = None
        self.partida = None
        self.jugadores = []
        self.registro = []
        self.evento = None
        self.resultados = []
        self.parar_ya = False
        self.pausa = False
        self.velocidad = "normal"
        self.error = None
        self.estado_texto = "Lista para empezar."

    def en_marcha(self):
        return self.hilo is not None and self.hilo.is_alive()

    def empezar(self):
        if self.en_marcha():
            raise ValueError("Ya hay una partida en marcha.")
        a = cargar_ajustes()
        self.velocidad = a.get("velocidad", "normal")
        self.parar_ya = False
        self.pausa = False
        self.error = None
        self.registro = []
        self.resultados = []
        self.partida = None
        self.evento = None
        self.hilo = threading.Thread(target=self.correr, args=(a,), daemon=True)
        self.hilo.start()

    def correr(self, a):
        try:
            self.estado_texto = "Arrancando los bots..."
            mapa = Mapa(ruta_mapa(a), a.get("bonus"))
            self.jugadores = crear_jugadores(a, a["jugadores"])
            n = int(a["partidas"]) if self.velocidad == "sin pantalla" else 1
            try:
                for i in range(n):
                    if self.parar_ya:
                        break
                    self.estado_texto = f"Partida {i + 1} de {n}" if n > 1 else "Partida en marcha"
                    self.partida = Partida(mapa, self.jugadores, a, semilla=semilla_de(a, i), avisar=self.observar)
                    self.resultados.append(self.partida.jugar())
                self.estado_texto = "Terminado."
                guardar_fallos(self.resultados)
            finally:
                for j in self.jugadores:
                    j.cerrar()
        except Parada:
            self.estado_texto = "Parada."
        except (BotNoArranca, ValueError) as e:
            self.error = str(e)
            self.estado_texto = "No se pudo empezar."
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            self.error = f"Error inesperado: {e}"
            self.estado_texto = "Error."

    def observar(self, partida, evento):
        """El motor llama aquí en cada cambio. Aquí se frena el juego para que se vea."""
        if self.parar_ya:
            raise Parada()
        with self.cerrojo:
            self.evento = evento
            if self.velocidad != "sin pantalla" or evento["tipo"] in ("fin", "fallo"):
                self.registro.append(evento["texto"])
                del self.registro[:-300]
        espera = ESPERA.get(self.velocidad, 0.6)
        if evento["tipo"] in ("colocar", "combate", "conquista", "maniobra", "turno", "cartas") and espera:
            time.sleep(espera if evento["tipo"] != "turno" else espera / 2)
        while self.pausa and not self.parar_ya:
            time.sleep(0.1)
        if self.parar_ya:
            raise Parada()

    def parar(self):
        self.parar_ya = True
        for j in self.jugadores:
            if isinstance(j, JugadorPersona):
                j.parar()

    def estado(self):
        p = self.partida
        datos = {
            "en_marcha": self.en_marcha(), "pausa": self.pausa, "velocidad": self.velocidad,
            "texto": self.estado_texto, "error": self.error,
            "registro": self.registro[-120:], "evento": self.evento,
            "partidas_jugadas": len(self.resultados),
            "resumen": resumen(self.jugadores, self.resultados) if self.resultados else [],
        }
        if not p or not p.dueno:
            datos["partida"] = None
            return datos
        jugadores = []
        for j in p.jugadores:
            info = {"color": j.color, "nombre": j.nombre,
                    "tipo": "persona" if isinstance(j, JugadorPersona) else "bot",
                    "territorios": len(p.territorios_de(j.color)), "ejercitos": p.total_ejercitos(j.color),
                    "eliminado": j.color in p.eliminados,
                    "fallos": sum(1 for f in p.fallos if f["jugador"] == j.color),
                    "cartas": len(p.manos[j.color])}
            if isinstance(j, JugadorPersona) and j.pendiente:
                info["pregunta"] = {k: v for k, v in j.pendiente.items() if k not in ("territorios", "mapa")}
                info["quedan"] = max(0, j.hasta - time.time()) if j.hasta else None
            jugadores.append(info)
        datos["partida"] = {
            "ronda": p.ronda, "turno_de": p.turno_de, "fase": p.fase,
            "territorios": {t: {"dueno": p.dueno[t], "ejercitos": p.ejercitos[t]} for t in p.mapa.territorios},
            "jugadores": jugadores, "resultado": p.resultado,
            "con_cartas": p.con_cartas, "valor_siguiente_cambio": p.valor_cambio() if p.con_cartas else None,
        }
        return datos

    def responder(self, color, respuesta):
        for j in self.jugadores:
            if j.color == color and isinstance(j, JugadorPersona) and j.pendiente:
                j.responder(respuesta)
                return
        raise ValueError("Ahora no hay ninguna pregunta para ese jugador.")


ARENA = Arena()
TIPOS = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".png": "image/png", ".json": "application/json"}


class Manejador(BaseHTTPRequestHandler):
    def enviar(self, codigo, cuerpo, tipo="application/json"):
        if not isinstance(cuerpo, bytes):
            cuerpo = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(cuerpo)

    def fichero(self, ruta):
        with open(ruta, "rb") as f:
            self.enviar(200, f.read(), TIPOS.get(os.path.splitext(ruta)[1], "application/octet-stream"))

    def do_GET(self):
        camino = self.path.split("?")[0]
        if camino == "/":
            return self.fichero(os.path.join(WEB, "index.html"))
        if camino in ("/app.js", "/efectos.js", "/estilo.css"):
            return self.fichero(os.path.join(WEB, camino[1:]))
        a = cargar_ajustes()
        if camino == "/mapa.png":
            mapa = Mapa(ruta_mapa(a))
            return self.fichero(os.path.join(os.path.dirname(ruta_mapa(a)), mapa.datos["pantalla"]["imagen"]))
        if camino == "/api/mapa":
            mapa = Mapa(ruta_mapa(a), a.get("bonus"))
            return self.enviar(200, dict(mapa.para_bot(), pantalla=mapa.datos["pantalla"],
                                         bonus_del_mapa={c: v["bonus"] for c, v in mapa.datos["continentes"].items()}))
        if camino == "/api/estado":
            return self.enviar(200, ARENA.estado())
        if camino == "/api/ajustes":
            return self.enviar(200, a)
        self.enviar(404, {"error": "no existe"})

    def do_POST(self):
        largo = int(self.headers.get("Content-Length", 0))
        try:
            datos = json.loads(self.rfile.read(largo).decode("utf-8") or "{}")
            camino = self.path
            if camino == "/api/ajustes":
                a = cargar_ajustes()
                a.update(datos)
                guardar_ajustes(a)
            elif camino == "/api/empezar":
                ARENA.empezar()
            elif camino == "/api/parar":
                ARENA.parar()
            elif camino == "/api/pausa":
                ARENA.pausa = not ARENA.pausa
            elif camino == "/api/velocidad":
                if datos.get("velocidad") in ESPERA and datos["velocidad"] != "sin pantalla":
                    ARENA.velocidad = datos["velocidad"]
            elif camino == "/api/responder":
                ARENA.responder(datos["color"], datos["respuesta"])
            else:
                return self.enviar(404, {"error": "no existe"})
            self.enviar(200, {"ok": True})
        except (ValueError, KeyError) as e:
            self.enviar(400, {"error": str(e)})

    def log_message(self, *args):
        pass


def con_pantalla(args):
    servidor = ThreadingHTTPServer(("127.0.0.1", args.puerto), Manejador)
    print(f"Fronteras: abre http://localhost:{args.puerto} en el navegador. Ctrl+C para cerrar.")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        ARENA.parar()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Fronteras: el árbitro del juego.")
    ap.add_argument("bots", nargs="*", help="carpetas de los bots (solo sin pantalla)")
    ap.add_argument("--sin-pantalla", action="store_true", help="juega sin dibujar, lo más rápido posible")
    ap.add_argument("--partidas", type=int, help="número de partidas sin pantalla")
    ap.add_argument("--semilla", type=int, help="semilla de los dados")
    ap.add_argument("--cartas", action="store_true", help="juega con cartas aunque los ajustes no las tengan")
    ap.add_argument("--puerto", type=int, default=8000, help="puerto de la pantalla (8000)")
    args = ap.parse_args()
    if args.sin_pantalla:
        try:
            sin_pantalla(args)
        except (BotNoArranca, ValueError) as e:
            sys.exit(f"Error: {e}")
    else:
        con_pantalla(args)
