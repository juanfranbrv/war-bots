# Fronteras

Juego de conquista para 2 a 4 jugadores, hecho para una actividad de clase: cada alumno crea con su agente de programación un bot que juega solo, y los bots se enfrentan en un torneo.

![Mapa de Fronteras](mapa-final.png)

## Qué hay aquí

| Fichero | Para qué sirve |
|---|---|
| [REGLAS.md](REGLAS.md) | Las reglas del juego y cómo se programa un bot. Léelo primero. |
| [ACTIVIDAD.md](ACTIVIDAD.md) | Cómo es la actividad: normas, sesiones y torneo. |
| `fronteras.py` | El juego. Arranca la pantalla o juega muchas partidas sin pantalla. |
| `motor.py`, `jugadores.py` | Las reglas y los jugadores. No hace falta tocarlos. |
| `mapa.json`, `mapa-final.png` | El mapa. |
| `bots/ejemplo` | Un bot sencillo. Cópialo para empezar el tuyo. |
| `bots/aleatorio` | Un bot que juega al azar. Sirve de rival flojo. |
| `web/` | La pantalla del juego. |

## Empezar

1. Instala Python 3.8 o más nuevo. El juego no necesita ninguna librería.
2. Descarga el juego:

   ```
   git clone https://github.com/juanfranbrv/fronteras.git
   ```

   Sin git: botón **Code** → **Download ZIP**.
3. Comprueba que funciona. Dentro de la carpeta:

   ```
   python fronteras.py --sin-pantalla --partidas 5 bots/ejemplo bots/aleatorio
   ```

4. Abre la pantalla y juega una partida contra el bot de ejemplo:

   ```
   python fronteras.py
   ```

   Abre `http://localhost:8000` en el navegador. En **⚙️ Ajustes**, pon un jugador como «persona».

## Tu bot

1. Copia `bots/ejemplo` en una carpeta nueva, por ejemplo `bots/mi-bot`.
2. Si usas Jev u otro modelo, copia `claves.env.example` como `claves.env` y pon tus claves. `claves.env` no se sube nunca a git.
3. Entrena contra otros bots:

   ```
   python fronteras.py --sin-pantalla --partidas 200 bots/mi-bot bots/ejemplo
   ```

Si el puerto 8000 está ocupado, arranca la pantalla con `python fronteras.py --puerto 8080`.

## Actualizar

Si el profesor publica cambios:

```
git pull
```
