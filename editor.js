'use strict';

const $ = id => document.getElementById(id);
const canvas = $('drum');
const stage = $('stage');
const panel = $('panel');
const dialog = $('dialog');

const svg = name =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  icons[name].map(([tag, attrs]) =>
    '<' + tag + ' ' +
    Object.entries(attrs)
      .map(([k, v]) => k + '="' + v + '"')
      .join(' ') +
    '/>'
  ).join('') +
  '</svg>';

function decorate(root = document) {
  for (const el of root.querySelectorAll('[data-i]')) {
    if (!el.querySelector('svg')) {
      el.insertAdjacentHTML('afterbegin', svg(el.dataset.i));
    }

    if (el.title) {
      el.setAttribute('aria-label', el.title);
    }
  }
}

decorate();

let timer;

function notice(text, ms = 2800) {
  clearTimeout(timer);

  $('notice').textContent = text;
  $('notice').hidden = false;

  if (ms) {
    timer = setTimeout(() => {
      $('notice').hidden = true;
    }, ms);
  }
}

let renderer;

try {
  renderer = drumRenderer(canvas);
} catch (e) {
  notice(e.message, 0);
  throw e;
}

// CONFIGURACIÓN GENERAL

const uploadMB = 500;
const uploadLimit = uploadMB * 1024 * 1024;

const slots = {
  outer: 'Cilindro exterior',
  inner: 'Cilindro interior',
  left: 'Parche izquierdo',
  right: 'Parche derecho'
};

const parts = {
  hand: 'Platillo de golpe',
  base: 'Platillo base',
  support: 'Base de madera y resorte',
  rods: 'Tensores de mano',
  rims: 'Aros',
  left: 'Parche izquierdo',
  right: 'Parche derecho',
  shell: 'Cilindro',
  strip: 'Tiras LED'
};

const colors = {
  shell: 'Cilindro exterior',
  lining: 'Cilindro interior',
  rims: 'Aros y soporte'
};

const palette = {
  'Acero': '#bbc1c9',
  'Azul rey': '#0942cd',
  'Azul marino': '#071d5e',
  'Rojo': '#ec162f',
  'Blanco': '#fafcff',
  'Negro': '#171a23',
  'Gris': '#919eb1'
};

const isWrap = k => k === 'outer' || k === 'inner';

const blank = (preset = false) => ({
  preset,
  src: '',
  name: '',
  scale: 100,
  x: 0,
  y: 0,
  angle: 0,
  opacity: 100,
  fit: 'auto'
});

function defaults() {
  return {
    size: 24,

    colors: {
      shell: '#bbc1c9',
      lining: '#bbc1c9',
      rims: '#071d5e'
    },

    visible: Object.fromEntries(
      Object.keys(parts).map(k => [k, true])
    ),

    art: {
      outer: blank(),
      inner: blank(),
      left: blank(),
      right: blank()
    },

    linked: false,
    film: 13,
    led: false,
    pulse: false,
    power: 90,
    explode: false
  };
}

// CÁMARA

const home = {
  a: .73,
  b: .265,
  zoom: 1,
  x: 0,
  y: 0
};

const cam = {
  ...home,
  dark: false
};

const views = {
  'Perspectiva': [home.a, home.b],
  'Parche izquierdo': [0, 0],
  'Parche derecho': [Math.PI, 0],
  'Cilindro': [Math.PI / 2, 0],
  'Superior': [0, Math.PI / 2],
  'Desde abajo': [0, -Math.PI / 2],
  'Detalle de platillos': [1.15, .425, 2.75],
  'Detalle de tensor': [1.4, .225, 2.4]
};

let state = defaults();
let tab = 'art';
let edit = null;
let target = null;
let auto = false;
let spread = 0;
let light = 0;
let frame = 0;
let previous = 0;

let past = [];
let future = [];

const images = new Map();
const maps = {};

let anim = null;

// ANIMACIÓN DE DISEÑOS

function applyEffect(k) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    notice(
      'La reducción de movimiento está activa en tu dispositivo.'
    );
    return;
  }

  anim = {
    keys: (!isWrap(k) && state.linked)
      ? ['left', 'right']
      : [k],

    start: performance.now(),
    progress: 0
  };

  drawSoon();
}

// HISTORIAL

function remember() {
  past.push({
    ...state,

    colors: {
      ...state.colors
    },

    visible: {
      ...state.visible
    },

    art: Object.fromEntries(
      Object.entries(state.art)
        .map(([k, a]) => [k, { ...a }])
    )
  });

  if (past.length > 24) {
    past.shift();
  }

  future = [];
  historyButtons();
}

function historyButtons() {
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;

  for (const src of images.keys()) {
    const used = [state, ...past, ...future].some(s =>
      Object.values(s.art).some(a => a.src === src)
    );

    if (!used) {
      images.delete(src);
    }
  }
}

function historyStep(from, to) {
  if (!from.length) return;

  to.push(state);
  state = from.pop();

  refresh();
  historyButtons();
}

$('undo').onclick = () => historyStep(past, future);
$('redo').onclick = () => historyStep(future, past);

function change(fn) {
  remember();
  fn();
  refresh();
}

// DISEÑOS DE EJEMPLO COMPATIBLES CON PROYECTOS ANTIGUOS

function drawU(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s / 100, s / 100);

  const path = new Path2D(
    'M-50 -51H-9V-32H-16V20L-9 27H9L16 20V-32H9V-51H50V-32H44V31L23 51H-23L-44 31V-32H-50Z'
  );

  c.lineJoin = 'round';

  for (const [width, col] of [
    [10, '#041b5c'],
    [6, 'white']
  ]) {
    c.lineWidth = width;
    c.strokeStyle = col;
    c.stroke(path);
  }

  c.fillStyle = '#ed142c';
  c.fill(path);
  c.restore();
}

function star(c, x, y, size) {
  c.beginPath();

  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    const r = i % 2 ? size * .43 : size;

    c.lineTo(
      x + r * Math.sin(a),
      y - r * Math.cos(a)
    );
  }

  c.closePath();
  c.fill();
}

function preset(c, k, w, h) {
  if (k === 'left' || k === 'right') {
    c.save();

    c.scale(w / 1000, h / 1000);
    c.translate(500, 500);

    drawU(c, 0, 14, 438);

    c.fillStyle = '#fff';
    c.strokeStyle = '#071d5e';
    c.lineWidth = 10;
    c.lineJoin = 'round';

    const title = 'BANDA DE LA CHILE';

    c.font = '86px Impact, "Arial Black", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';

    const widths = Array.from(
      title,
      ch => c.measureText(ch).width + 6
    );

    const sum = widths.reduce((n, m) => n + m, 0);

    let cursor = -sum / 2;

    for (const [i, ch] of Array.from(title).entries()) {
      c.save();

      c.rotate(
        (cursor + widths[i] * .5) * 2.38 / sum
      );

      c.scale(Math.min(1, 825 / sum), 1);

      c.strokeText(ch, 0, -364);
      c.fillText(ch, 0, -364);

      c.restore();

      cursor += widths[i];
    }

    for (let i = -2; i <= 2; i++) {
      c.save();
      c.rotate(i * .24);
      c.fillStyle = '#fff';

      star(c, 0, 365, i === 0 ? 40 : 31);

      c.restore();
    }

    c.restore();
  } else {
    c.fillStyle = '#fff';
    c.fillRect(0, h * .352, w, h * .296);

    c.fillStyle = '#eb112f';
    c.fillRect(0, h * .389, w, h * .222);

    for (let i = 0; i <= 8; i++) {
      c.save();

      c.translate(w * i / 8, h * .5);
      c.rotate(-Math.PI / 2);

      drawU(c, 0, 0, h * .32);

      c.restore();
    }
  }
}

// AJUSTE AUTOMÁTICO DEL CILINDRO

function portraitStrip(pic) {
  return pic.height >= 2.5 * pic.width;
}

function resolveFit(a, pic, w, h) {
  if (!pic || a.fit !== 'auto') {
    return a.fit;
  }

  const aspect = portraitStrip(pic)
    ? pic.height / pic.width
    : pic.width / pic.height;

  // Las tiras largas corresponden a una sola vuelta.
  // Los motivos pequeños pueden repetirse.

  return aspect >= 4 || aspect / (w / h) >= .67
    ? 'single'
    : 'repeat';
}

function drawCylinder(c, pic, a, w, h) {
  const vertical = portraitStrip(pic);
  const fit = resolveFit(a, pic, w, h);

  const iw = vertical ? pic.height : pic.width;
  const ih = vertical ? pic.width : pic.height;

  const zoom = a.scale / 100;
  const repeat = fit === 'repeat';

  const copies = repeat
    ? Math.min(
        64,
        Math.max(2, Math.round((w * ih) / (h * iw)))
      )
    : 1;

  const step = w / copies;

  const scale = (
    fit === 'cover' || repeat
      ? Math.max
      : Math.min
  )(step / iw, h / ih);

  let pw = fit === 'wrap' ? step : iw * scale;
  let ph = fit === 'wrap' ? h : ih * scale;

  // Detectar y orientar correctamente las tiras verticales.

  if (vertical) {
    [pw, ph] = [ph, pw];
  }

  const rotation =
    (a.angle - (vertical ? 90 : 0)) *
    Math.PI / 180;

  const start = w * a.x / 100;

  // Aplicación circular sin superposición.

  for (
    let j = Math.floor(-start / step);
    j < Math.ceil((w - start) / step);
    j++
  ) {
    const x = start + j * step;

    const x0 = Math.round(x);
    const x1 = Math.round(x + step);

    c.save();

    c.beginPath();
    c.rect(x0, 0, x1 - x0, h);
    c.clip();

    c.translate(
      x + step / 2,
      h * (.5 + a.y / 100)
    );

    c.rotate(rotation);
    c.scale(zoom, zoom);

    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';

    c.drawImage(
      pic,
      -pw / 2,
      -ph / 2,
      pw,
      ph
    );

    // Extender los bordes junto a los aros.

    if (fit === 'single' && a.angle % 180 === 0) {
      const side = vertical ? pw : ph;
      const margin = (h - side) / 2;

      if (margin > .1 && margin <= side * .2) {
        for (const sign of [-1, 1]) {
          c.save();

          if (vertical) {
            c.translate(sign * pw, 0);
            c.scale(-1, 1);
          } else {
            c.translate(0, sign * ph);
            c.scale(1, -1);
          }

          c.beginPath();

          if (vertical) {
            c.rect(
              sign > 0
                ? pw / 2 - margin
                : -pw / 2,
              -ph / 2,
              margin,
              ph
            );
          } else {
            c.rect(
              -pw / 2,
              sign > 0
                ? ph / 2 - margin
                : -ph / 2,
              pw,
              margin
            );
          }

          c.clip();

          c.drawImage(
            pic,
            -pw / 2,
            -ph / 2,
            pw,
            ph
          );

          c.restore();
        }
      }
    }

    c.restore();
  }
}

// GENERACIÓN DE TEXTURAS

function makeMap(k) {
  const a = state.art[k];
  const wrap = isWrap(k);

  const map = maps[k] ??=
    document.createElement('canvas');

  const source = images.get(a.src);

  const limit = renderer.maxTexture || 4096;

  const required =
    source &&
    Math.max(source.width, source.height) > 4096
      ? 8192
      : 4096;

  let w = wrap
    ? Math.min(required, limit)
    : 1536;

  let h = wrap
    ? Math.round(
        w * 28 /
        (Math.PI * (state.size === 24 ? 60 : 65))
      )
    : w;

  if (!a.preset && !a.src) {
    w = h = 4;
  }

  map.width = w;
  map.height = h;

  const c = map.getContext('2d');

  c.globalAlpha = a.opacity / 100;

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';

  const pic = source;

  if (pic && wrap) {
    drawCylinder(c, pic, a, w, h);
  } else if (pic || a.preset) {
    const f = pic
      ? (
          a.fit === 'cover'
            ? Math.max
            : Math.min
        )(w / pic.width, h / pic.height)
      : 1;

    for (
      let i = wrap ? -2 : 0;
      i <= (wrap ? 2 : 0);
      i++
    ) {
      c.save();

      c.translate(
        w * (.5 + i + a.x / 100),
        h * (.5 + a.y / 100)
      );

      c.rotate(a.angle * Math.PI / 180);

      c.scale(
        a.scale / 100,
        a.scale / 100
      );

      if (pic) {
        c.drawImage(
          pic,
          -pic.width * f / 2,
          -pic.height * f / 2,
          pic.width * f,
          pic.height * f
        );
      } else {
        c.translate(-w / 2, -h / 2);
        preset(c, k, w, h);
      }

      c.restore();
    }
  }

  renderer.texture(k, map);
}

function paintMap(k) {
  if (!isWrap(k) && state.linked) {
    const other = k === 'left' ? 'right' : 'left';

    state.art[other] = {
      ...state.art[k]
    };

    makeMap(other);
  }

  makeMap(k);
  drawSoon();
}

// ACTUALIZACIÓN GENERAL

function refresh() {
  anim = null;

  if (refresh.size !== state.size) {
    renderer.build(state.size);
    refresh.size = state.size;
  }

  for (const k of Object.keys(slots)) {
    makeMap(k);
  }

  $('inches').textContent = state.size + '″';

  document.querySelectorAll('[data-size]')
    .forEach(b => {
      active(
        b,
        Number(b.dataset.size) === state.size
      );
    });

  showPanel();
  lights();
  drawSoon();
}

function active(b, isActive) {
  b.classList.toggle('on', isActive);
  b.setAttribute('aria-pressed', isActive);
}

function drawSoon() {
  if (!recording && !frame) {
    frame = requestAnimationFrame(tick);
  }
}

// MOTOR DE ANIMACIÓN

function tick(now) {
  frame = 0;

  const dt = Math.min(.05, (now - previous) * .001);

  previous = now;

  let moving = auto;

  if (auto) {
    cam.a += dt * .55;
  }

  const speed = 1 - Math.exp(-dt * 10);

  if (target) {
    let diff = 0;

    for (const [k, v] of Object.entries(target)) {
      cam[k] += (v - cam[k]) * speed;
      diff += Math.abs(v - cam[k]);
    }

    if (diff < .001) {
      Object.assign(cam, target);
      target = null;
    } else {
      moving = true;
    }
  }

  const power = state.led && state.visible.strip
    ? state.power / 100 * (
        state.pulse
          ? .64 + .36 * Math.sin(now * .004)
          : 1
      )
    : 0;

  const goal = state.explode ? 1 : 0;

  light += (power - light) * speed;
  spread += (goal - spread) * speed;

  if (
    Math.abs(light - power) > .001 ||
    Math.abs(spread - goal) > .001 ||
    (state.led && state.pulse && state.visible.strip)
  ) {
    moving = true;
  } else {
    spread = goal;
    light = power;
  }

  if (anim) {
    anim.progress = clamp(
      (now - anim.start) / 1550,
      0,
      1
    );

    if (anim.progress >= 1) {
      anim = null;
    } else {
      moving = true;
    }
  }

  const { scale, x, y } = renderer.render(
    state,
    cam,
    light,
    spread,
    anim
  );

  const w = 102 * scale / canvas.width * 100;
  const h = 23 * scale / canvas.height * 100;

  Object.assign($('shadow').style, {
    width: w + '%',
    height: h + '%',
    left: x * 100 + '%',
    top: y * 100 + '%',
    opacity:
      (1 - spread * .74) *
      (1 - Math.abs(Math.sin(cam.b)) * .72)
  });

  $('zoom').textContent =
    Math.round(cam.zoom * 100) + '%';

  if (moving) {
    drawSoon();
  }
}

let recording = false;

function resize() {
  if (recording) return;

  const factor = Math.min(
    2,
    Math.max(1.5, devicePixelRatio),
    2600 / Math.max(
      canvas.clientWidth,
      canvas.clientHeight
    )
  );

  canvas.width = Math.round(
    canvas.clientWidth * factor
  );

  canvas.height = Math.round(
    canvas.clientHeight * factor
  );

  drawSoon();
}

new ResizeObserver(resize).observe(canvas);

// ROTACIÓN AUTOMÁTICA

function spin(value) {
  auto = value;
  target = null;

  active($('spin'), auto);

  $('spin').innerHTML =
    svg(auto ? 'Pause' : 'Orbit') +
    (auto ? 'Pausar' : 'Girar 360°');

  drawSoon();
}

// CONTROL DE CÁMARA

function camera(a, b, detail = 1) {
  spin(false);

  target = {
    ...home,

    a: cam.a + Math.atan2(
      Math.sin(a - cam.a),
      Math.cos(a - cam.a)
    ),

    b
  };

  if (detail > 1) {
    const R = state.size === 24 ? 30 : 32.5;

    const isPlate = detail === 2.75;

    const y = (
      isPlate
        ? R + 7
        : (R + 1.92) * Math.cos(Math.PI / 8)
    ) - 5;

    const x = isPlate
      ? 0
      : (R + 1.92) * Math.sin(Math.PI / 8);

    const dist = 166 / Math.pow(detail, .42);

    const f = Math.min(
      canvas.clientWidth <= 600 ? 1.307 : 1.358,
      canvas.width / canvas.height * 1.79
    ) * (R === 30 ? 1 : .963) *
      Math.pow(detail, .58);

    const depth =
      dist -
      y * Math.sin(b) -
      x * Math.sin(a) * Math.cos(b);

    target.zoom = detail;

    target.x =
      -2 * f * x * Math.cos(a) /
      depth * canvas.height / canvas.width;

    target.y =
      -2 * f * (
        y * Math.cos(b) -
        x * Math.sin(a) * Math.sin(b)
      ) / depth;

    if (state.explode) {
      remember();
      state.explode = false;
      showPanel();
    }
  }

  $('angles').hidden = true;

  drawSoon();
}

const clamp = (n, lo, hi) =>
  Math.max(lo, Math.min(hi, n));

function zoom(value) {
  target = {
    zoom: clamp(value, .5, 3.6)
  };

  drawSoon();
}

function zoomBy(factor) {
  zoom((target?.zoom ?? cam.zoom) * factor);
}

$('more').onclick = () => zoomBy(1.2);
$('less').onclick = () => zoomBy(1 / 1.2);
$('zoom').onclick = () => zoom(1);

$('center').onclick = () =>
  camera(home.a, home.b);

$('spin').onclick = () => spin(!auto);

// MODO NOCTURNO

$('dark').onclick = () => {
  cam.dark = !cam.dark;

  stage.classList.toggle('night', cam.dark);

  $('dark').innerHTML =
    svg(cam.dark ? 'Sun' : 'Moon');

  active($('dark'), cam.dark);
  drawSoon();
};

// PANTALLA COMPLETA

$('full').onclick = () => {
  const big = stage.classList.toggle('big');

  $('full').innerHTML =
    svg(big ? 'Minimize' : 'Maximize');

  $('full').title =
    big ? 'Reducir visor' : 'Ampliar visor';

  document.body.style.overflow =
    big ? 'hidden' : '';
};

for (const [label, v] of Object.entries(views)) {
  const b = document.createElement('button');

  b.textContent = label;
  b.onclick = () => camera(...v);

  $('angles').append(b);
}

$('views').onclick = () => {
  $('angles').hidden = !$('angles').hidden;
};

document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#views,#angles')) {
    $('angles').hidden = true;
  }
});

// CONTROLES TÁCTILES Y RATÓN

const pointers = new Map();

function distance() {
  const [a, b] = pointers.values();

  return Math.hypot(
    a.x - b.x,
    a.y - b.y
  );
}

canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId);

  pointers.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY
  });

  spin(false);
};

canvas.onpointermove = e => {
  const old = pointers.get(e.pointerId);

  if (!old) return;

  const prev = pointers.size === 2
    ? distance()
    : 0;

  const dx = e.clientX - old.x;
  const dy = e.clientY - old.y;

  pointers.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY
  });

  if (
    pointers.size === 2 ||
    e.shiftKey ||
    e.buttons === 2
  ) {
    if (prev > 0) {
      cam.zoom = clamp(
        cam.zoom * distance() / prev,
        .5,
        3.6
      );
    }

    const f = pointers.size === 2 ? 1 : 2;

    cam.x = clamp(
      cam.x + f * dx / canvas.clientWidth,
      -1.6,
      1.6
    );

    cam.y = clamp(
      cam.y - f * dy / canvas.clientHeight,
      -3,
      3
    );
  } else {
    cam.a -= dx * .009;

    cam.b = clamp(
      cam.b + dy * .009,
      -Math.PI / 2,
      Math.PI / 2
    );
  }

  drawSoon();
};

canvas.onlostpointercapture =
canvas.onpointerup =
canvas.onpointercancel =
  e => pointers.delete(e.pointerId);

canvas.oncontextmenu = e => e.preventDefault();

canvas.onwheel = e => {
  e.preventDefault();

  zoomBy(
    Math.exp(
      -clamp(e.deltaY, -200, 200) * .0017
    )
  );
};

canvas.ondblclick = () => $('center').click();

// TECLADO

document.addEventListener('keydown', e => {
  if (dialog.open) return;

  if (e.key === 'Escape') {
    if (!$('angles').hidden) {
      $('angles').hidden = true;
    } else if (stage.classList.contains('big')) {
      $('full').click();
    }
  }

  if (e.ctrlKey || e.metaKey) {
    if (['y', 'z'].includes(e.key.toLowerCase())) {
      e.preventDefault();

      $(
        e.shiftKey || e.key.toLowerCase() === 'y'
          ? 'redo'
          : 'undo'
      ).click();
    }
  } else if (e.target === canvas) {
    const delta = {
      ArrowRight: [-.12, 0],
      ArrowLeft: [.12, 0],
      ArrowUp: [0, .12],
      ArrowDown: [0, -.12]
    }[e.key];

    if (delta) {
      e.preventDefault();

      spin(false);

      cam.a += delta[0];

      cam.b = clamp(
        cam.b + delta[1],
        -Math.PI / 2,
        Math.PI / 2
      );

      drawSoon();
    }

    if (e.key === '+' || e.key === '=') {
      zoomBy(1.2);
    }

    if (e.key === '-') {
      zoomBy(1 / 1.2);
    }
  }
});

// COMPONENTES DE INTERFAZ

function el(tag, css = '', html = '') {
  const item = document.createElement(tag);

  item.className = css;
  item.innerHTML = html;

  return item;
}

function btn(label, icon, fn, css = 'rowbtn') {
  const b = el(
    'button',
    css,
    (icon ? svg(icon) : '') + label
  );

  b.onclick = fn;

  return b;
}

function section(name) {
  const s = el(
    'section',
    '',
    name ? '<h3>' + name + '</h3>' : ''
  );

  panel.append(s);

  return s;
}

function toggle(label, on, update, css = 'switch') {
  const line = el(
    'label',
    css,
    label + '<input type="checkbox" role="switch">'
  );

  const input = line.querySelector('input');

  input.checked = on;

  input.onchange = () => {
    remember();
    update(input.checked);
    drawSoon();
  };

  return line;
}

function slider(name, min, max, val, suffix, update) {
  const line = el(
    'label',
    'range',
    '<span class="row">' +
      name +
      '<output>' +
      val +
      suffix +
      '</output></span>' +
      '<input type="range" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      val +
      '">'
  );

  const input = line.querySelector('input');

  let changing = false;

  input.oninput = () => {
    if (!changing) {
      remember();
      changing = true;
    }

    line.querySelector('output').textContent =
      input.value + suffix;

    update(+input.value);
    drawSoon();
  };

  input.onchange = () => {
    changing = false;
  };

  return line;
}

// ILUMINACIÓN LED

function lights() {
  $('led').checked = state.led;

  const options = $('light-options');

  options.replaceChildren();
  options.hidden = !state.led;

  if (state.led) {
    options.append(
      slider(
        'Intensidad',
        0,
        100,
        state.power,
        '%',
        v => state.power = v
      ),

      toggle(
        'Efecto de pulso',
        state.pulse,
        v => state.pulse = v
      )
    );
  }
}

$('led').onchange = () => {
  remember();

  state.led = $('led').checked;

  if (state.led) {
    state.visible.strip = true;
  }

  lights();

  if (tab === 'parts') {
    showPanel();
  }

  drawSoon();
};

// MINIATURAS Y PREVISUALIZACIÓN

function thumbnail(k, large = false) {
  const box = el(
    'span',
    large ? 'preview' : 'thumb'
  );

  const a = state.art[k];

  if (a.src || a.preset) {
    const c = el('canvas');

    c.width = large ? 700 : 120;
    c.height = large ? 300 : 120;

    const ctx = c.getContext('2d');

    const pic = (
      large && isWrap(k)
        ? maps[k]
        : images.get(a.src)
    ) || maps[k];

    const scale = Math.min(
      c.width / pic.width,
      c.height / pic.height
    );

    if (!large && a.preset && isWrap(k)) {
      ctx.fillStyle = state.colors.shell;

      ctx.fillRect(0, 9, 120, 102);

      ctx.drawImage(
        pic,
        pic.width / 16,
        0,
        pic.width / 8,
        pic.height,
        0,
        9,
        120,
        102
      );
    } else {
      const w = pic.width * scale;
      const h = pic.height * scale;

      if (large && isWrap(k)) {
        ctx.fillStyle = state.colors[
          k === 'inner' ? 'lining' : 'shell'
        ];

        ctx.fillRect(
          0,
          (300 - h) / 2,
          700,
          h
        );
      }

      ctx.drawImage(
        pic,
        (c.width - w) / 2,
        (c.height - h) / 2,
        w,
        h
      );
    }

    box.append(c);
  } else {
    box.innerHTML = svg(
      isWrap(k) ? 'Cylinder' : 'Circle'
    );
  }

  return box;
}

// SUBIDA DE DISEÑOS

let uploadKey;

function pick(k) {
  uploadKey = k;

  $('file').value = '';
  $('file').click();
}

function dropArea(b, k) {
  b.ondragover = e => {
    e.preventDefault();
    b.classList.add('drag');
  };

  b.ondragleave = () => {
    b.classList.remove('drag');
  };

  b.ondrop = e => {
    e.preventDefault();

    b.classList.remove('drag');

    upload(k, e.dataTransfer.files[0]);
  };
}

function slotRow(k) {
  const a = state.art[k];
  const has = a.src || a.preset;

  const row = el('div', 'upload');

  const b = btn(
    '',
    '',
    () => {
      if (has) {
        edit = k;
        showPanel();

        if (k === 'right') {
          camera(Math.PI - .38, .1);
        }
      } else {
        pick(k);
      }
    },
    'slot'
  );

  const meta = el(
    'span',
    'meta',
    slots[k] + '<small></small>'
  );

  meta.lastChild.textContent = a.src
    ? a.name
    : a.preset
      ? 'Banda de la Chile'
      : isWrap(k)
        ? 'Sin diseño'
        : 'Transparente';

  b.append(thumbnail(k), meta);

  const replace = btn(
    '',
    'Upload',
    () => pick(k),
    'replace'
  );

  replace.title = 'Subir diseño · ' + slots[k];

  replace.setAttribute(
    'aria-label',
    replace.title
  );

  row.append(b, replace);

  dropArea(row, k);

  return row;
}

// PANEL PRINCIPAL

function showPanel() {
  for (const b of document.querySelectorAll('[data-tab]')) {
    active(b, b.dataset.tab === tab);
  }

  panel.replaceChildren();

  if (tab === 'art') {
    if (edit) {
      const k = edit;
      const a = state.art[k];
      const wrap = isWrap(k);

      const s = section('');

      let preview = thumbnail(k, true);

      s.append(
        btn(
          'Volver a diseños',
          'ChevronLeft',
          () => {
            edit = null;
            showPanel();
          },
          'back'
        ),

        el('h3', 'sub', slots[k]),

        preview
      );

      const actions = el('div', 'row');

      actions.append(
        btn(
          a.src || a.preset
            ? 'Reemplazar'
            : 'Subir diseño',
          'Upload',
          () => pick(k),
          'primary'
        )
      );

      if (a.src || a.preset) {
        actions.append(
          btn(
            'Quitar',
            'Trash2',
            () => {
              remember();

              state.art[k] = blank();

              paintMap(k);

              edit = null;

              showPanel();
            },
            'danger'
          )
        );
      }

      s.append(actions);

      dropArea(s, k);

      if (a.src || a.preset) {
        s.append(
          btn(
            'Animar diseño',
            'Play',
            () => applyEffect(k)
          )
        );

        if (k === 'inner') {
          s.append(
            btn(
              state.visible.left
                ? 'Abrir para ver el interior'
                : 'Colocar parche izquierdo',

              'Eye',

              () => {
                change(() => {
                  state.visible.left =
                    !state.visible.left;
                });

                camera(.82, .09);
              }
            )
          );
        }

        if (a.src) {
          const modes = el('div', 'seg fit');

          const availableModes = wrap
            ? [
                ['auto', 'Auto'],
                ['wrap', 'Envolver'],
                ['repeat', 'Repetir'],
                ['contain', 'Ajustar'],
                ['cover', 'Cubrir']
              ]
            : [
                ['contain', 'Ajustar'],
                ['cover', 'Cubrir']
              ];

          for (const [id, label] of availableModes) {
            const b = btn(
              label,
              '',
              () => {
                remember();

                a.fit = id;

                paintMap(k);
                showPanel();
              },
              ''
            );

            active(
              b,
              (
                !wrap &&
                (a.fit === 'wrap' || a.fit === 'auto')
                  ? 'contain'
                  : a.fit
              ) === id
            );

            modes.append(b);
          }

          s.append(modes);
        }

        const controls = [
          ['scale', 'Escala', 10, 250, '%'],

          [
            'x',
            wrap
              ? 'Desplazamiento circular'
              : 'Horizontal',
            -50,
            50,
            '%'
          ],

          ['y', 'Vertical', -50, 50, '%'],
          ['angle', 'Rotación', -180, 180, '°'],
          ['opacity', 'Opacidad', 0, 100, '%']
        ];

        for (const [
          id,
          title,
          min,
          max,
          unit
        ] of controls) {
          s.append(
            slider(
              title,
              min,
              max,
              a[id],
              unit,

              v => {
                a[id] = v;

                paintMap(k);

                const fresh = thumbnail(k, true);

                preview.replaceWith(fresh);
                preview = fresh;
              }
            )
          );
        }

        s.append(
          btn(
            'Restablecer ajustes',
            'RotateCcw',

            () => {
              remember();

              state.art[k] = {
                ...blank(a.preset),
                src: a.src,
                name: a.name
              };

              paintMap(k);
              showPanel();
            },

            'rowbtn sub'
          )
        );
      }

      if (!wrap && state.linked) {
        s.append(
          el(
            'p',
            '',
            'Los cambios se aplican a ambos parches.'
          )
        );
      }
    } else {
      section('Cilindro').append(
        slotRow('outer'),
        slotRow('inner')
      );

      const patches = section('Parches');

      patches.append(
        slotRow('left'),
        slotRow('right')
      );

      const label = toggle(
        'Usar el mismo diseño en ambos',

        state.linked,

        value => {
          const link = k => {
            state.linked = true;

            paintMap(k);
            showPanel();
          };

          if (!value) {
            state.linked = false;
            return;
          }

          const has = k =>
            state.art[k].src ||
            state.art[k].preset;

          if (has('left') && has('right')) {
            label.firstElementChild.checked = false;

            modal(
              '¿Qué diseño quieres conservar?',

              el(
                'p',
                '',
                'El diseño elegido se aplicará a los dos parches.'
              ),

              ...['left', 'right'].map(k =>
                btn(
                  slots[k],
                  'Disc3',

                  () => {
                    dialog.close();
                    link(k);
                  }
                )
              )
            );
          } else {
            link(has('right') ? 'right' : 'left');
          }
        },

        'link'
      );

      label.prepend(label.lastElementChild);

      patches.append(
        label,

        el(
          'p',
          'formats',
          'PNG, JPG, WebP o PDF · Hasta ' +
          uploadMB +
          ' MB por archivo'
        )
      );
    }
  }

  // COLORES

  else if (tab === 'paint') {
    for (const [key, label] of Object.entries(colors)) {
      const s = section(label);

      const swatches = el('div', 'colors');

      for (const [name, col] of Object.entries(palette)) {
        const b = btn(
          '',
          '',

          () => {
            remember();

            state.colors[key] = col;

            showPanel();
            drawSoon();
          },

          ''
        );

        b.setAttribute(
          'aria-label',
          name + ' · ' + label
        );

        b.title = name;

        active(b, state.colors[key] === col);

        b.style.setProperty('--c', col);

        swatches.append(b);
      }

      const custom = el(
        'label',
        '',
        '<input type="color" aria-label="Color personalizado de ' +
        label +
        '" value="' +
        state.colors[key] +
        '">'
      );

      const input = custom.firstChild;

      let changing = false;

      input.oninput = () => {
        if (!changing) {
          remember();
          changing = true;
        }

        state.colors[key] = input.value;

        drawSoon();
      };

      input.onchange = () => showPanel();

      swatches.append(custom);

      s.append(swatches);
    }

    section('Paños transparentes').append(
      slider(
        'Opacidad del paño',
        0,
        100,
        state.film,
        '%',

        v => state.film = v
      ),

      el(
        'p',
        'sub',
        'Los diseños opacos cubren el color de fondo. Puedes ajustar su opacidad en Diseños.'
      )
    );
  }

  // PIEZAS DESMONTABLES

  else {
    const s = section('');

    s.append(
      toggle(
        'Vista desarmada',
        state.explode,

        v => {
          state.explode = v;

          if (v) {
            camera(1.03, .22);
          }
        }
      )
    );

    const list = section('Piezas visibles');

    list.className = 'parts';

    for (const [key, label] of Object.entries(parts)) {
      list.append(
        toggle(
          label,

          state.visible[key],

          v => {
            state.visible[key] = v;

            if (key === 'strip' && !v) {
              state.led = false;
              lights();
            }
          }
        )
      );
    }

    list.append(
      btn(
        'Volver a armar',
        'Combine',

        () => change(() => {
          state.explode = false;
          state.visible = defaults().visible;

          camera(home.a, home.b);
        }),

        'rowbtn sub'
      )
    );
  }
}

// NAVEGACIÓN

for (const b of document.querySelectorAll('[data-tab]')) {
  b.onclick = () => {
    edit = null;
    tab = b.dataset.tab;

    showPanel();
  };
}

for (const b of document.querySelectorAll('[data-size]')) {
  b.onclick = () => {
    if (state.size !== +b.dataset.size) {
      change(() => {
        state.size = +b.dataset.size;
      });
    }
  };
}

// VENTANAS MODALES

function modal(title, ...items) {
  dialog.querySelector('h2').textContent = title;

  $('content').replaceChildren(...items);

  dialog.showModal();
}

dialog.querySelector('button').onclick =
  () => dialog.close();

$('reset').onclick = () => modal(
  'Restablecer el murguero',

  el(
    'p',
    '',
    'Se recuperarán las piezas, los colores y los diseños iniciales.'
  ),

  btn(
    'Restablecer todo',
    'RotateCcw',

    () => {
      dialog.close();

      edit = null;
      tab = 'art';

      change(() => state = defaults());

      if (cam.dark) {
        $('dark').click();
      }

      camera(home.a, home.b);
    },

    'primary'
  )
);

// INICIALIZACIÓN

refresh();
resize();
historyButtons();

// LECTURA DE IMÁGENES

function readImage(pic) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);

    img.onerror = () => reject(
      Error('No se pudo abrir la imagen.')
    );

    img.src = pic;
  });
}

function dataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();

    r.onload = () => resolve(r.result);

    r.onerror = () => reject(
      Error('No se pudo leer el archivo.')
    );

    r.readAsDataURL(file);
  });
}

// MOTOR PDF.JS

let pdfModule;

function pdfReader() {
  if (!pdfModule) {
    const url = data => URL.createObjectURL(
      new Blob(
        [
          Uint8Array.from(
            atob(data),
            ch => ch.charCodeAt(0)
          )
        ],

        {
          type: 'text/javascript'
        }
      )
    );

    pdfModule = import(url(PDF_SOURCE))
      .then(lib => {
        lib.GlobalWorkerOptions.workerSrc =
          url(PDF_WORKER);

        return lib;
      });
  }

  return pdfModule;
}

// SELECTOR DE PÁGINAS PDF

function pageChoice(doc) {
  return new Promise(resolve => {
    const picker = el('div', 'pdf-picker');

    const preview = el(
      'canvas',
      'pdf-preview'
    );

    const input = el('input');

    input.type = 'number';
    input.min = '1';
    input.max = String(doc.numPages);
    input.value = '1';

    input.setAttribute(
      'aria-label',
      'Página del PDF'
    );

    const back = btn(
      '',
      'ChevronLeft',
      () => move(-1),
      ''
    );

    const forward = btn(
      '',
      'ChevronRight',
      () => move(1),
      ''
    );

    back.title = 'Anterior';
    forward.title = 'Siguiente';

    const apply = btn(
      'Aplicar página',
      'Check',

      () => {
        picked = Number(input.value);
        dialog.close();
      },

      'primary'
    );

    const status = el('p', 'pdf-status');

    picker.append(
      back,
      input,
      el('span', '', 'de ' + doc.numPages),
      forward
    );

    let picked = 0;
    let rendering;
    let seq = 0;

    function move(delta) {
      input.value = String(
        clamp(
          (Number(input.value) || 1) + delta,
          1,
          doc.numPages
        )
      );

      show();
    }

    async function show() {
      const num = Number(input.value);
      const token = ++seq;

      rendering?.cancel();

      apply.disabled = true;
      back.disabled = num <= 1;
      forward.disabled = num >= doc.numPages;

      if (
        !Number.isInteger(num) ||
        num < 1 ||
        num > doc.numPages
      ) {
        status.textContent = 'Elige una página válida.';
        return;
      }

      status.textContent = 'Cargando página…';

      try {
        const page = await doc.getPage(num);

        if (token !== seq) return;

        const bounds = page.getViewport({
          scale: 1
        });

        const viewport = page.getViewport({
          scale: Math.min(
            690 / bounds.width,
            460 / bounds.height
          )
        });

        preview.width = Math.ceil(viewport.width);
        preview.height = Math.ceil(viewport.height);

        rendering = page.render({
          canvasContext: preview.getContext('2d'),
          viewport,
          background: 'rgba(0,0,0,0)'
        });

        await rendering.promise;

        if (token === seq) {
          status.textContent = '';
          apply.disabled = false;
        }
      } catch {
        if (token === seq) {
          status.textContent =
            'No se pudo mostrar esa página.';
        }
      }
    }

    input.oninput = show;

    input.onkeydown = e => {
      if (e.key === 'Enter' && !apply.disabled) {
        apply.click();
      }
    };

    dialog.addEventListener(
      'close',

      () => {
        seq++;

        rendering?.cancel();

        resolve(picked);
      },

      {
        once: true
      }
    );

    modal(
      'Elegir página del PDF',
      preview,
      picker,
      status,
      apply
    );

    show();
  });
}

// OPTIMIZACIÓN DE IMÁGENES

const previewPixels = 16 * 1024 * 1024;

function previewScale(width, height, max) {
  return Math.min(
    max / Math.max(width, height),
    Math.sqrt(previewPixels / (width * height))
  );
}

async function previewURL(canvas) {
  const blob = await new Promise(resolve => {
    canvas.toBlob(
      resolve,
      'image/webp',
      .97
    );
  });

  if (!blob) {
    throw Error(
      'No se pudo preparar la vista previa. Prueba con una resolución menor.'
    );
  }

  return dataURL(blob);
}

async function imageArtwork(file, max) {
  const url = URL.createObjectURL(file);

  let pic;
  let bitmap;
  let canvas;

  try {
    pic = await readImage(url);

    const width = pic.naturalWidth;
    const height = pic.naturalHeight;

    if (!width || !height) {
      throw Error(
        'No se pudo leer el tamaño de la imagen.'
      );
    }

    const scale = Math.min(
      1,
      previewScale(width, height, max)
    );

    if (
      scale === 1 &&
      file.size <= 9 * 1024 * 1024 &&
      /^image\/(png|jpeg|webp)$/.test(file.type)
    ) {
      return {
        src: await dataURL(file),
        name: file.name
      };
    }

    const w = Math.max(
      1,
      Math.round(width * scale)
    );

    const h = Math.max(
      1,
      Math.round(height * scale)
    );

    canvas = el('canvas');

    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');

    ctx.imageSmoothingQuality = 'high';

    if (
      scale < 1 &&
      typeof createImageBitmap === 'function'
    ) {
      try {
        bitmap = await createImageBitmap(file, {
          resizeWidth: w,
          resizeHeight: h,
          resizeQuality: 'high',
          imageOrientation: 'from-image'
        });
      } catch {
        // Se utilizará la imagen local directamente.
      }
    }

    ctx.drawImage(
      bitmap || pic,
      0,
      0,
      w,
      h
    );

    if (bitmap) {
      bitmap.close();
      bitmap = null;
    }

    return {
      src: await previewURL(canvas),
      name: file.name
    };
  } finally {
    bitmap?.close();

    URL.revokeObjectURL(url);

    if (pic) {
      pic.removeAttribute('src');
    }

    if (canvas) {
      canvas.width = canvas.height = 0;
    }
  }
}

// LECTURA DE PDF GRANDES POR BLOQUES

async function pdfInput(file, lib, onFailure) {
  const chunk = 256 * 1024;

  if (file.size <= 8 * 1024 * 1024) {
    return {
      data: new Uint8Array(
        await file.arrayBuffer()
      )
    };
  }

  class LocalRanges extends lib.PDFDataRangeTransport {
    stopped = false;

    async requestDataRange(begin, end) {
      try {
        const bytes = new Uint8Array(
          await file.slice(begin, end).arrayBuffer()
        );

        if (bytes.length !== end - begin) {
          throw Error(
            'Lectura incompleta del PDF.'
          );
        }

        if (!this.stopped) {
          this.onDataRange(begin, bytes);
        }
      } catch (e) {
        if (!this.stopped) {
          this.abort();
          onFailure(e);
        }
      }
    }

    abort() {
      this.stopped = true;
    }
  }

  const first = new Uint8Array(
    await file.slice(0, chunk).arrayBuffer()
  );

  return {
    range: new LocalRanges(
      file.size,
      first,
      true
    ),

    length: file.size,
    rangeChunkSize: chunk,
    disableRange: false,
    disableStream: true
  };
}

// CONVERSIÓN DEL PDF EN TEXTURA

async function pdfArtwork(file, max) {
  let job;

  try {
    const lib = await pdfReader();

    const input = await pdfInput(
      file,
      lib,

      () => {
        if (
          dialog.open &&
          dialog.querySelector('.pdf-picker')
        ) {
          dialog.close();
        }

        job?.destroy();
      }
    );

    job = lib.getDocument({
      ...input,
      isEvalSupported: false,
      useSystemFonts: true,
      useWasm: false,
      disableAutoFetch: true,
      stopAtErrors: false
    });

    const doc = await job.promise;

    const num = doc.numPages === 1
      ? 1
      : await pageChoice(doc);

    if (!num) return null;

    const page = await doc.getPage(num);

    const box = page.getViewport({
      scale: 1
    });

    const viewport = page.getViewport({
      scale: previewScale(
        box.width,
        box.height,
        max
      )
    });

    const target = el('canvas');

    target.width = Math.ceil(viewport.width);
    target.height = Math.ceil(viewport.height);

    await page.render({
      canvasContext: target.getContext('2d'),
      viewport,
      background: 'rgba(0,0,0,0)'
    }).promise;

    const src = await previewURL(target);

    target.width = target.height = 0;

    return {
      src,

      name: file.name + (
        doc.numPages > 1
          ? ' · pág. ' + num
          : ''
      )
    };
  } catch (error) {
    console.warn('PDF', error);

    throw Error(
      error.name === 'PasswordException'
        ? 'Abre una copia del PDF sin contraseña.'
        : 'No se pudo abrir el PDF. Verifica el archivo o prueba un PNG.'
    );
  } finally {
    await job?.destroy();
  }
}

// CARGA DE ARCHIVOS HASTA 500 MB

let uploading = false;

async function upload(k, file) {
  if (!file) return;

  if (uploading) {
    notice(
      'Espera a que termine de cargar el diseño anterior.'
    );

    return;
  }

  uploading = true;

  try {
    const pdf =
      file.type === 'application/pdf' ||
      /\.pdf$/i.test(file.name);

    if (file.size > uploadLimit) {
      throw Error(
        'El archivo supera el límite de ' +
        uploadMB +
        ' MB.'
      );
    }

    if (
      !pdf &&
      !/^image\/(png|jpeg|webp)$/.test(file.type)
    ) {
      throw Error(
        'Usa un archivo PNG, JPG, WebP o PDF.'
      );
    }

    notice(
      pdf
        ? 'Abriendo PDF…'
        : 'Preparando tu diseño…',
      0
    );

    const max = isWrap(k)
      ? Math.min(8192, renderer.maxTexture)
      : 2304;

    const asset = pdf
      ? await pdfArtwork(file, max)
      : await imageArtwork(file, max);

    if (!asset) {
      $('notice').hidden = true;
      return;
    }

    const src = asset.src;
    const pic = await readImage(src);

    remember();

    images.set(src, pic);

    state.art[k] = {
      ...blank(),
      src,
      name: asset.name
    };

    state.visible[
      isWrap(k) ? 'shell' : k
    ] = true;

    tab = 'art';
    edit = k;

    paintMap(k);
    showPanel();

    if (k === 'outer') {
      camera(1.38, .15);
    } else if (k === 'inner') {
      camera(.93, .08);
    } else {
      camera(
        k === 'left' ? 0 : Math.PI,
        0
      );
    }

    $('notice').hidden = true;

    applyEffect(k);

    if (innerWidth <= 800) {
      window.scrollTo(
        0,
        document.querySelector('header').offsetHeight
      );
    }
  } catch (e) {
    notice(e.message);
  } finally {
    uploading = false;
    $('file').value = '';
  }
}

$('file').onchange = () => {
  upload(
    uploadKey,
    $('file').files[0]
  );
};

// DESCARGAS

function download(blob, filename) {
  const url = URL.createObjectURL(blob);

  const a = el('a');

  a.href = url;
  a.download = filename;

  document.body.append(a);

  a.click();
  a.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
}

function filename() {
  return 'Murguero-' +
    state.size +
    '-Banda-de-la-Chile';
}

// GUARDAR PROYECTO

function saveProject() {
  dialog.close();

  const project = {
    version: 1,
    model: state
  };

  download(
    new Blob(
      [JSON.stringify(project)],
      {
        type: 'application/json'
      }
    ),

    filename() + '.json'
  );
}

// ABRIR PROYECTO

async function openProject(file) {
  if (!file) return;

  try {
    if (file.size > 120 * 1024 * 1024) {
      throw Error();
    }

    const obj = JSON.parse(await file.text());

    if (obj.version !== 1) {
      throw Error();
    }

    const next = defaults();
    const s = obj.model;

    function assign(dest, source, key, valid) {
      if (!valid(source[key])) {
        throw Error();
      }

      dest[key] = source[key];
    }

    const num = (lo, hi) => v =>
      Number.isFinite(v) &&
      v >= lo &&
      v <= hi;

    const bool = v => typeof v === 'boolean';

    assign(
      next,
      s,
      'size',
      v => [24, 26].includes(v)
    );

    for (const k of [
      'pulse',
      'led',
      'linked',
      'explode'
    ]) {
      assign(next, s, k, bool);
    }

    for (const k of ['film', 'power']) {
      assign(next, s, k, num(0, 100));
    }

    for (const k in colors) {
      assign(
        next.colors,
        s.colors,
        k,

        v => typeof v === 'string' &&
          /^#[\da-f]{6}$/i.test(v)
      );
    }

    for (const k in parts) {
      assign(
        next.visible,
        s.visible,
        k,
        bool
      );
    }

    const incoming = new Map();

    for (const k in slots) {
      const a = s.art[k];
      const b = next.art[k];

      assign(b, a, 'preset', bool);

      assign(
        b,
        a,
        'scale',
        num(10, 250)
      );

      assign(
        b,
        a,
        'opacity',
        num(0, 100)
      );

      for (const t of ['x', 'y']) {
        assign(
          b,
          a,
          t,
          num(-50, 50)
        );
      }

      assign(
        b,
        a,
        'angle',
        num(-180, 180)
      );

      assign(
        b,
        a,
        'fit',

        v => [
          'auto',
          'wrap',
          'repeat',
          'contain',
          'cover'
        ].includes(v)
      );

      assign(
        b,
        a,
        'name',

        v => typeof v === 'string' &&
          v.length <= 1024
      );

      assign(
        b,
        a,
        'src',

        v => typeof v === 'string' &&
          (
            !v ||
            /^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(v)
          )
      );

      if (b.src && !incoming.has(b.src)) {
        const pic = await readImage(b.src);

        if (
          Math.max(pic.width, pic.height) > 8192
        ) {
          throw Error();
        }

        incoming.set(b.src, pic);
      }
    }

    if (next.linked) {
      next.art.right = {
        ...next.art.left
      };
    }

    remember();

    for (const [key, pic] of incoming) {
      images.set(key, pic);
    }

    edit = null;
    tab = 'art';
    state = next;

    refresh();

    camera(home.a, home.b);

    notice('Proyecto cargado');
  } catch {
    notice(
      'Proyecto no válido. Usa un JSON exportado desde este visor.'
    );
  }
}

$('load').onchange = () => {
  openProject($('load').files[0]);
};

// COMPOSICIÓN DE IMAGEN Y SOMBRAS

function composite(
  ctx,
  transparent = false,
  clipShadow = null
) {
  const {
    width: w,
    height: h
  } = ctx.canvas;

  ctx.clearRect(0, 0, w, h);

  if (!transparent) {
    const gradient = ctx.createRadialGradient(
      w / 2,
      h * .4,
      0,
      w / 2,
      h * .4,
      Math.max(w, h) * .8
    );

    gradient.addColorStop(
      0,
      cam.dark ? '#283044' : '#ffffff'
    );

    gradient.addColorStop(
      1,
      cam.dark ? '#090d18' : '#e6eaf2'
    );

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    const style = clipShadow || $('shadow').style;

    ctx.save();

    ctx.translate(
      parseFloat(style.left) * w / 100,
      parseFloat(style.top) * h / 100
    );

    ctx.scale(
      parseFloat(style.width) * w / 200,
      parseFloat(style.height) * h / 200
    );

    const shadow = ctx.createRadialGradient(
      0, 0, 0,
      0, 0, 1
    );

    shadow.addColorStop(0, '#09143162');
    shadow.addColorStop(1, '#0c1a3c00');

    ctx.globalAlpha = +style.opacity;

    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);

    ctx.restore();
  }

  ctx.drawImage(canvas, 0, 0, w, h);
}

// EXPORTAR PNG

function photo(transparent) {
  dialog.close();

  const factor = Math.min(
    3200 / Math.max(
      canvas.clientWidth,
      canvas.clientHeight
    ),
    5
  );

  const pic = el('canvas');

  pic.width = canvas.width = Math.round(
    canvas.clientWidth * factor
  );

  pic.height = canvas.height = Math.round(
    canvas.clientHeight * factor
  );

  try {
    renderer.render(
      state,
      cam,
      light,
      spread
    );

    composite(
      pic.getContext('2d'),
      transparent
    );

    pic.toBlob(
      blob => {
        if (blob) {
          download(
            blob,
            filename() +
              (transparent ? '-transparente' : '') +
              '.png'
          );
        } else {
          notice('No se pudo crear la captura.');
        }
      },

      'image/png'
    );
  } finally {
    resize();
  }
}

// MENÚ DE EXPORTACIÓN

$('export').onclick = () => modal(
  'Exportar y guardar',

  btn(
    'Imagen de estudio · PNG',
    'Camera',
    () => photo(false)
  ),

  btn(
    'Imagen sin fondo · PNG',
    'Image',
    () => photo(true)
  ),

  ...(
    videoFormat()
      ? [
          btn(
            'Video 360° · 8 segundos',
            'Play',
            recordTurn
          )
        ]
      : []
  ),

  btn(
    'Guardar proyecto · JSON',
    'FileDown',
    saveProject
  ),

  btn(
    'Abrir proyecto · JSON',
    'FolderOpen',

    () => {
      dialog.close();

      $('load').value = '';
      $('load').click();
    }
  ),

  el(
    'p',
    'sub',
    'Guarda el proyecto para volver a editarlo con tus imágenes. Tus archivos se procesan en este dispositivo.'
  )
);

// FORMATOS DE VIDEO

function videoFormat() {
  if (
    !window.MediaRecorder ||
    !HTMLCanvasElement.prototype.captureStream
  ) {
    return '';
  }

  return [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/mp4'
  ].find(t => MediaRecorder.isTypeSupported(t));
}

// EXPORTACIÓN DE VIDEO 360°

function recordTurn() {
  const type = videoFormat();

  if (!type) {
    dialog.close();

    notice(
      'Tu navegador no admite la grabación del lienzo. Prueba en Chrome.'
    );

    return;
  }

  const original = {
    ...cam
  };

  const wasPlaying = auto;
  const clip = el('canvas', 'clip');

  const label = el(
    'p',
    'sub',
    'Preparando giro…'
  );

  const chunks = [];

  clip.width = 1080;
  clip.height = 1080;

  const ctx = clip.getContext('2d', {
    alpha: false
  });

  let stream;
  let rec;
  let done = false;
  let cancel = false;
  let request;
  let start;

  const release = () => {
    recording = false;

    canvas.style.visibility = '';
    $('shadow').style.visibility = '';

    cancelAnimationFrame(request);

    stream?.getTracks().forEach(t => t.stop());

    dialog.removeEventListener(
      'close',
      abort
    );

    Object.assign(cam, original);

    spin(wasPlaying);

    resize();

    if (dialog.open) {
      dialog.close();
    }
  };

  function abort() {
    cancel = true;

    if (rec?.state === 'recording') {
      rec.stop();
    } else {
      release();
    }
  }

  function paint(time) {
    if (cancel || done) return;

    if (start == null) {
      start = time;
    }

    const pct = clamp(
      (time - start) / 8000,
      0,
      1
    );

    const t = state.led && state.visible.strip
      ? state.power / 100 * (
          state.pulse
            ? .64 + .36 * Math.sin(time * .004)
            : 1
        )
      : 0;

    const squareCamera = {
      ...home,
      dark: original.dark,
      a: original.a + 2 * Math.PI * pct,
      zoom: 1.11
    };

    const shadow = renderer.render(
      state,
      squareCamera,
      t,
      state.explode ? 1 : 0
    );

    composite(
      ctx,
      false,

      {
        left: shadow.x * 100,
        top: shadow.y * 100,
        width: shadow.scale * 10200 / 1080,
        height: shadow.scale * 2300 / 1080,
        opacity: state.explode ? .28 : 1
      }
    );

    label.textContent =
      'Grabando giro completo · ' +
      Math.round(pct * 100) +
      ' %';

    if (pct < 1) {
      request = requestAnimationFrame(paint);
    } else {
      done = true;
      rec.stop();
    }
  }

  try {
    spin(false);

    anim = null;

    if (frame) {
      cancelAnimationFrame(frame);
    }

    frame = 0;
    recording = true;

    canvas.style.visibility = 'hidden';
    $('shadow').style.visibility = 'hidden';

    canvas.width = 1080;
    canvas.height = 1080;

    modal(
      'Video 360°',

      clip,
      label,

      btn(
        'Cancelar',
        'X',
        () => dialog.close()
      )
    );

    dialog.addEventListener(
      'close',
      abort
    );

    stream = clip.captureStream(30);

    rec = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: 8500000
    });

    rec.ondataavailable = e => {
      if (e.data.size) {
        chunks.push(e.data);
      }
    };

    rec.onerror = () => {
      cancel = true;

      notice(
        'Tu navegador no pudo grabar el giro.'
      );

      release();
    };

    rec.onstop = () => {
      release();

      if (!cancel && chunks.length) {
        download(
          new Blob(chunks, { type }),

          filename() +
            '-360.' +
            (type.includes('mp4') ? 'mp4' : 'webm')
        );
      }
    };

    rec.start();

    request = requestAnimationFrame(paint);
  } catch {
    cancel = true;

    release();

    notice(
      'No se pudo iniciar la grabación.'
    );
  }
}
