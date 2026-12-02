# Fronteras: reglas del juego

Fronteras es un juego de conquista para 2, 3 o 4 jugadores. Cada jugador es un bot o una persona. Gana quien conquista el mundo entero, o quien tiene más territorios cuando se acaba el tiempo.

Todos los números de estas reglas marcados con ⚙️ se cambian en los ajustes del juego.

## 1. El mapa

- 40 territorios repartidos en 6 continentes. El mapa está en `mapa.json`.
- Dos territorios son vecinos si comparten frontera por tierra o si los une un paso por mar.
- Solo se puede atacar a un territorio vecino.

| Continente | Territorios | Bonus ⚙️ |
|---|---|---|
| Norteamérica | 7 | +4 |
| Sudamérica | 6 | +3 |
| Europa | 8 | +6 |
| África | 7 | +4 |
| Asia | 9 | +5 |
| Oceanía | 3 | +2 |

El bonus de un continente es el número de territorios por los que se puede entrar en él desde fuera. Cuantas más entradas, más difícil es defenderlo y más ejércitos da.

## 2. Preparación

1. El juego reparte los 40 territorios al azar y a partes iguales. Si no salen exactos, los primeros jugadores reciben uno más.
2. El juego pone 1 ejército en cada territorio.
3. Cada jugador recibe ejércitos extra para colocar en sus territorios ⚙️:

| Jugadores | Ejércitos totales por jugador |
|---|---|
| 2 | 40 |
| 3 | 35 |
| 4 | 30 |

4. El orden de juego se sortea.

## 3. El turno

Cada turno tiene tres fases, siempre en este orden.

### Fase 1: refuerzos

El jugador recibe ejércitos nuevos:

- Territorios que tiene, divididos entre 3, sin decimales. Como mínimo, 3.
- Más el bonus de cada continente que tiene entero.

Ejemplo: Ana tiene 14 territorios y toda Sudamérica. Recibe 14 ÷ 3 = 4, más 3 de Sudamérica. Total: 7 ejércitos.

El jugador coloca todos los refuerzos en sus territorios, como quiera.

### Fase 2: ataques

El jugador puede atacar tantas veces como quiera, o ninguna.

1. Elige un territorio suyo con 2 ejércitos o más y un territorio vecino de otro jugador.
2. El atacante tira hasta 3 dados. Necesita un ejército más que dados: con 3 ejércitos tira 2 dados como máximo.
3. El defensor tira 1 dado si tiene 1 ejército, y 2 dados si tiene 2 o más.
4. Se ordenan los dados de cada lado de mayor a menor. Se compara el dado mayor del atacante con el mayor del defensor. Después, si los dos tiraron 2 dados o más, el segundo con el segundo.
5. En cada comparación, el dado más bajo pierde un ejército. **Si hay empate, pierde el atacante.**
6. Si el defensor se queda sin ejércitos, el atacante conquista el territorio. Mueve a él al menos tantos ejércitos como dados tiró en el último ataque. Siempre deja 1 ejército en el territorio de origen.

Ejemplo: Luis ataca con 3 dados y saca 6, 4 y 2. Ana defiende con 2 dados y saca 5 y 4. El 6 gana al 5: Ana pierde 1. El 4 empata con el 4: Luis pierde 1.

### Fase 3: maniobra

El jugador puede hacer un solo movimiento de ejércitos, o ninguno. Mueve ejércitos de un territorio suyo a otro territorio suyo, si hay un camino entre los dos que solo pasa por territorios suyos. Siempre deja 1 ejército en el territorio de origen.

## 4. Fin de la partida

- Un jugador sin territorios queda eliminado.
- Gana el primer jugador que tiene los 40 territorios.
- Si se llega a 100 rondas ⚙️, gana quien tiene más territorios. Si hay empate, gana quien tiene más ejércitos. Si sigue el empate, la partida es un empate.

Una ronda es un turno de cada jugador.

## 5. Tiempo y jugadas ilegales

- Un bot tiene 2 segundos ⚙️ para cada decisión. Una persona tiene 60 segundos ⚙️.
- Si un jugador pasa del tiempo, su turno termina en ese momento. Lo que ya hizo en ese turno cuenta. Los refuerzos que no colocó se pierden.
- Una jugada ilegal cuenta igual que pasar del tiempo: el turno termina.
- El juego guarda un registro de cada fallo para que el alumno vea qué pasó.

## 6. Los dados

Los dados son al azar. Para repetir una partida igual, se puede fijar una semilla ⚙️. Con la misma semilla y las mismas jugadas, salen los mismos dados.

## 7. Cartas (opcional ⚙️)

Las cartas vienen desactivadas. Se activan en los ajustes. Sirven para premiar al que ataca: sin cartas, esperar no cuesta nada.

- Hay 44 cartas: 14 de infantería, 14 de caballería, 14 de artillería y 2 comodines.
- Quien conquista al menos un territorio en su turno roba una carta al final del turno.
- Al empezar su turno, antes de colocar, el jugador puede cambiar un trío por ejércitos extra. Un trío son 3 cartas iguales, 3 distintas, o cualquier trío con un comodín.
- Cada cambio de la partida vale más que el anterior: 4, 6, 8, 10, 12, 15 ⚙️, y después 5 más cada vez ⚙️.
- Con 5 cartas o más, el cambio es obligatorio. Si el jugador no cambia, el juego cambia un trío por él.
- Quien elimina a un jugador se queda con sus cartas.

## 8. Ajustes ⚙️

| Ajuste | Valor por defecto |
|---|---|
| Número de jugadores | 2 a 4 |
| Tipo de cada jugador | bot (carpeta del bot) o persona |
| Tiempo por decisión de un bot | 2 s |
| Tiempo por decisión de una persona | 60 s |
| Ejércitos iniciales | 40 / 35 / 30 |
| Bonus de cada continente | según la tabla del mapa |
| Límite de rondas | 100 |
| Cartas | no. Si sí: 4, 6, 8, 10, 12, 15 y después +5 |
| Velocidad de la pantalla | normal, rápida o sin pantalla |
| Semilla de los dados | al azar |
| Fichero del mapa | `mapa.json` |

Con «sin pantalla», el juego no dibuja nada y juega lo más rápido posible. Sirve para entrenar con cientos de partidas.

## 9. Arrancar el juego

Hace falta Python 3.8 o más nuevo. El juego solo usa la librería estándar.

```
python fronteras.py
```

Abre `http://localhost:8000` en el navegador. Arriba están **Empezar**, **Pausa**, **Parar**, la velocidad y los **⚙️ Ajustes**. Los ajustes se guardan en `ajustes.json`.

Una persona juega con el ratón. Clic en un territorio para elegirlo. Al colocar, clic suma 1 y clic derecho resta 1.

---

# Cómo se programa un bot

El bot es una carpeta con un programa pequeño. El juego arranca el bot, le hace preguntas y el bot contesta. El bot no ve la pantalla: recibe todo en cada pregunta.

## Dónde corre el bot

- **Para entrenar**, el bot corre en el ordenador del alumno, con su copia del juego.
- **En el torneo**, el alumno entrega la carpeta del bot y el bot corre en el ordenador neutral. El alumno no puede tocar ese ordenador durante el torneo. Así nadie puede ayudar al bot ni cambiarlo a mitad de partida.

La carpeta del bot tiene:

- `bot.py`: el programa. El juego lo arranca dentro de la carpeta con `python bot.py PUERTO`. El bot escucha en `http://127.0.0.1:PUERTO`.
- `requirements.txt`: las librerías que necesita.
- `claves.env`: las claves de Jev y de los modelos gratuitos que usa, si usa alguno.
- `.venv` (opcional): si la carpeta tiene su propio entorno de Python, el juego usa ese Python.

El punto de partida es `bots/ejemplo`: cópialo con otro nombre y cámbialo. `bots/aleatorio` es un rival flojo que juega al azar.

Lo que el bot escribe con `print()` va a `registros/bot-COLOR.log`.

En el ordenador neutral, el profesor puede leer el código antes del torneo y ver en el registro del juego cuánto tarda cada respuesta.

## La pregunta

El juego envía un `POST` a `/decidir` con este contenido:

```json
{
  "fase": "atacar",
  "yo": "rojo",
  "ronda": 12,
  "territorios": {
    "Alaska":  {"dueno": "rojo", "ejercitos": 5},
    "Siberia": {"dueno": "azul", "ejercitos": 2}
  },
  "jugadores": ["rojo", "azul", "negro"],
  "refuerzos_por_colocar": 0,
  "ultimo_combate": {"desde": "Alaska", "hasta": "Siberia",
                     "dados_atacante": [6, 3], "dados_defensor": [4],
                     "bajas_atacante": 0, "bajas_defensor": 1},
  "tiempo_limite": 2
}
```

- `territorios` trae los 40 territorios.
- `jugadores` trae los jugadores que siguen vivos, en el orden de juego. Los colores son `rojo`, `azul`, `negro` y `blanco`.
- `ultimo_combate` es el último ataque del turno, o `null`.
- En la fase `inicio` llega también `mapa`: los vecinos de cada territorio y los continentes con su bonus.
- En la fase `ocupar` llegan también `desde`, `hasta`, `minimo` y `maximo`.
- En la fase `fin` llega también `resultado`.
- Si la partida tiene cartas, cada pregunta trae también `cartas`: `mias` (la lista de tus cartas: `infanteria`, `caballeria`, `artilleria` o `comodin`), `por_jugador` (cuántas tiene cada uno) y `valor_siguiente_cambio`.

## Las respuestas

| Fase | Qué decide el bot | Respuesta de ejemplo |
|---|---|---|
| `inicio` | Nada. Recibe el mapa | `{}` |
| `cartas` | Si cambia un trío. Solo llega con cartas y si tiene un trío | `{"cambiar": ["infanteria", "infanteria", "comodin"]}` o `{}` |
| `colocar` | Dónde pone los ejércitos | `{"Alaska": 3, "Canadá": 2}` |
| `atacar` | Un ataque o parar | `{"desde": "Alaska", "hasta": "Siberia", "dados": 3}` o `{"parar": true}` |
| `ocupar` | Cuántos ejércitos entran en lo conquistado | `{"ejercitos": 4}` |
| `maniobra` | Un movimiento o nada | `{"desde": "Canadá", "hasta": "Alaska", "ejercitos": 2}` o `{"nada": true}` |
| `fin` | Nada. Recibe el resultado | `{}` |

- El juego pregunta `atacar` una y otra vez hasta que el bot contesta `{"parar": true}`.
- Si falta `dados`, el bot tira todos los dados que puede.
- Si en `ocupar` solo hay una opción, el juego la aplica sin preguntar.
- En `colocar`, los ejércitos que el bot no reparte se pierden.

## Entrenar

Muchas partidas seguidas, sin pantalla:

```
python fronteras.py --sin-pantalla --partidas 200 bots/mi-bot bots/ejemplo
```

Al final sale una tabla con las victorias, los fallos y el tiempo de respuesta de cada bot. Los fallos se guardan en `registros/`. Con `--semilla 7` las partidas salen siempre igual. Con `--cartas` se juega con cartas.

## Qué puede usar el bot durante la partida

- Su propio código y sus propios datos.
- Jev, con la clave de la clase.
- Modelos con inferencia gratuita que el alumno consiga.
- **Nada más.** El bot no puede hablar con el agente de programación ni con ninguna persona durante la partida.

Un modelo lento hace perder turnos. Cada alumno decide si le compensa.
