// Efectos de la pantalla de Fronteras: dados en 3D (three.js), sonidos (Web Audio)
// y animaciones del mapa. app.js llama a EFECTOS.*. Si three.js no carga (sin
// internet), los dados se ven en 2D y todo lo demás sigue funcionando.
// Solo cambia lo que se ve y se oye: no toca las reglas ni lo que reciben los bots.
"use strict";

const EFECTOS = (() => {
  const URL_THREE = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
  const SVGNS = "http://www.w3.org/2000/svg";
  const FONDO_DADO = { rojo: "#c62828", azul: "#1f4fbf", negro: "#2a2a2a", blanco: "#f7f4ec" };
  const PUNTO_DADO = { rojo: "#fff", azul: "#fff", negro: "#fff", blanco: "#222" };
  // Cuánto duran las animaciones según la velocidad del juego (normal = 1).
  const RITMO = { lenta: 1.7, normal: 1, "rápida": 0.35 };

  const LADO_DADO = 58;   // lado del dado, en píxeles del mapa
  let velocidad = "normal";
  const ritmo = () => RITMO[velocidad] || 1;
  const azar = (a, b) => a + Math.random() * (b - a);

  let lienzo = null, grupoSvg = null, cartelEl = null;
  let ANCHO = 1536, ALTO = 1024;

  // ====================================================================
  // Sonido: todo se sintetiza con Web Audio, no hay ficheros de audio.
  // ====================================================================
  // Estilo «campo de batalla»: tambores, cuernos graves, acero y cañones.
  // Nada de pitidos agudos ni arpegios. Volumen moderado y con compresor.
  const sonido = (() => {
    let ctx = null, salida = null, eco = null, ruido = null;
    let activo = true, volumen = 0.5;
    try {
      activo = localStorage.getItem("fronteras-sonido") !== "no";
      const v = parseFloat(localStorage.getItem("fronteras-volumen"));
      if (v >= 0 && v <= 1) volumen = v;
    } catch (e) { /* sin almacenamiento */ }

    function preparar() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        // Todo pasa por un compresor: así ningún golpe sale de repente muy fuerte.
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.25;
        salida = ctx.createGain();
        salida.gain.value = volumen;
        salida.connect(comp).connect(ctx.destination);
        ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);  // 2 s de ruido
        const d = ruido.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // Un poco de eco de sala grande, para que suene a campo abierto.
        eco = ctx.createConvolver();
        const largo = ctx.sampleRate * 1.6, imp = ctx.createBuffer(2, largo, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
          const x = imp.getChannelData(c);
          for (let i = 0; i < largo; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 3);
        }
        eco.buffer = imp;
        const gEco = ctx.createGain();
        gEco.gain.value = 0.22;
        eco.connect(gEco).connect(salida);
      }
      if (ctx.state === "suspended") ctx.resume();
    }
    // Los navegadores solo dejan sonar después de un clic o una tecla.
    document.addEventListener("pointerdown", preparar, true);
    document.addEventListener("keydown", preparar, true);

    function destino(g, conEco) {
      g.connect(salida);
      if (conEco) g.connect(eco);
    }

    // Tono con envolvente. filtro: frecuencia de corte de un pasa-bajos (suaviza el sonido).
    function tono(t0, frec, dur, { tipo = "sine", vol = 0.3, hasta = null, ataque = 0.005, filtro = null, conEco = false } = {}) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = tipo;
      o.frequency.setValueAtTime(frec, t0);
      if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let nodo = o;
      if (filtro) {
        const f = ctx.createBiquadFilter();
        f.type = "lowpass"; f.frequency.value = filtro;
        nodo = nodo.connect(f);
      }
      nodo.connect(g);
      destino(g, conEco);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    }

    function soplo(t0, dur, { vol = 0.3, filtro = "bandpass", frec = 2000, hasta = null, q = 1, ataque = 0.002, conEco = false } = {}) {
      const s = ctx.createBufferSource();
      s.buffer = ruido;
      const f = ctx.createBiquadFilter();
      f.type = filtro;
      f.frequency.setValueAtTime(frec, t0);
      if (hasta) f.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f).connect(g);
      destino(g, conEco);
      s.start(t0, Math.random() * 1.0);
      s.stop(t0 + dur + 0.05);
    }

    // Tambor de guerra: golpe grave con piel.
    function tambor(t, fuerza = 1, grave = 1) {
      tono(t, 120 * grave, 0.45, { vol: 0.5 * fuerza, hasta: 48 * grave, ataque: 0.003, conEco: true });
      soplo(t, 0.12, { filtro: "lowpass", frec: 700, vol: 0.28 * fuerza, conEco: true });
    }

    // Cuerno de guerra: varias sierras desafinadas por un pasa-bajos que se abre despacio.
    function cuerno(t, frec, dur, vol = 0.12) {
      for (const desafine of [-4, 0, 5]) {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(frec * 0.94, t);                       // entra un poco bajo y sube
        o.frequency.exponentialRampToValueAtTime(frec, t + 0.09);
        o.detune.value = desafine;
        f.type = "lowpass";
        f.frequency.setValueAtTime(250, t);
        f.frequency.linearRampToValueAtTime(frec * 4, t + 0.18);
        f.frequency.linearRampToValueAtTime(frec * 2.5, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.12);
        g.gain.setValueAtTime(vol, t + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f).connect(g);
        destino(g, true);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }

    // Choque de espadas: ruido metálico corto con dos resonancias que no armonizan.
    function acero(t, fuerza = 1) {
      soplo(t, 0.18, { filtro: "bandpass", frec: azar(3800, 5200), q: 4, vol: 0.22 * fuerza, conEco: true });
      tono(t, azar(2300, 2700), 0.25, { vol: 0.035 * fuerza, conEco: true });
      tono(t, azar(3400, 3900), 0.18, { vol: 0.025 * fuerza });
    }

    // Cañonazo lejano.
    function canon(t, fuerza = 1) {
      soplo(t, 1.1, { filtro: "lowpass", frec: 380, hasta: 90, vol: 0.55 * fuerza, ataque: 0.004, conEco: true });
      tono(t, 70, 0.6, { vol: 0.45 * fuerza, hasta: 32, conEco: true });
    }

    const SONIDOS = {
      golpeDado(t, f = 1) {  // dado de hueso sobre mesa de madera: seco y grave, sin chasquido agudo
        soplo(t, 0.05, { frec: azar(900, 1400), q: 2.5, vol: 0.32 * f });
        tono(t, azar(140, 190), 0.07, { tipo: "triangle", vol: 0.16 * f, hasta: 90, filtro: 900 });
      },
      bajaAtacante(t) { tambor(t, 0.7, 0.8); },   // el atacante cae: golpe sordo
      bajaDefensor(t) { acero(t); },               // el defensor cae: acero
      conquista(t) {                               // llamada de cuerno: quinta grave
        cuerno(t, 146.83, 0.35);
        cuerno(t + 0.32, 220, 0.7);
        tambor(t, 0.8);
      },
      colocar(t) { tambor(t, 0.35, 1.3); },        // refuerzos: golpe suave de tambor
      quitar(t) { tambor(t, 0.25, 1.6); },
      maniobra(t) {                                // tropas en marcha
        for (let i = 0; i < 4; i++) soplo(t + i * 0.13, 0.09, { filtro: "lowpass", frec: 500, vol: 0.18 + (i % 2) * 0.05 });
      },
      turno(t) { tambor(t, 0.55); tambor(t + 0.2, 0.4); },   // dos golpes de tambor
      cartas(t) {                                  // pergamino que se desenrolla
        soplo(t, 0.35, { filtro: "bandpass", frec: 1800, hasta: 900, q: 0.7, vol: 0.12, ataque: 0.05 });
      },
      eliminado(t) {
        canon(t);
        cuerno(t + 0.45, 110, 1.3, 0.1);
      },
      fin(t) {                                     // fanfarria de cuernos con timbales
        [0, 0.16, 0.32].forEach((d) => tambor(t + d, 0.8));
        cuerno(t + 0.1, 146.83, 0.4);
        cuerno(t + 0.5, 196, 0.4);
        cuerno(t + 0.9, 220, 1.5, 0.14);
        cuerno(t + 0.9, 146.83, 1.5, 0.08);
        canon(t + 0.9, 0.6);
      },
      fallo(t) { soplo(t, 0.3, { filtro: "lowpass", frec: 250, vol: 0.35 }); tono(t, 80, 0.3, { vol: 0.25, hasta: 50 }); },
      inicio(t) {                                  // redoble y cuerno
        for (let i = 0; i < 10; i++) tambor(t + i * 0.07, 0.25 + i * 0.05, 1.2);
        cuerno(t + 0.75, 146.83, 1.2);
      },
    };

    const ultimo = {};
    // Hora de audio si se puede sonar ahora; null si está apagado o se repite demasiado seguido.
    function listo(nombre, separacion = 0.08) {
      if (!activo || !ctx || ctx.state !== "running") return null;
      const t = ctx.currentTime;
      if (ultimo[nombre] != null && t - ultimo[nombre] < separacion) return null;
      ultimo[nombre] = t;
      return t;
    }

    function guardar() {
      try {
        localStorage.setItem("fronteras-sonido", activo ? "si" : "no");
        localStorage.setItem("fronteras-volumen", String(volumen));
      } catch (e) { /* nada */ }
    }

    return {
      get activo() { return activo; },
      get volumen() { return volumen; },
      alternar() {
        activo = !activo;
        guardar();
        if (activo) preparar();
        return activo;
      },
      ponerVolumen(v) {
        volumen = Math.max(0, Math.min(1, v));
        if (salida) salida.gain.setTargetAtTime(volumen, ctx.currentTime, 0.05);
        guardar();
      },
      tocar(nombre, retraso = 0) {
        // Los sonidos largos (cuernos) no se repiten seguidos: a velocidad rápida cansarían.
        const largos = { conquista: 0.9, fin: 3, eliminado: 2, inicio: 2, turno: 0.5 };
        const t = listo(nombre, largos[nombre] || 0.08);
        if (t != null) SONIDOS[nombre](t + retraso);
      },
      // impactos: [{t: segundos desde ahora, f: fuerza 0..1}]
      tirada(impactos) {
        const t = listo("tirada", 0.12);
        if (t == null) return;
        for (const i of impactos.slice(0, 15)) SONIDOS.golpeDado(t + i.t, i.f);
      },
      bajas(atacante, defensor, retraso) {
        const t = listo("bajas", 0.12);
        if (t == null) return;
        for (let i = 0; i < defensor; i++) SONIDOS.bajaDefensor(t + retraso + i * 0.12);
        for (let i = 0; i < atacante; i++) SONIDOS.bajaAtacante(t + retraso + 0.05 + i * 0.14);
      },
    };
  })();

  // ====================================================================
  // Dados en 3D con three.js, sobre el mapa.
  // ====================================================================
  const dados3d = (() => {
    let T = null, cargando = null, renderer = null, escena, camara, sol, suelo, geo, canvas;
    const materiales = {};
    let dados = [], confeti = null, animando = false;
    const LADO = LADO_DADO;
    const CARAS = [3, 4, 2, 5, 1, 6];  // valor en cada cara de la caja: +x, -x, +y, -y, +z, -z

    function iniciar() {
      if (!cargando) {
        cargando = import(URL_THREE)
          .then((m) => { T = m; montar(); })
          .catch((e) => { console.warn("three.js no ha cargado: los dados se verán en 2D.", e); T = null; });
      } else if (renderer) {
        ajustarCamara();
      }
      return cargando;
    }

    function montar() {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      canvas = renderer.domElement;
      canvas.id = "dados3d";
      lienzo.appendChild(canvas);

      escena = new T.Scene();
      camara = new T.PerspectiveCamera(30, ANCHO / ALTO, 10, 10000);
      escena.add(new T.HemisphereLight(0xffffff, 0x8a7a60, 1.6));
      sol = new T.DirectionalLight(0xffffff, 2.2);
      sol.castShadow = true;
      sol.shadow.mapSize.set(2048, 2048);
      escena.add(sol, sol.target);
      // Un suelo invisible que solo recibe las sombras de los dados.
      suelo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.35 }));
      suelo.receiveShadow = true;
      escena.add(suelo);
      geo = new T.BoxGeometry(LADO, LADO, LADO);
      ajustarCamara();
      new ResizeObserver(redimensionar).observe(lienzo);
      redimensionar();
    }

    // El mapa queda en el plano z = 0. x es la x del mapa, y es -y del mapa.
    // La cámara mira desde arriba y ve justo el mapa entero.
    function ajustarCamara() {
      const fov = 30, H = (ALTO / 2) / Math.tan(fov * Math.PI / 360);
      camara.fov = fov;
      camara.aspect = ANCHO / ALTO;
      camara.near = 10;
      camara.far = H * 2;
      camara.position.set(ANCHO / 2, -ALTO / 2, H);
      camara.lookAt(ANCHO / 2, -ALTO / 2, 0);
      camara.updateProjectionMatrix();
      suelo.scale.set(ANCHO * 1.2, ALTO * 1.2, 1);
      suelo.position.set(ANCHO / 2, -ALTO / 2, 0);
      // Luz casi vertical: la sombra de un dado en el aire cae cerca de él, no lejos.
      sol.position.set(ANCHO / 2 - 160, -ALTO / 2 + 220, 2200);
      sol.target.position.set(ANCHO / 2, -ALTO / 2, 0);
      const sc = sol.shadow.camera;
      Object.assign(sc, { left: -1100, right: 1100, top: 1100, bottom: -1100, near: 100, far: 5000 });
      sc.updateProjectionMatrix();
    }

    function redimensionar() {
      if (!renderer) return;
      renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
      renderer.render(escena, camara);
    }

    function cara(color, valor) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d");
      g.fillStyle = FONDO_DADO[color] || "#eee";
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = "rgba(0,0,0,.28)";
      g.lineWidth = 8;
      g.strokeRect(4, 4, 120, 120);
      g.fillStyle = PUNTO_DADO[color] || "#222";
      const a = 34, m = 64, b = 94;
      const P = {
        1: [[m, m]], 2: [[a, a], [b, b]], 3: [[a, a], [m, m], [b, b]],
        4: [[a, a], [b, a], [a, b], [b, b]], 5: [[a, a], [b, a], [a, b], [b, b], [m, m]],
        6: [[a, 30], [b, 30], [a, m], [b, m], [a, 98], [b, 98]],
      };
      for (const [x, y] of P[valor]) { g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill(); }
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }

    function materialesDe(color) {
      if (!materiales[color]) {
        materiales[color] = CARAS.map((v) => new T.MeshStandardMaterial({ map: cara(color, v), roughness: 0.45, metalness: 0.05 }));
      }
      return materiales[color];
    }

    // Giro que deja la cara «valor» mirando hacia arriba (+z), con un poco de giro al azar.
    function giroPara(valor) {
      const q = new T.Quaternion(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);
      if (valor === 6) q.setFromAxisAngle(X, Math.PI);
      if (valor === 2) q.setFromAxisAngle(X, Math.PI / 2);
      if (valor === 5) q.setFromAxisAngle(X, -Math.PI / 2);
      if (valor === 3) q.setFromAxisAngle(Y, -Math.PI / 2);
      if (valor === 4) q.setFromAxisAngle(Y, Math.PI / 2);
      const giro = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), azar(-0.35, 0.35));
      return giro.multiply(q);
    }

    function rebote(x) {  // easeOutBounce: botes en x = 0.36, 0.73 y 0.91
      const n = 7.5625, d = 2.75;
      if (x < 1 / d) return n * x * x;
      if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
      if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
      return n * (x -= 2.625 / d) * x + 0.984375;
    }
    const BOTES = [{ e: 1 / 2.75, f: 1 }, { e: 2 / 2.75, f: 0.5 }, { e: 2.5 / 2.75, f: 0.25 }];

    // Tira los dados de un combate. piezas: [{color, valor, x, y, ix, iy, pierde}]
    // (x, y) es donde acaba el dado e (ix, iy) desde donde se lanza, en píxeles del mapa.
    function tirar(piezas, dur, espera) {
      retirar();
      const ahora = performance.now() / 1000;
      const impactos = [];
      for (const p of piezas) {
        const malla = new T.Mesh(geo, materialesDe(p.color));
        malla.castShadow = true;
        malla.visible = false;
        escena.add(malla);
        const retraso = azar(0, 0.09) * ritmo();
        const eje = new T.Vector3(azar(-1, 1), azar(-1, 1), azar(-1, 1)).normalize();
        dados.push({
          malla, pierde: p.pierde, t0: ahora + retraso, dur, espera,
          ini: [p.ix, p.iy, azar(450, 650)], fin: [p.x, p.y],
          qFin: giroPara(p.valor), eje, vueltas: azar(3, 5) * Math.PI * 2, salida: null, marcado: false,
        });
        for (const b of BOTES) impactos.push({ t: retraso + b.e * dur, f: b.f });
      }
      sonido.tirada(impactos);
      arrancar();
    }

    function retirar() {
      const ahora = performance.now() / 1000;
      for (const d of dados) if (d.salida == null) d.salida = ahora;
    }

    const _q = () => new T.Quaternion();

    function moverDado(d, t) {
      const e = (t - d.t0) / d.dur;
      const m = d.malla;
      if (e < 0) { m.visible = false; return true; }
      m.visible = true;
      if (d.salida == null && t > d.t0 + d.dur + d.espera) d.salida = t;

      let x, y, z = LADO / 2, q;
      if (e < 1) {
        const a = 1 - Math.pow(1 - e, 3);
        x = d.ini[0] + (d.fin[0] - d.ini[0]) * a;
        y = d.ini[1] + (d.fin[1] - d.ini[1]) * a;
        z += d.ini[2] * (1 - rebote(e));
        q = d.qFin.clone().multiply(_q().setFromAxisAngle(d.eje, d.vueltas * (1 - a)));
      } else {
        // Ya en la mesa: vibra un momento y se queda quieto.
        const k = Math.min(1, (t - d.t0 - d.dur) / (0.2 * ritmo()));
        const temblor = (1 - k) * 3;
        x = d.fin[0] + Math.sin(t * 90) * temblor;
        y = d.fin[1] + Math.cos(t * 77) * temblor;
        q = d.qFin.clone().multiply(_q().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.sin(t * 60) * 0.06 * (1 - k)));
        if (!d.marcado) {
          d.marcado = true;
          if (d.pierde) {  // el dado que pierde se oscurece
            m.material = m.material.map((mat) => { const c = mat.clone(); c.color.set(0x5a5a5a); return c; });
            d.propios = true;
          }
        }
      }
      let escala = 1;
      if (d.salida != null && t >= d.salida) {
        const k = (t - d.salida) / (0.3 * Math.max(0.5, ritmo()));
        if (k >= 1) {
          escena.remove(m);
          if (d.propios) m.material.forEach((mat) => mat.dispose());
          return false;
        }
        escala = 1 - k;
        z = Math.max(LADO / 2 * escala, z - k * 20);
      }
      m.position.set(x, -y, z);
      m.quaternion.copy(q);
      m.scale.setScalar(Math.max(0.001, escala));
      return true;
    }

    function lanzarConfeti(color) {
      const N = 180;
      if (!confeti) {
        const malla = new T.InstancedMesh(new T.PlaneGeometry(10, 16),
          new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.6 }), N);
        malla.castShadow = true;
        malla.frustumCulled = false;
        escena.add(malla);
        confeti = { malla, piezas: [] };
      }
      const colores = [color, color, "#ffd400", "#ffffff", "#ff9800", "#4caf50"];
      const c = new T.Color();
      confeti.piezas = Array.from({ length: N }, (_, i) => {
        c.set(colores[i % colores.length]);
        confeti.malla.setColorAt(i, c);
        return {
          x: azar(0, ANCHO), y: azar(-50, ALTO * 0.55), z: azar(900, 1500), vz: azar(300, 520),
          deriva: azar(60, 180), fase: azar(0, 6.3), retraso: azar(0, 0.9),
          r: [azar(0, 6), azar(0, 6), azar(0, 6)], vr: [azar(-6, 6), azar(-6, 6), azar(-4, 4)],
        };
      });
      confeti.malla.instanceColor.needsUpdate = true;
      confeti.inicio = performance.now() / 1000;
      confeti.malla.visible = true;
      arrancar();
    }

    function moverConfeti(t) {
      const k = t - confeti.inicio;
      if (k > 6.5) { confeti.malla.visible = false; return false; }
      const mat = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler(), p = new T.Vector3(), s = new T.Vector3();
      const escala = k > 5.5 ? Math.max(0.001, 1 - (k - 5.5)) : 1;
      confeti.piezas.forEach((c, i) => {
        const tt = Math.max(0, k - c.retraso);
        const tSuelo = (c.z - 1) / c.vz;
        const tv = Math.min(tt, tSuelo);           // cuando toca el mapa, se queda quieto
        const enSuelo = tt >= tSuelo;
        const x = c.x + Math.sin(c.fase + tv * 3) * c.deriva * 0.3;
        const y = c.y + tv * c.deriva;
        const z = Math.max(1, c.z - c.vz * tt);
        eu.set(enSuelo ? 0 : c.r[0] + tv * c.vr[0], enSuelo ? 0 : c.r[1] + tv * c.vr[1], c.r[2] + tv * c.vr[2]);
        q.setFromEuler(eu);
        p.set(x, -y, z);
        s.setScalar(escala);
        mat.compose(p, q, s);
        confeti.malla.setMatrixAt(i, mat);
      });
      confeti.malla.instanceMatrix.needsUpdate = true;
      return true;
    }

    function bucle(ms) {
      const t = ms / 1000;
      let vivos = false;
      dados = dados.filter((d) => moverDado(d, t));
      if (dados.length) vivos = true;
      if (confeti && confeti.malla.visible && moverConfeti(t)) vivos = true;
      renderer.render(escena, camara);
      if (vivos) requestAnimationFrame(bucle);
      else animando = false;
    }

    function arrancar() {
      if (!animando) { animando = true; requestAnimationFrame(bucle); }
    }

    return {
      iniciar, tirar, retirar,
      confeti: (color) => { if (T && renderer) lanzarConfeti(color); },
      get listo() { return !!(T && renderer); },
    };
  })();

  // Dados en 2D, por si three.js no carga.
  const dados2d = (() => {
    const CARA = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
    let capa = null;
    function tirar(piezas, dur, espera) {
      if (!capa) { capa = document.createElement("div"); capa.id = "dados2d"; lienzo.appendChild(capa); }
      capa.innerHTML = "";
      const impactos = [];
      for (const p of piezas) {
        const d = document.createElement("div");
        d.className = "dado2d" + (p.pierde ? " pierde" : "");
        d.style.left = `${p.x / ANCHO * 100}%`;
        d.style.top = `${p.y / ALTO * 100}%`;
        d.style.background = FONDO_DADO[p.color] || "#eee";
        d.style.color = PUNTO_DADO[p.color] || "#222";
        d.textContent = CARA[1 + Math.floor(Math.random() * 6)];
        capa.appendChild(d);
        const cambia = setInterval(() => { d.textContent = CARA[1 + Math.floor(Math.random() * 6)]; }, 60);
        d.animate([
          { transform: `translate(-50%, -50%) translate(${p.ix - p.x}px, ${p.iy - p.y}px) rotate(-540deg) scale(2)` },
          { transform: "translate(-50%, -50%) rotate(0) scale(1)" }],
        { duration: dur * 1000, easing: "cubic-bezier(.2,.9,.3,1.2)" });
        setTimeout(() => { clearInterval(cambia); d.textContent = CARA[p.valor]; d.classList.add("quieto"); }, dur * 1000);
        impactos.push({ t: dur * 0.8, f: 1 });
      }
      sonido.tirada(impactos);
      const actual = capa.innerHTML;
      setTimeout(() => { if (capa.innerHTML === actual) capa.innerHTML = ""; }, (dur + espera) * 1000);
    }
    return { tirar, borrar() { if (capa) capa.innerHTML = ""; } };
  })();

  // Ver los dados es opcional. Sin dados, el combate se sigue oyendo y se ve la onda y las bajas.
  const dados = (() => {
    let activo = true;
    try { activo = localStorage.getItem("fronteras-dados") !== "no"; } catch (e) { /* sin almacenamiento */ }
    return {
      get activo() { return activo; },
      alternar() {
        activo = !activo;
        try { localStorage.setItem("fronteras-dados", activo ? "si" : "no"); } catch (e) { /* nada */ }
        if (!activo) { dados3d.retirar(); dados2d.borrar(); }
        return activo;
      },
    };
  })();

  // ====================================================================
  // Animaciones en el mapa (SVG) y carteles.
  // ====================================================================
  function svg(etiqueta, attrs, padre) {
    const e = document.createElementNS(SVGNS, etiqueta);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (padre) padre.appendChild(e);
    return e;
  }

  function quitarLuego(nodo, ms) { setTimeout(() => nodo.remove(), ms + 50); }

  // Anillo y chispas cuando un territorio cambia de dueño.
  function estallido(x, y, color) {
    if (!grupoSvg) return;
    const d = 750 * ritmo();
    const g = svg("g", { transform: `translate(${x} ${y})` }, grupoSvg);
    const anillo = svg("circle", { r: 40, fill: "none", stroke: color, "stroke-width": 5 }, g);
    anillo.animate([{ transform: "scale(.25)", opacity: 1 }, { transform: "scale(1.7)", opacity: 0 }],
      { duration: d, easing: "ease-out", fill: "forwards" });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + azar(-0.2, 0.2), lejos = azar(40, 80);
      const chispa = svg("circle", { r: azar(3, 5.5), fill: i % 3 ? color : "#ffd400", stroke: "#fff", "stroke-width": 1 }, g);
      chispa.animate([
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${Math.cos(ang) * lejos}px, ${Math.sin(ang) * lejos + 12}px) scale(.3)`, opacity: 0 }],
      { duration: d * azar(0.8, 1.2), easing: "cubic-bezier(.1,.7,.3,1)", fill: "forwards" });
    }
    quitarLuego(g, d * 1.2);
  }

  // Onda de choque en el territorio atacado.
  function onda(x, y) {
    if (!grupoSvg) return;
    const d = 450 * ritmo();
    const c = svg("circle", { cx: x, cy: y, r: 30, fill: "none", stroke: "#fff", "stroke-width": 4 }, grupoSvg);
    c.style.transformOrigin = `${x}px ${y}px`;
    c.animate([{ transform: "scale(.6)", opacity: 0.9 }, { transform: "scale(1.8)", opacity: 0 }],
      { duration: d, easing: "ease-out", fill: "forwards" });
    quitarLuego(c, d);
  }

  // Un número que sube y se desvanece: +3, −1...
  function flotante(x, y, texto, clase) {
    if (!grupoSvg) return;
    const d = 1100 * ritmo();
    const t = svg("text", { x, y, class: `flotante ${clase}` }, grupoSvg);
    t.textContent = texto;
    t.animate([
      { transform: "translateY(4px) scale(.6)", opacity: 0 },
      { transform: "translateY(-6px) scale(1.15)", opacity: 1, offset: 0.2 },
      { transform: "translateY(-38px) scale(1)", opacity: 0 }],
    { duration: d, easing: "ease-out", fill: "forwards" });
    t.style.transformOrigin = `${x}px ${y}px`;
    quitarLuego(t, d);
  }

  function latido(nodo, fuerza = 1.3) {
    if (!nodo) return;
    nodo.animate([{ transform: "scale(1)" }, { transform: `scale(${fuerza})` }, { transform: "scale(1)" }],
      { duration: 380 * Math.max(0.6, ritmo()), easing: "ease-out" });
  }

  function temblor() {
    if (!lienzo) return;
    lienzo.animate([
      { transform: "translateX(0)" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" },
      { transform: "translateX(-4px)" }, { transform: "translateX(2px)" }, { transform: "translateX(0)" }],
    { duration: 380 });
  }

  let animCartel = null;
  function cartel(texto, fondo = "#8a3b12", tinta = "#fff", { grande = false, duracion = 1500 } = {}) {
    if (!cartelEl) return;
    cartelEl.textContent = texto;
    cartelEl.className = grande ? "grande" : "";
    cartelEl.style.background = fondo;
    cartelEl.style.color = tinta;
    if (animCartel) animCartel.cancel();
    const d = duracion * Math.max(0.6, ritmo());
    animCartel = cartelEl.animate([
      { opacity: 0, transform: "translate(-50%, -18px) scale(.85)" },
      { opacity: 1, transform: "translate(-50%, 0) scale(1.04)", offset: 0.1 },
      { opacity: 1, transform: "translate(-50%, 0) scale(1)", offset: 0.18 },
      { opacity: 1, transform: "translate(-50%, 0) scale(1)", offset: 0.85 },
      { opacity: 0, transform: "translate(-50%, -10px) scale(.97)" }],
    { duration: d, easing: "ease-out", fill: "forwards" });
  }

  // ====================================================================
  // Lo que usa app.js
  // ====================================================================

  // Se llama cada vez que se dibuja el mapa (al cargar y al guardar ajustes).
  function preparar(lienzoEl, capa, ancho, alto) {
    lienzo = lienzoEl;
    ANCHO = ancho;
    ALTO = alto;
    grupoSvg = svg("g", { id: "efectos" }, capa);
    if (!cartelEl) {
      cartelEl = document.createElement("div");
      cartelEl.id = "cartel";
      lienzo.appendChild(cartelEl);
    }
    dados3d.iniciar();
  }

  // c: {desde:[x,y], hasta:[x,y], atacante, defensor, da:[...], dd:[...], bajasA, bajasD}
  function combate(c) {
    const dur = 0.6 * ritmo(), espera = 1.1 * ritmo();
    const [x1, y1] = c.desde, [x2, y2] = c.hasta;
    if (!dados.activo) {
      sonido.bajas(c.bajasA, c.bajasD, 0);
      onda(x2, y2);
      return;
    }
    const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / dist, uy = (y2 - y1) / dist;   // hacia el defensor
    const px = -uy, py = ux;                              // de lado
    const k = Math.min(dist / 2, 110);
    const sep = LADO_DADO * 1.25, m = Math.max(c.da.length, c.dd.length);
    const margen = LADO_DADO * 1.6 + sep;
    const cx = Math.max(margen, Math.min(ANCHO - margen, x2 - ux * k));
    const cy = Math.max(margen, Math.min(ALTO - margen, y2 - uy * k));
    const piezas = [];
    const poner = (lado, i, color, valor, pierde) => {
      const o = (i - (m - 1) / 2) * sep, s = lado * LADO_DADO * 0.8;
      const x = cx + ux * s + px * o, y = cy + uy * s + py * o;
      // Cada uno tira desde su lado.
      piezas.push({ color, valor, pierde, x, y, ix: x + lado * ux * 170 + azar(-30, 30), iy: y + lado * uy * 170 + azar(-30, 30) });
    };
    c.da.forEach((v, i) => poner(-1, i, c.atacante, v, i < c.dd.length && v <= c.dd[i]));
    c.dd.forEach((v, i) => poner(1, i, c.defensor, v, i < c.da.length && c.da[i] > v));
    if (dados3d.listo) dados3d.tirar(piezas, dur, espera);
    else dados2d.tirar(piezas, dur, espera);
    sonido.bajas(c.bajasA, c.bajasD, dur);
    setTimeout(() => onda(x2, y2), dur * 1000);
  }

  return {
    preparar, combate, estallido, onda, flotante, latido, temblor, cartel, sonido, dados,
    confeti: (color) => dados3d.confeti(color),
    velocidad(v) { if (RITMO[v]) velocidad = v; },
  };
})();
