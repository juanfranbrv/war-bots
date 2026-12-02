# Fronteras

Fronteras es un juego de conquista para 2 a 4 jugadores. En esta actividad, cada alumno crea con su agente de programación un bot que juega solo, y los bots se enfrentan en un torneo.

![Mapa de Fronteras](mapa-final.png)

- Reglas del juego y cómo se programa un bot: [REGLAS.md](REGLAS.md)
- Normas, sesiones y torneo: [ACTIVIDAD.md](ACTIVIDAD.md)
- ¿Trabajas con un agente? Copia el [prompt para tu agente](#prompt-para-tu-agente).
- ¿Ya tienes el bot? Mira cómo [entregarlo](#4-entregar-tu-bot).
- Profesor: cómo [montar el torneo en el ordenador neutral](#5-el-torneo-en-el-ordenador-neutral).

## 1. Poner en marcha el juego

1. Comprueba que tienes Python 3.8 o más nuevo:

   ```
   python --version
   ```

   Si Windows dice que no conoce `python`, prueba `py --version`. Si funciona, escribe `py` en lugar de `python` en todos los comandos. Si tampoco funciona, instala Python desde [python.org](https://www.python.org/downloads/). El juego no necesita ninguna librería.

2. Descarga el juego y entra en su carpeta:

   ```
   git clone https://github.com/juanfranbrv/war-bots.git
   cd war-bots
   ```

   Sin git: botón **Code** → **Download ZIP**, descomprime y abre una terminal dentro de la carpeta.

3. Haz la prueba. Juega 5 partidas entre los dos bots que trae el juego:

   ```
   python fronteras.py --sin-pantalla --partidas 5 bots/ejemplo bots/aleatorio
   ```

   Funciona si al final sale una tabla con las victorias de cada bot.

4. Abre la pantalla del juego:

   ```
   python fronteras.py
   ```

   Abre `http://localhost:8000` en el navegador y pulsa **Empezar**. Para jugar tú, abre **⚙️ Ajustes** y pon un jugador como «persona». Para cerrar el juego, pulsa Ctrl+C en la terminal.

## 2. Conectar tu bot

Un bot es una carpeta dentro de `bots/` con un fichero `bot.py`. El juego arranca el bot solo y le hace preguntas. Tú no tienes que arrancar nada más.

1. Crea tu bot a partir del bot de ejemplo. Cambia `mi-bot` por el nombre de tu bot:

   ```
   cp -r bots/ejemplo bots/mi-bot
   ```

   En PowerShell de Windows: `Copy-Item -Recurse bots/ejemplo bots/mi-bot`

2. Juega 20 partidas sin pantalla contra el bot de ejemplo:

   ```
   python fronteras.py --sin-pantalla --partidas 20 bots/mi-bot bots/ejemplo
   ```

   La tabla final dice cuántas gana cada bot, cuántos fallos tiene y cuánto tarda en contestar.

3. Míralo en la pantalla: arranca `python fronteras.py`, abre **⚙️ Ajustes**, pon el jugador rojo como «bot» con la carpeta `bots/mi-bot`, pulsa **Guardar** y después **Empezar**.

### Qué tiene que cumplir tu bot

- Está en `bots/TU-BOT/bot.py`. El juego lo arranca dentro de esa carpeta con `python bot.py PUERTO`.
- Lee el puerto de `sys.argv[1]` y escucha en `http://127.0.0.1:PUERTO`.
- Contesta a cada `POST /decidir` con un JSON, en menos de 2 segundos. El formato está en [REGLAS.md](REGLAS.md).
- Las librerías que usa están en `requirements.txt`. Instálalas con `pip install -r bots/TU-BOT/requirements.txt`. Si la carpeta del bot tiene su propio `.venv`, el juego usa ese Python.
- Las claves de Jev o de otros modelos están en `bots/TU-BOT/claves.env`, nunca en el código. Git no sube ese fichero.

### Ver lo que hace tu bot mientras juega

Lo que tu bot escribe con `print()` se guarda en `registros/bot-rojo.log` (o `azul`, `negro`, `blanco`, según su color). Si prefieres verlo en directo, arranca tú el bot en una terminal y conecta el juego a su dirección:

```
cd bots/mi-bot
python bot.py 9001
```

En otra terminal, desde la carpeta del juego:

```
python fronteras.py --sin-pantalla --partidas 5 http://127.0.0.1:9001 bots/ejemplo
```

En la pantalla funciona igual: en **⚙️ Ajustes**, escribe `http://127.0.0.1:9001` en lugar de la carpeta. Usa puertos de 9001 en adelante: el juego usa el 8000 y los siguientes.

## 3. Si algo falla

| Mensaje o problema | Qué hacer |
|---|---|
| Windows no conoce `python` | Usa `py`, o instala Python desde python.org. |
| `El bot ... se ha cerrado al arrancar` | El bot tiene un error de Python o le falta una librería. Mira `registros/bot-COLOR.log`. |
| `El bot ... no escucha en el puerto` | `bot.py` no usa el puerto de `sys.argv[1]` o no escucha en `127.0.0.1`. |
| Muchos fallos `pasó del tiempo` | El bot tarda más de 2 segundos. Los fallos están en `registros/fallos-*.txt`. |
| Fallos de jugada ilegal | El motivo de cada fallo está en `registros/fallos-*.txt`. |
| La pantalla no abre | Otro programa usa el puerto 8000. Arranca con `python fronteras.py --puerto 8080` y abre `http://localhost:8080`. |

## 4. Entregar tu bot

En el torneo tu bot no corre en tu ordenador: corre en el ordenador neutral, con la copia del juego del profesor. Lo único que entregas es la carpeta `bots/TU-BOT`.

### Qué lleva la carpeta

| Fichero | ¿Se entrega? |
|---|---|
| `bot.py` | Sí. |
| `requirements.txt` | Sí, aunque esté vacío. Tiene que estar cada librería que no sea de Python estándar. |
| `CAMBIOS.md` | Sí. Sirve para el repaso de después del torneo. |
| Otros ficheros que lea tu bot (datos, tablas) | Sí, dentro de la carpeta. |
| `claves.env` | Solo si tu bot usa Jev o un modelo. Nunca por git: por USB o red local, en mano al profesor. |
| `.venv` | **No.** Un entorno de Python copiado a otro ordenador no funciona. El profesor lo crea de nuevo. |
| `__pycache__` | No. |

### Antes de entregar, comprueba

1. Juegas 100 partidas sin pantalla y la tabla dice **0 fallos**:

   ```
   python fronteras.py --sin-pantalla --partidas 100 bots/TU-BOT bots/ejemplo
   ```

2. El **T. máx** de tu bot está muy por debajo de 2000 ms. El ordenador del torneo puede ser más lento que el tuyo, o tener peor conexión si usas un modelo. Si tu bot usa un modelo, que tenga una respuesta de reserva sin modelo cuando el modelo tarde.
3. Tu bot lee `claves.env` de **su propia carpeta**, con una ruta relativa a `bot.py`, nunca con una ruta de tu ordenador (`C:\Users\...`). En el código no hay ninguna clave escrita.
4. El bot solo lee y escribe ficheros dentro de su carpeta.

### Cómo entregar

Haz un ZIP de la carpeta, sin `.venv` ni `__pycache__`, con el nombre `entrega-TU-BOT.zip`, y dáselo al profesor por USB o por la red local. Lo más fácil es pedírselo a tu agente con el [prompt de entrega](#prompt-para-preparar-la-entrega).

A mano, en PowerShell, si tu carpeta no tiene `.venv`:

```
Compress-Archive -Path bots/TU-BOT -DestinationPath entrega-TU-BOT.zip
```

Después de entregar, no cambias nada: el bot del torneo es el que entregaste.

## 5. El torneo en el ordenador neutral

Esta parte es para el profesor. Todo se hace en el ordenador neutral, en una terminal dentro de la carpeta del juego.

### Preparar el ordenador (antes de la sesión)

1. Python 3.8 o más nuevo (`python --version`).
2. La copia oficial del juego, al día:

   ```
   git clone https://github.com/juanfranbrv/war-bots.git
   cd war-bots
   ```

   Si ya estaba, `git pull`.

3. Internet, si algún bot usa Jev o un modelo. Los dados 3D de la pantalla también lo necesitan; sin internet salen en 2D.
4. Borra `ajustes.json` si existe. Así el torneo usa los valores de [REGLAS.md](REGLAS.md): 2 s por decisión, 100 rondas, sin cartas. El modo sin pantalla también lee este fichero, así que un ajuste olvidado cambia el torneo entero.

   ```
   Remove-Item ajustes.json
   ```

### Recibir los bots (15 min)

Para cada entrega:

1. Descomprime el ZIP dentro de `bots`. Debe quedar `bots/NOMBRE/bot.py`:

   ```
   Expand-Archive entrega-NOMBRE.zip -DestinationPath bots
   ```

2. Si `requirements.txt` tiene librerías, crea un entorno solo para ese bot. El juego usa el Python de `bots/NOMBRE/.venv` si existe, y así las librerías de un bot no chocan con las de otro:

   ```
   python -m venv bots/NOMBRE/.venv
   bots/NOMBRE/.venv/Scripts/python -m pip install -r bots/NOMBRE/requirements.txt
   ```

3. Si el bot usa modelos, copia su `claves.env` dentro de `bots/NOMBRE`. Para Jev puedes poner tú la clave de la clase.
4. Lee el código. Busca sobre todo:
   - direcciones de internet que no sean Jev o un modelo gratuito;
   - lecturas o escrituras fuera de su carpeta;
   - programas que arranca (`subprocess`, `os.system`);
   - cualquier forma de recibir ayuda de una persona o de un agente durante la partida.
5. Prueba que arranca y no falla:

   ```
   python fronteras.py --sin-pantalla --partidas 5 bots/NOMBRE bots/ejemplo
   ```

   Tiene que salir la tabla con 0 fallos. Si falla, mira `registros/bot-COLOR.log` y `registros/fallos-*.txt`, y avisa al alumno antes de empezar. Durante el torneo ya no se cambia nada.

### Jugar el torneo (60 min)

**Duelos.** Cada pareja de bots juega 10 partidas. Este bucle juega todos los duelos y guarda las tablas en `torneo.txt`. Cambia la lista por las carpetas de tus alumnos:

```
$bots = "bots/ana", "bots/luis", "bots/marta"
for ($i = 0; $i -lt $bots.Count; $i++) { for ($j = $i + 1; $j -lt $bots.Count; $j++) { python fronteras.py --sin-pantalla --partidas 10 $bots[$i] $bots[$j] | Tee-Object -Append torneo.txt } }
```

**Partida de todos.** Con 3 o 4 bots, 10 partidas todos a la vez:

```
python fronteras.py --sin-pantalla --partidas 10 bots/ana bots/luis bots/marta | Tee-Object -Append torneo.txt
```

**Puntos.** Por cada tabla: 3 puntos por victoria y 1 por empate. Gana el torneo quien suma más. El orden de salida se sortea solo en cada partida.

**Verlo en pantalla.** Sin pantalla es rápido, pero no se ve nada. Para jugar las partidas a la vista de todos:

1. Arranca `python fronteras.py` y abre `http://localhost:8000`.
2. En **⚙️ Ajustes**, pon cada jugador como «bot» con su carpeta (`bots/ana`, `bots/luis`...) y elige la velocidad: «normal» para verlas, «rápida» si hay muchas.
3. Pulsa **Guardar** y **Empezar**. La pantalla juega una partida cada vez: apunta el ganador al final de cada una.

Con 🎲 y 🔊 arriba se ocultan los dados y se silencia el sonido.

**Exhibición final.** En **⚙️ Ajustes**, pon un jugador como «persona» y los demás como bots.

### Si un bot falla durante el torneo

Una jugada ilegal o pasar de 2 s termina el turno de ese bot, pero la partida sigue: es parte del torneo. El motivo de cada fallo queda en `registros/fallos-*.txt`, para comentarlo en el repaso.

## Prompt para tu agente

Copia este texto en tu agente de programación, abierto en la carpeta `war-bots`.

```text
Estoy en una actividad de clase. Tengo que crear un bot que juegue a Fronteras, un juego
de conquista por turnos. El juego está en esta carpeta (el repositorio war-bots).

Antes de escribir código:
1. Lee README.md y REGLAS.md enteros. REGLAS.md tiene las reglas y el protocolo del bot:
   el juego arranca el bot con `python bot.py PUERTO` dentro de su carpeta y le hace
   POST a /decidir con la situación de la partida.
2. Lee bots/ejemplo/bot.py. Es la plantilla.

Después, haz estos pasos de uno en uno y dime el resultado de cada uno:
3. Comprueba que Python es 3.8 o más nuevo y ejecuta la prueba:
   python fronteras.py --sin-pantalla --partidas 5 bots/ejemplo bots/aleatorio
4. Pregúntame el nombre de mi bot y copia bots/ejemplo en bots/NOMBRE.
5. Juega 20 partidas de mi bot contra el ejemplo y enséñame la tabla final:
   python fronteras.py --sin-pantalla --partidas 20 bots/NOMBRE bots/ejemplo
6. Explícame cómo ver mi bot en la pantalla del juego.

Normas que respetas siempre:
- No cambias fronteras.py, motor.py, jugadores.py, mapa.json ni la carpeta web.
  Solo trabajas dentro de bots/NOMBRE.
- La estrategia la decido yo. Tú me explicas opciones, la programas y la mides.
  No cambias la estrategia sin preguntarme.
- Durante la partida, el bot solo puede usar su propio código, Jev y modelos con
  inferencia gratuita. No puede hablar contigo ni con ninguna persona.
- Cada respuesta del bot llega en menos de 2 segundos. Si usa un modelo, mides cuánto tarda.
- Las claves van en bots/NOMBRE/claves.env, nunca en el código. bot.py lee ese fichero
  con una ruta relativa a su propia carpeta: en el torneo el bot corre en otro ordenador.
  Las librerías van en bots/NOMBRE/requirements.txt.
- Para saber si un cambio mejora el bot, juegas al menos 100 partidas sin pantalla antes
  y después del cambio, y me das las dos cifras.
- Anotas cada cambio en bots/NOMBRE/CAMBIOS.md: la idea, la cifra de antes y la de después.
- Si hay fallos, lees registros/ (bot-COLOR.log y fallos-*.txt) antes de cambiar nada.
```

## Prompt para preparar la entrega

Cuando tu bot esté listo, copia este texto en tu agente, abierto en la carpeta `war-bots`. Cambia `NOMBRE` por el nombre de tu bot.

```text
Voy a entregar mi bot de Fronteras para el torneo. Está en bots/NOMBRE.
En el torneo, el profesor copia la carpeta en otro ordenador (el ordenador neutral),
crea allí un .venv nuevo con requirements.txt y arranca el bot con `python bot.py PUERTO`
dentro de su carpeta. Tiene 2 segundos para cada decisión.

No cambies la estrategia. Si para entregar hace falta cambiar algo del código, me lo
explicas y me preguntas antes. No toques nada fuera de bots/NOMBRE.

Haz estas comprobaciones de una en una y dime el resultado de cada una:
1. Ficheros: lista lo que hay en bots/NOMBRE. Tiene que estar bot.py, requirements.txt
   y CAMBIOS.md.
2. Librerías: revisa todos los import de bot.py (y de los ficheros que importe). Cada
   librería que no sea de Python estándar tiene que estar en requirements.txt.
3. Rutas: el bot solo lee y escribe dentro de su carpeta, con rutas relativas a bot.py.
   No puede haber rutas de mi ordenador (C:\Users\..., /home/...).
4. Claves: no hay ninguna clave escrita en el código. Si el bot usa Jev o un modelo,
   lee bots/NOMBRE/claves.env con una ruta relativa a bot.py, y si falta la clave o el
   modelo no responde a tiempo, el bot sigue jugando con una respuesta sin modelo.
5. Prueba: juega 100 partidas sin pantalla contra el ejemplo:
   python fronteras.py --sin-pantalla --partidas 100 bots/NOMBRE bots/ejemplo
   Enséñame la tabla. Tiene que tener 0 fallos. Dime el T. máx de mi bot: si pasa de
   1000 ms, avísame, porque el ordenador del torneo puede ser más lento.
   Si hay fallos, lee registros/ (bot-COLOR.log y fallos-*.txt) y explícame la causa.
6. ZIP: crea entrega-NOMBRE.zip en la carpeta war-bots, con la carpeta NOMBRE dentro
   (al descomprimirlo en bots/ debe quedar bots/NOMBRE/bot.py). Sin .venv ni __pycache__.
   No metas claves.env en el ZIP: dime si mi bot lo necesita, y lo entrego aparte.
7. Dame un resumen final: qué entrego, si necesita claves.env, qué librerías usa y la
   tabla de las 100 partidas.
```

## Qué hay en la carpeta

| Fichero | Para qué sirve |
|---|---|
| `fronteras.py` | El juego: la pantalla, o muchas partidas sin pantalla. |
| `motor.py`, `jugadores.py` | Las reglas y los jugadores. No se tocan. |
| `mapa.json`, `mapa-final.png` | El mapa. |
| `bots/ejemplo` | Un bot sencillo. La plantilla de tu bot. |
| `bots/aleatorio` | Un bot que juega al azar. Un rival flojo. |
| `web/` | La pantalla del juego. |
| `registros/` | Se crea al jugar: lo que escriben los bots y sus fallos. |

## Actualizar

Si el profesor publica cambios, desde la carpeta del juego:

```
git pull
```
