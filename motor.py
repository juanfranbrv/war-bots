"""Motor de Fronteras: las reglas del juego (REGLAS.md), sin pantalla y sin red.

Una Partida recibe el mapa, los jugadores y los ajustes, y juega hasta el final.
Cada jugador es un objeto con:
    .color    "rojo", "azul", "negro" o "blanco"
    .nombre   texto para la pantalla
    .limite   segundos que tiene para cada decisión
    .preguntar(pregunta, limite) -> dict con la respuesta, o lanza Fallo
"""
import json
import random
import time
from collections import deque

COLORES = ["rojo", "azul", "negro", "blanco"]
SIMBOLOS = ["infanteria", "caballeria", "artilleria"]
COMODIN = "comodin"


def es_trio(cartas):
    """Tres cartas iguales, tres distintas, o cualquier trío con un comodín."""
    if len(cartas) != 3:
        return False
    if COMODIN in cartas:
        return True
    return len(set(cartas)) in (1, 3)


def trios_posibles(mano):
    """Todos los tríos distintos que se pueden cambiar con esta mano."""
    from itertools import combinations
    vistos = []
    for c in combinations(sorted(mano), 3):
        if es_trio(list(c)) and list(c) not in vistos:
            vistos.append(list(c))
    return vistos


class Fallo(Exception):
    """Un jugador pasó del tiempo o hizo una jugada ilegal. Su turno termina."""


class Parada(Exception):
    """Alguien paró la partida desde la pantalla."""


class Mapa:
    def __init__(self, ruta, bonus=None):
        with open(ruta, encoding="utf-8") as f:
            self.datos = json.load(f)
        d = self.datos
        self.territorios = list(d["territorios"])
        self.continente_de = {t: v["continente"] for t, v in d["territorios"].items()}
        self.continentes = {}
        for c, v in d["continentes"].items():
            self.continentes[c] = {
                "nombre": v["nombre"],
                "bonus": int((bonus or {}).get(c, v["bonus"])),
                "territorios": [t for t in self.territorios if self.continente_de[t] == c],
            }
        self.vecinos = {t: set() for t in self.territorios}
        for a, b in d["fronteras_tierra"] + d["pasos_por_mar"]:
            self.vecinos[a].add(b)
            self.vecinos[b].add(a)

    def para_bot(self):
        """El mapa tal como lo recibe el bot en la fase «inicio»."""
        return {
            "territorios": {
                t: {"continente": self.continente_de[t], "vecinos": sorted(self.vecinos[t])}
                for t in self.territorios
            },
            "continentes": self.continentes,
        }


class Partida:
    def __init__(self, mapa, jugadores, ajustes, semilla=None, avisar=None):
        self.mapa = mapa
        self.jugadores = list(jugadores)
        self.ajustes = ajustes
        self.semilla = semilla
        self.azar = random.Random(semilla)
        self.avisar_fuera = avisar
        self.dueno = {}
        self.ejercitos = {}
        self.ronda = 0
        self.turno_de = None
        self.fase = "preparación"
        self.eliminados = []
        self.ultimo_combate = None
        self.fallos = []
        self.tiempos = {j.color: [] for j in self.jugadores}
        self.resultado = None
        self.conquistas_turno = 0
        # Cartas (opcional). Solo se baraja si están activadas, para que las partidas
        # sin cartas sigan saliendo igual con la misma semilla.
        self.con_cartas = bool(ajustes.get("cartas"))
        self.manos = {j.color: [] for j in self.jugadores}
        self.mazo, self.descartes = [], []
        self.cambios_hechos = 0
        if self.con_cartas:
            self.mazo = [s for s in SIMBOLOS for _ in range(14)] + [COMODIN, COMODIN]
            self.azar.shuffle(self.mazo)

    # ---------- utilidades ----------

    def avisar(self, tipo, texto, **datos):
        if self.avisar_fuera:
            self.avisar_fuera(self, dict(tipo=tipo, texto=texto, **datos))

    def vivos(self):
        return [j for j in self.jugadores if j.color not in self.eliminados]

    def territorios_de(self, color):
        return [t for t in self.mapa.territorios if self.dueno[t] == color]

    def total_ejercitos(self, color):
        return sum(self.ejercitos[t] for t in self.territorios_de(color))

    def refuerzos(self, color):
        mios = set(self.territorios_de(color))
        n = max(3, len(mios) // 3)
        for c in self.mapa.continentes.values():
            if set(c["territorios"]) <= mios:
                n += c["bonus"]
        return n

    def pregunta(self, jugador, fase, **extra):
        p = {
            "fase": fase,
            "yo": jugador.color,
            "ronda": self.ronda,
            "territorios": {
                t: {"dueno": self.dueno[t], "ejercitos": self.ejercitos[t]}
                for t in self.mapa.territorios
            },
            "jugadores": [j.color for j in self.vivos()],
            "refuerzos_por_colocar": 0,
            "ultimo_combate": self.ultimo_combate,
            "tiempo_limite": jugador.limite,
        }
        if self.con_cartas:
            p["cartas"] = {
                "mias": list(self.manos[jugador.color]),
                "por_jugador": {c: len(m) for c, m in self.manos.items()},
                "valor_siguiente_cambio": self.valor_cambio(),
            }
        p.update(extra)
        return p

    # ---------- cartas ----------

    def valor_cambio(self):
        valores = [int(v) for v in self.ajustes.get("valores_cartas") or [4, 6, 8, 10, 12, 15]]
        n = self.cambios_hechos
        if n < len(valores):
            return valores[n]
        return valores[-1] + (n - len(valores) + 1) * int(self.ajustes.get("incremento_cartas", 5))

    def robar(self, color):
        if not self.mazo:
            self.mazo, self.descartes = self.descartes, []
            self.azar.shuffle(self.mazo)
        if self.mazo:
            self.manos[color].append(self.mazo.pop())

    def fase_cartas(self, j):
        """Pregunta si cambia cartas. Devuelve los ejércitos que gana con los cambios."""
        mano = self.manos[j.color]
        extra = 0
        while trios_posibles(mano):
            r = self.preguntar(j, "cartas")
            trio = r.get("cambiar")
            obligado = False
            if trio is None:
                if len(mano) < 5:
                    break
                trio, obligado = trios_posibles(mano)[0], True
            if not isinstance(trio, list) or not all(isinstance(c, str) for c in trio) or not es_trio(trio):
                raise Fallo("«cambiar» tiene que ser un trío válido: 3 iguales, 3 distintas o con comodín")
            resto = list(mano)
            for c in trio:
                if c not in resto:
                    raise Fallo(f"no tiene las cartas {trio}")
                resto.remove(c)
            valor = self.valor_cambio()
            self.cambios_hechos += 1
            mano[:] = resto
            self.descartes.extend(trio)
            extra += valor
            nombres = {"infanteria": "infantería", "caballeria": "caballería", "artilleria": "artillería", "comodin": "comodín"}
            self.avisar("cartas", f"{j.nombre} ({j.color}) cambia {', '.join(nombres.get(c, c) for c in trio)} por {valor} ejércitos"
                                  + (" (obligado: tenía 5 cartas o más)." if obligado else "."),
                        jugador=j.color, trio=trio, ejercitos=valor)
        return extra

    def preguntar(self, jugador, fase, **extra):
        self.fase = fase
        t0 = time.perf_counter()
        try:
            r = jugador.preguntar(self.pregunta(jugador, fase, **extra), jugador.limite)
        finally:
            self.tiempos[jugador.color].append(time.perf_counter() - t0)
        if not isinstance(r, dict):
            raise Fallo("la respuesta no es un objeto JSON {...}")
        return r

    def anotar_fallo(self, jugador, motivo):
        f = {"ronda": self.ronda, "jugador": jugador.color, "nombre": jugador.nombre,
             "fase": self.fase, "motivo": motivo}
        self.fallos.append(f)
        self.avisar("fallo", f"{jugador.nombre} ({jugador.color}) falla en «{self.fase}»: {motivo}. "
                             "Su turno termina.", **f)

    @staticmethod
    def entero(valor, nombre):
        if isinstance(valor, bool) or not isinstance(valor, int):
            raise Fallo(f"«{nombre}» tiene que ser un número entero")
        return valor

    # ---------- partida ----------

    def jugar(self):
        self.repartir()
        self.avisar("inicio", "Empieza la partida. Orden: " +
                    ", ".join(f"{j.nombre} ({j.color})" for j in self.jugadores))
        for j in self.jugadores:
            try:
                self.preguntar(j, "inicio", mapa=self.mapa.para_bot())
            except Fallo as e:
                self.anotar_fallo(j, str(e))

        # Ejércitos extra de la preparación.
        tabla = self.ajustes["ejercitos_iniciales"]
        total = int(tabla.get(str(len(self.jugadores)), tabla.get(len(self.jugadores), 30)))
        for j in self.jugadores:
            self.turno_de = j.color
            extra = max(0, total - len(self.territorios_de(j.color)))
            self.avisar("turno", f"Preparación: {j.nombre} coloca {extra} ejércitos.", jugador=j.color)
            try:
                self.colocar(j, extra)
            except Fallo as e:
                self.anotar_fallo(j, str(e))

        limite = int(self.ajustes["limite_rondas"])
        ganador = None
        while ganador is None and self.ronda < limite:
            self.ronda += 1
            for j in self.jugadores:
                if j.color in self.eliminados:
                    continue
                self.turno(j)
                if len(self.vivos()) == 1:
                    ganador = self.vivos()[0].color
                    break
        self.terminar(ganador)
        return self.resultado

    def repartir(self):
        ts = list(self.mapa.territorios)
        self.azar.shuffle(ts)
        self.azar.shuffle(self.jugadores)  # el orden de juego se sortea
        for i, t in enumerate(ts):
            self.dueno[t] = self.jugadores[i % len(self.jugadores)].color
            self.ejercitos[t] = 1

    def turno(self, j):
        self.turno_de = j.color
        self.ultimo_combate = None
        self.conquistas_turno = 0
        n = self.refuerzos(j.color)
        self.avisar("turno", f"Ronda {self.ronda}. Turno de {j.nombre} ({j.color}): recibe {n} ejércitos.",
                    jugador=j.color)
        try:
            if self.con_cartas:
                n += self.fase_cartas(j)
            self.colocar(j, n)
            if self.atacar(j):
                return
            self.maniobra(j)
        except Fallo as e:
            self.anotar_fallo(j, str(e))
        # Con cartas: quien conquistó algo en su turno roba una carta, aunque el turno acabe en fallo.
        if self.con_cartas and self.conquistas_turno:
            self.robar(j.color)

    def colocar(self, j, n):
        if n <= 0:
            return
        r = self.preguntar(j, "colocar", refuerzos_por_colocar=n)
        mios = set(self.territorios_de(j.color))
        suma = 0
        for t, v in r.items():
            if t not in mios:
                raise Fallo(f"no puede colocar en «{t}»: no es suyo")
            v = self.entero(v, t)
            if v < 0:
                raise Fallo(f"número negativo en «{t}»")
            suma += v
        if suma > n:
            raise Fallo(f"quiere colocar {suma} ejércitos y solo tiene {n}")
        for t, v in r.items():
            self.ejercitos[t] += v
        reparto = {t: v for t, v in r.items() if v}
        texto = ", ".join(f"{v} en {t}" for t, v in reparto.items()) or "nada"
        if suma < n:
            texto += f". Pierde {n - suma} sin colocar"
        self.avisar("colocar", f"{j.nombre} coloca: {texto}.", jugador=j.color, reparto=reparto)

    def atacar(self, j):
        """Devuelve True si el jugador ha ganado la partida."""
        while True:
            r = self.preguntar(j, "atacar")
            if r.get("parar") is True:
                return False
            desde, hasta = str(r.get("desde")), str(r.get("hasta"))
            if self.dueno.get(desde) != j.color:
                raise Fallo(f"«{desde}» no es un territorio suyo")
            if hasta not in self.mapa.vecinos[desde]:
                raise Fallo(f"«{hasta}» no es vecino de «{desde}»")
            if self.dueno[hasta] == j.color:
                raise Fallo(f"«{hasta}» ya es suyo")
            maximo = min(3, self.ejercitos[desde] - 1)
            if maximo < 1:
                raise Fallo(f"«{desde}» necesita 2 ejércitos o más para atacar")
            dados = self.entero(r.get("dados", maximo), "dados")
            if not 1 <= dados <= maximo:
                raise Fallo(f"con {self.ejercitos[desde]} ejércitos en «{desde}» puede tirar de 1 a {maximo} dados")
            if self.combate(j, desde, hasta, dados):
                return True

    def combate(self, j, desde, hasta, dados):
        defensor = self.dueno[hasta]
        da = sorted((self.azar.randint(1, 6) for _ in range(dados)), reverse=True)
        dd = sorted((self.azar.randint(1, 6) for _ in range(min(2, self.ejercitos[hasta]))), reverse=True)
        bajas_a = bajas_d = 0
        for a, d in zip(da, dd):
            if a > d:
                bajas_d += 1
            else:
                bajas_a += 1
        self.ejercitos[desde] -= bajas_a
        self.ejercitos[hasta] -= bajas_d
        self.ultimo_combate = {"desde": desde, "hasta": hasta, "dados_atacante": da, "dados_defensor": dd,
                               "bajas_atacante": bajas_a, "bajas_defensor": bajas_d}
        self.avisar("combate", f"{desde} ({j.color}) ataca a {hasta} ({defensor}): {da} contra {dd}. "
                               f"Bajas: atacante {bajas_a}, defensor {bajas_d}.",
                    jugador=j.color, **self.ultimo_combate)
        if self.ejercitos[hasta] > 0:
            return False

        # Conquista.
        self.dueno[hasta] = j.color
        self.conquistas_turno += 1
        minimo, maximo = dados, self.ejercitos[desde] - 1
        mover = minimo
        fallo = None
        if maximo > minimo:
            try:
                r = self.preguntar(j, "ocupar", desde=desde, hasta=hasta, minimo=minimo, maximo=maximo)
                n = self.entero(r.get("ejercitos"), "ejercitos")
                if not minimo <= n <= maximo:
                    raise Fallo(f"tiene que mover entre {minimo} y {maximo} ejércitos")
                mover = n
            except Fallo as e:
                fallo = e
        self.ejercitos[desde] -= mover
        self.ejercitos[hasta] = mover
        self.avisar("conquista", f"{j.nombre} ({j.color}) conquista {hasta} y mueve {mover} ejércitos.",
                    jugador=j.color, desde=desde, hasta=hasta, ejercitos=mover)
        if not self.territorios_de(defensor):
            self.eliminados.append(defensor)
            texto = f"{defensor} queda eliminado."
            if self.manos[defensor]:
                texto += f" Sus {len(self.manos[defensor])} cartas pasan a {j.color}."
                self.manos[j.color].extend(self.manos[defensor])
                self.manos[defensor] = []
            self.avisar("eliminado", texto, jugador=defensor)
        if fallo:
            raise fallo
        return len(self.vivos()) == 1

    def maniobra(self, j):
        r = self.preguntar(j, "maniobra")
        if r.get("nada") is True:
            return
        desde, hasta = str(r.get("desde")), str(r.get("hasta"))
        if self.dueno.get(desde) != j.color or self.dueno.get(hasta) != j.color or desde == hasta:
            raise Fallo("la maniobra tiene que ir de un territorio suyo a otro territorio suyo")
        n = self.entero(r.get("ejercitos"), "ejercitos")
        if not 1 <= n <= self.ejercitos[desde] - 1:
            raise Fallo(f"puede mover de 1 a {self.ejercitos[desde] - 1} ejércitos desde «{desde}»")
        if not self.hay_camino(j.color, desde, hasta):
            raise Fallo(f"no hay camino de territorios suyos de «{desde}» a «{hasta}»")
        self.ejercitos[desde] -= n
        self.ejercitos[hasta] += n
        self.avisar("maniobra", f"{j.nombre} ({j.color}) mueve {n} ejércitos de {desde} a {hasta}.",
                    jugador=j.color, desde=desde, hasta=hasta, ejercitos=n)

    def hay_camino(self, color, desde, hasta):
        vistos, cola = {desde}, deque([desde])
        while cola:
            t = cola.popleft()
            if t == hasta:
                return True
            for v in self.mapa.vecinos[t]:
                if v not in vistos and self.dueno[v] == color:
                    vistos.add(v)
                    cola.append(v)
        return False

    def terminar(self, ganador):
        territorios = {j.color: len(self.territorios_de(j.color)) for j in self.jugadores}
        ejercitos = {j.color: self.total_ejercitos(j.color) for j in self.jugadores}
        if ganador:
            motivo = "conquista"
        else:
            motivo = "límite de rondas"
            orden = sorted(self.vivos(), key=lambda j: (territorios[j.color], ejercitos[j.color]), reverse=True)
            a = orden[0]
            b = orden[1] if len(orden) > 1 else None
            if b and (territorios[a.color], ejercitos[a.color]) == (territorios[b.color], ejercitos[b.color]):
                motivo = "empate"
            else:
                ganador = a.color
        tiempos = {}
        for c, ts in self.tiempos.items():
            tiempos[c] = {"media": sum(ts) / len(ts) if ts else 0, "maximo": max(ts) if ts else 0,
                          "preguntas": len(ts)}
        self.resultado = {
            "ganador": ganador, "motivo": motivo, "rondas": self.ronda,
            "territorios": territorios, "ejercitos": ejercitos, "eliminados": list(self.eliminados),
            "fallos": self.fallos, "tiempos": tiempos, "semilla": self.semilla,
        }
        self.fase = "fin"
        nombres = {j.color: j.nombre for j in self.jugadores}
        if ganador:
            self.avisar("fin", f"Fin de la partida en la ronda {self.ronda}. Gana {nombres[ganador]} ({ganador}) "
                               f"por {motivo}.", resultado=self.resultado)
        else:
            self.avisar("fin", f"Fin de la partida en la ronda {self.ronda}. Empate.", resultado=self.resultado)
        for j in self.jugadores:
            try:
                self.preguntar(j, "fin", resultado=self.resultado)
            except Fallo:
                pass
