"""Los dos tipos de jugador: un bot (programa aparte) o una persona (en la pantalla)."""
import json
import os
import queue
import socket
import subprocess
import sys
import threading
import time
import urllib.request

from motor import Fallo, Parada

AQUI = os.path.dirname(os.path.abspath(__file__))
REGISTROS = os.path.join(AQUI, "registros")


class BotNoArranca(Exception):
    pass


class JugadorBot:
    """Un bot. «destino» es la carpeta del bot o la dirección de un bot ya arrancado (http://...).

    Con una carpeta, el juego arranca el bot así, dentro de la carpeta:
        python bot.py PUERTO
    Si la carpeta tiene su propio entorno (.venv), usa el Python de ese entorno.
    Lo que el bot escribe con print() va a registros/bot-COLOR.log.
    """

    def __init__(self, destino, color, puerto, limite):
        self.color = color
        self.limite = limite
        self.proceso = None
        self.salida = None
        if destino.startswith("http://") or destino.startswith("https://"):
            self.url = destino.rstrip("/")
            self.nombre = destino
            return
        carpeta = destino if os.path.isabs(destino) else os.path.join(AQUI, destino)
        carpeta = os.path.normpath(carpeta)
        self.nombre = os.path.basename(carpeta)
        if not os.path.isfile(os.path.join(carpeta, "bot.py")):
            raise BotNoArranca(f"No encuentro bot.py en la carpeta {carpeta}")
        python = sys.executable
        for p in (os.path.join(carpeta, ".venv", "Scripts", "python.exe"),
                  os.path.join(carpeta, ".venv", "bin", "python")):
            if os.path.isfile(p):
                python = p
        os.makedirs(REGISTROS, exist_ok=True)
        self.salida = open(os.path.join(REGISTROS, f"bot-{color}.log"), "w", encoding="utf-8")
        entorno = dict(os.environ, PYTHONUNBUFFERED="1", PYTHONIOENCODING="utf-8")
        self.proceso = subprocess.Popen([python, "bot.py", str(puerto)], cwd=carpeta,
                                        stdout=self.salida, stderr=subprocess.STDOUT, env=entorno)
        self.url = f"http://127.0.0.1:{puerto}"
        self.esperar_puerto(puerto)

    def esperar_puerto(self, puerto, segundos=15):
        fin = time.time() + segundos
        while time.time() < fin:
            if self.proceso.poll() is not None:
                raise BotNoArranca(f"El bot {self.nombre} se ha cerrado al arrancar. "
                                   f"Mira registros/bot-{self.color}.log")
            try:
                with socket.create_connection(("127.0.0.1", puerto), timeout=0.2):
                    return
            except OSError:
                time.sleep(0.1)
        self.cerrar()
        raise BotNoArranca(f"El bot {self.nombre} no escucha en el puerto {puerto} después de {segundos} s")

    def preguntar(self, pregunta, limite):
        caja = {}
        datos = json.dumps(pregunta, ensure_ascii=False).encode("utf-8")

        def llamar():
            try:
                req = urllib.request.Request(self.url + "/decidir", data=datos,
                                             headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=limite + 1) as r:
                    caja["r"] = json.loads(r.read().decode("utf-8") or "{}")
            except Exception as e:  # noqa: BLE001 - cualquier error del bot es un fallo
                caja["e"] = e

        hilo = threading.Thread(target=llamar, daemon=True)
        hilo.start()
        hilo.join(limite)
        if hilo.is_alive():
            raise Fallo(f"pasó del tiempo ({limite} s)")
        if "e" in caja:
            raise Fallo(f"el bot no contesta bien: {caja['e']}")
        return caja["r"]

    def cerrar(self):
        if self.proceso and self.proceso.poll() is None:
            self.proceso.terminate()
            try:
                self.proceso.wait(3)
            except subprocess.TimeoutExpired:
                self.proceso.kill()
        if self.salida:
            self.salida.close()
            self.salida = None


class JugadorPersona:
    """Una persona que juega con el ratón en la pantalla del juego."""

    PARAR = object()

    def __init__(self, nombre, color, limite):
        self.nombre = nombre
        self.color = color
        self.limite = limite
        self.cola = queue.Queue()
        self.pendiente = None
        self.hasta = None

    def preguntar(self, pregunta, limite):
        if pregunta["fase"] in ("inicio", "fin"):
            return {}
        while not self.cola.empty():
            self.cola.get_nowait()
        self.pendiente = pregunta
        self.hasta = time.time() + limite
        try:
            r = self.cola.get(timeout=limite)
        except queue.Empty:
            raise Fallo(f"pasó del tiempo ({limite} s)") from None
        finally:
            self.pendiente = None
            self.hasta = None
        if r is self.PARAR:
            raise Parada()
        return r

    def responder(self, respuesta):
        self.cola.put(respuesta)

    def parar(self):
        self.cola.put(self.PARAR)

    def cerrar(self):
        pass
