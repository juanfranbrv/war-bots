# Fronteras

Fronteras es un juego de conquista para 2 a 4 jugadores. En esta actividad, cada alumno crea con su agente de programación un bot que juega solo, y los bots se enfrentan en un torneo.

![Mapa de Fronteras](mapa-final.png)

- Reglas del juego y cómo se programa un bot: [REGLAS.md](REGLAS.md)
- Normas, sesiones y torneo: [ACTIVIDAD.md](ACTIVIDAD.md)
- ¿Trabajas con un agente? Copia el [prompt para tu agente](#prompt-para-tu-agente).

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
- Las claves van en bots/NOMBRE/claves.env, nunca en el código.
  Las librerías van en bots/NOMBRE/requirements.txt.
- Para saber si un cambio mejora el bot, juegas al menos 100 partidas sin pantalla antes
  y después del cambio, y me das las dos cifras.
- Anotas cada cambio en bots/NOMBRE/CAMBIOS.md: la idea, la cifra de antes y la de después.
- Si hay fallos, lees registros/ (bot-COLOR.log y fallos-*.txt) antes de cambiar nada.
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
