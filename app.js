import { LEVELS, DIAL_SIZE, isCode, randomCode, createSafe, step, DIRS } from './logic.js';

const KEY = 'safecracker:game';
const LOCK_MS = 8000; // Sperre nach einem Fehler
const app = document.getElementById('app');
const quit = document.getElementById('quit');

let game = null;  // { code, role, index, phase, startedAt, endsAt, last }
let safe = null;
let blockedUntil = 0;

// ---------- Hilfen ----------

const html = (strings, ...values) => String.raw({ raw: strings }, ...values.map(v => Array.isArray(v) ? v.join('') : v ?? ''));
const $ = sel => app.querySelector(sel);
const on = (sel, fn) => app.querySelectorAll(sel).forEach(n => n.addEventListener('click', () => fn(n)));
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const buzz = p => navigator.vibrate?.(p);

function save() {
  try { game ? localStorage.setItem(KEY, JSON.stringify(game)) : localStorage.removeItem(KEY); }
  catch { /* privater Modus: Spiel läuft, übersteht aber kein Neuladen */ }
}

function show(markup, isFile = false) {
  document.body.classList.toggle('file', isFile);
  document.querySelector('meta[name=theme-color]').content = isFile ? '#efdcae' : '#20303a';
  app.innerHTML = markup;
  scrollTo(0, 0);
  const title = $('h1, h2');
  if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
}

let wake = null;
async function keepAwake() {
  if (!game?.startedAt || document.hidden || (wake && !wake.released)) return;
  try { wake = await navigator.wakeLock.request('screen'); } catch { /* nicht unterstützt */ }
}
document.addEventListener('visibilitychange', keepAwake);

// ---------- Bilder ----------

function safeSvg(open = false) {
  const bolts = [[42, 42], [158, 42], [42, 158], [158, 158]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#20303a"/>`).join('');
  const spokes = [0, 60, 120].map(a => `<path d="M100 66v68" transform="rotate(${a} 100 100)" stroke="#e2ad45" stroke-width="8" stroke-linecap="round"/>`).join('');
  return `<svg class="hero" viewBox="0 0 200 200" aria-hidden="true">
    <path d="M34 184h26v12H34zM140 184h26v12h-26z" fill="#121c22"/>
    <rect x="10" y="10" width="180" height="178" rx="14" fill="#6b8794"/>
    <rect x="24" y="24" width="152" height="150" rx="6" fill="#121c22"/>
    ${open ? `<g fill="#e2ad45"><path d="M62 150h34l6 18H56zM104 150h34l6 18H98zM83 128h34l6 18H77z"/></g><path d="M66 154h26M108 154h26M87 132h26" stroke="#ffe3a0" stroke-width="3"/>` : ''}
    <g class="${open ? 'door' : ''}"><rect x="26" y="26" width="148" height="146" rx="5" fill="#9db3bb"/>${bolts}
    <circle cx="100" cy="100" r="42" fill="#30454f"/>${spokes}<circle cx="100" cy="100" r="13" fill="#e2ad45"/></g></svg>`;
}

const SHAPES = { circle: ['<circle cx="50" cy="50" r="26"/>', 'Kreis'], square: ['<path d="M26 26h48v48H26z"/>', 'Quadrat'],
  triangle: ['<path d="M50 24 78 74H22z"/>', 'Dreieck'], diamond: ['<path d="M50 20 80 50 50 80 20 50z"/>', 'Raute'] };
const INNER = { none: ['', 'leer'], dot: ['<circle class="solid" cx="50" cy="56" r="7"/>', 'Punkt'],
  line: ['<path d="M41 56h18"/>', 'Strich'], cross: ['<path d="M42 56h16M50 48v16"/>', 'Kreuz'] };
const TAILS = { top: ['M50 20V5', 'oben'], bottom: ['M50 80v15', 'unten'], left: ['M20 50H5', 'links'], right: ['M80 50h15', 'rechts'] };

function glyphSvg({ shape, inner, tail }) {
  // Das Ende des Strichs sitzt je nach Form unterschiedlich nah an der Mitte.
  let d = TAILS[tail][0];
  if (shape === 'triangle') d = { top: 'M50 24V6', bottom: 'M50 74v18', left: 'M35 50H12', right: 'M65 50h23' }[tail];
  else if (shape !== 'diamond') d = { top: 'M50 24V6', bottom: 'M50 76v18', left: 'M24 50H6', right: 'M76 50h18' }[tail];
  return `<svg class="glyph" viewBox="0 0 100 100" role="img" aria-label="${SHAPES[shape][1]}, innen ${INNER[inner][1]}, Strich ${TAILS[tail][1]}">${SHAPES[shape][0]}${INNER[inner][0]}<path d="${d}"/></svg>`;
}

// ---------- Startseite ----------

function home(error = '') {
  const phone = matchMedia('(pointer: coarse)').matches;
  show(html`
    ${phone ? '' : '<p class="notice">Dieses Spiel geht nur mit Handys: Ihr braucht zwei, für jede Person eins. Öffne diese Seite auf beiden.</p>'}
    ${safeSvg()}
    <h1>Safecracker</h1>
    <p>Ihr knackt zu zweit einen Tresor. Eine Person sitzt am Schloss, die andere hat die Akte mit den Hinweisen. Nur wer gut beschreibt, kommt rein.</p>
    <div class="stack">
      <h2>Neuer Tresor</h2>
      ${Object.entries(LEVELS).map(([id, l]) => html`<button class="btn level" data-level="${id}">${l.name}<span>${l.locks} Schlösser, ${l.minutes ? l.minutes + ' Minuten' : 'ohne Zeit'}</span></button>`)}
    </div>
    <form class="stack">
      <h2><label for="code">Code vom anderen Handy</label></h2>
      <div class="join">
        <input id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000" aria-describedby="error">
        <button class="btn">Mitspielen</button>
      </div>
      <p class="error" id="error" role="alert">${error}</p>
    </form>
    <p class="muted" id="offline"></p>`);
  on('[data-level]', b => create(randomCode(b.dataset.level), 'A'));
  $('form').addEventListener('submit', e => {
    e.preventDefault();
    const code = $('#code').value.trim();
    if (isCode(code)) create(code, 'B');
    else $('#error').textContent = 'Der Code hat vier Ziffern und beginnt nicht mit 0.';
  });
  offlineHint();
}

async function offlineHint() {
  const node = $('#offline');
  if (!('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.ready;
  node.textContent = 'Auf diesem Handy gespeichert: Das Spiel startet auch ohne Internet. Am besten legst du es auf den Startbildschirm.';
}

function create(code, role) {
  game = { code, role, index: 0, phase: 'ready', startedAt: 0, endsAt: 0, last: '' };
  safe = createSafe(code);
  save();
  render();
}

function leave() { game = safe = null; blockedUntil = 0; save(); wake?.release?.(); wake = null; home(); }
quit.addEventListener('close', () => { if (quit.returnValue === 'yes') leave(); });
const askQuit = () => { quit.returnValue = 'no'; quit.showModal(); };

function ready() {
  const level = LEVELS[safe.level];
  show(html`
    <h1>${safe.name}</h1>
    <p>${level.name}: ${level.locks} Schlösser, ${level.minutes ? level.minutes + ' Minuten' : 'ohne Zeitlimit'}</p>
    <div class="panel"><p>${game.role === 'A' ? 'Diesen Code gibt die andere Person ein:' : 'Euer Code:'}</p><p class="code">${game.code}</p></div>
    <ol class="steps">
      <li>Vergleicht: Auf beiden Handys muss <b>${safe.name}</b> stehen.</li>
      <li>Zeigt euch die Bildschirme nicht. Beschreibt nur, was ihr seht.</li>
      <li>Zählt bis drei und tippt gleichzeitig auf Start.</li>
    </ol>
    <div class="stack push"><button class="btn" id="start">Start</button><button class="btn plain" id="back">Zurück</button></div>`);
  on('#start', () => {
    game.startedAt = Date.now();
    game.endsAt = level.minutes ? game.startedAt + level.minutes * 60000 : 0;
    game.phase = 'play';
    save();
    render();
  });
  on('#back', leave);
}

// ---------- Spiel ----------

function render() {
  if (!game) return home();
  if (game.phase === 'ready') return ready();
  if (game.phase === 'won') return won();
  if (game.phase === 'lost') return lost();
  keepAwake();
  const lock = safe.locks[game.index];
  if (lock.operator !== game.role) file(lock);
  else if (game.phase === 'word') word(lock);
  else operator(lock);
}

function bar() {
  return html`<div class="bar">
    <div class="bolts" role="img" aria-label="Schloss ${game.index + 1} von ${safe.locks.length}">${safe.locks.map((_, i) => `<i class="${i < game.index ? 'open' : i === game.index ? 'now' : ''}"></i>`)}</div>
    <span class="time">${game.endsAt ? clock(game.endsAt - Date.now()) : ''}</span>
    <button class="close" aria-label="Aufgeben">×</button></div>`;
}

const reminder = () => game.last ? `<p class="muted">Letztes Kennwort: <b>${game.last}</b></p>` : '';

function next(lock) {
  game.last = lock.word;
  game.index++;
  game.phase = 'play';
  blockedUntil = 0;
  if (game.index === safe.locks.length) { game.phase = 'won'; game.finishedAt = Date.now(); }
  save();
  render();
}

function word(lock) {
  const final = game.index === safe.locks.length - 1;
  show(html`${bar()}
    <div class="center"><h2>Schloss offen!</h2><p>Sag das Kennwort laut, damit das andere Handy mitkommt:</p>
    <p class="word">${lock.word}</p></div>
    <button class="btn" id="next">${final ? 'Tresor öffnen' : 'Nächstes Schloss'}</button>`);
  on('.close', askQuit);
  on('#next', () => next(lock));
}

// Zeigt Fehler an und sperrt die mit data-input markierten Tasten kurz.
function fail(text) {
  blockedUntil = Date.now() + LOCK_MS;
  buzz([80, 60, 80]);
  $('#status').dataset.text = text;
  update();
}

function update() {
  if (!game || !['play', 'word'].includes(game.phase)) return;
  if (game.endsAt && Date.now() >= game.endsAt) { game.phase = 'lost'; quit.close('no'); save(); return render(); }
  const time = $('.time');
  if (time && game.endsAt) {
    time.textContent = clock(game.endsAt - Date.now());
    time.classList.toggle('low', game.endsAt - Date.now() < 60000);
  }
  const status = $('#status');
  if (!status) return;
  const wait = Math.ceil((blockedUntil - Date.now()) / 1000);
  app.querySelectorAll('[data-input] button').forEach(b => { b.disabled = wait > 0; });
  const text = wait > 0 ? (status.dataset.text ?? 'Gesperrt.') : '';
  // Nur der Zähler ändert sich jede Sekunde, damit Vorlesehilfen den Text einmal lesen.
  if ($('#why').textContent !== text) $('#why').textContent = text;
  $('#wait').textContent = wait > 0 ? ` Noch ${wait} s` : '';
}
setInterval(update, 250);

function operator(lock) {
  const view = OPERATOR[lock.type](lock);
  show(html`${bar()}${reminder()}
    <div><p class="muted">Du sitzt am Schloss</p><h2>${view.title}</h2></div><p>${view.text}</p>
    <div class="panel" data-input>${view.body}</div>
    <p class="error" id="status"><span id="why" role="alert"></span><span id="wait"></span></p>`);
  on('.close', askQuit);
  view.start(() => { game.phase = 'word'; buzz(120); save(); render(); });
  update();
}

function file(lock) {
  const view = FILE[lock.type](lock);
  show(html`${bar()}${reminder()}
    <div><p class="muted">Du hast die Akte</p><h2>${view.title}</h2></div><p>${view.text}</p>
    <div class="panel">${view.body}</div>
    <div class="stack push"><p><b>Schloss offen?</b> Tippe auf das Kennwort, das du hörst.</p>
      <div class="words" data-input>${lock.choices.map(w => `<button>${w}</button>`)}</div>
      <p class="error" id="status"><span id="why" role="alert"></span><span id="wait"></span></p></div>`, true);
  on('.close', askQuit);
  on('.words button', b => b.textContent === lock.word ? next(lock) : fail('Falsches Kennwort.'));
  update();
}

// ---------- Tastenfeld für zwei Schlösser ----------

const keypad = n => html`<div class="slots" aria-live="polite">${'<b></b>'.repeat(n)}</div>
  <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button data-key="${k}">${k}</button>`)}
  <button class="del">Löschen</button><button data-key="0">0</button><button class="ok">Öffnen</button></div>`;

function startKeypad(answer, open) {
  let value = '';
  const draw = () => app.querySelectorAll('.slots b').forEach((n, i) => { n.textContent = value[i] ?? ''; });
  on('[data-key]', b => { if (value.length < answer.length) value += b.dataset.key; draw(); });
  on('.del', () => { value = value.slice(0, -1); draw(); });
  on('.ok', () => {
    if (value === answer) return open();
    if (value.length < answer.length) return;
    value = '';
    draw();
    fail('Falscher Code.');
  });
}

const clues = list => list.map(c => {
  const parts = [];
  if (c.place) parts.push(`${c.place} richtig am richtigen Platz`);
  if (c.other) parts.push(`${c.other} richtig am falschen Platz`);
  return `<div class="clue"><b>${c.guess}</b><span>${parts.join(', ') || 'Keine Ziffer kommt vor'}</span></div>`;
}).join('');

const grid = (cells, size, cls = '') => html`<div class="lights ${cls}" style="--n:${size}" role="img" aria-label="${
  Array.from({ length: size }, (_, y) => `Reihe ${y + 1}: ` + cells.slice(y * size, y * size + size).map(c => c ? 'an' : 'aus').join(' ')).join(', ')
}">${cells.map(c => `<i class="${c ? 'on' : ''}"></i>`)}</div>`;

const chip = color => `<span class="chip" style="--c:var(--${color})"></span>`;
const letter = x => String.fromCharCode(65 + x);

// ---------- Ansichten am Schloss ----------

const OPERATOR = {
  symbols: l => ({
    title: 'Geheimzeichen',
    text: 'Beschreibe die Zeichen von links nach rechts. Die Akte verrät zu jedem eine Ziffer.',
    body: `<div class="glyphs">${l.glyphs.map(glyphSvg).join('')}</div>${keypad(l.answer.length)}`,
    start: open => startKeypad(l.answer, open),
  }),

  digits: l => ({
    title: 'Zahlenschloss',
    text: 'Drei verschiedene Ziffern. Jede Person kennt nur einen Teil der Fehlversuche. Lest sie euch vor.',
    body: clues(l.lock) + keypad(3),
    start: open => startKeypad(l.answer, open),
  }),

  wires: l => ({
    title: 'Alarmdrähte',
    text: 'Beschreibe die Drähte von oben nach unten. Tippe erst auf einen, wenn ihr sicher seid.',
    body: `<div class="wires">${l.wires.map((c, i) => `<button class="wire" aria-label="Draht ${i + 1}, ${c}, durchtrennen">${c}<i style="--c:var(--${c})"></i>${i + 1}</button>`).join('')}</div>`,
    start: open => app.querySelectorAll('.wire').forEach((b, i) =>
      b.addEventListener('click', () => i === l.answer ? open() : fail('Falscher Draht.'))),
  }),

  maze: l => ({
    title: 'Lasergang',
    text: 'Du siehst die Laser nicht, die andere Person schon. Sag ihr, wo du stehst und wo das Ziel ist.',
    body: mazeGrid(l) + `<div class="arrows">${[['up', 'u', '↑', 'hoch'], ['left', 'l', '←', 'links'], ['right', 'r', '→', 'rechts'], ['down', 'd', '↓', 'runter']]
      .map(([dir, area, sign, name]) => `<button data-dir="${dir}" style="grid-area:${area}" aria-label="${name}">${sign}</button>`).join('')}</div>`,
    start: open => {
      let pos = l.start, seen = new Set([pos.join()]);
      const draw = () => app.querySelectorAll('.cell').forEach(n => {
        n.classList.toggle('seen', seen.has(n.dataset.at));
        n.innerHTML = n.dataset.at === pos.join() ? '<i></i>' : '';
      });
      draw();
      on('[data-dir]', b => {
        const [dx, dy] = DIRS[b.dataset.dir];
        const x = pos[0] + dx, y = pos[1] + dy;
        if (x < 0 || y < 0 || x >= l.size || y >= l.size) return; // Außenwand, die sieht man
        const to = step(l, pos, b.dataset.dir);
        pos = to ?? l.start;
        if (to) seen.add(pos.join()); else seen = new Set([pos.join()]);
        draw();
        if (!to) fail('Laser berührt! Zurück zum Start.');
        else if (pos.join() === l.goal.join()) open();
      });
    },
  }),

  lights: l => ({
    title: 'Lichtfeld',
    text: 'Beschreibe dein Muster. Die Akte zeigt ein zweites und sagt, wie beide zusammengehören.',
    body: `<p><b>Dein Muster</b></p>${grid(l.lock, l.size, 'small')}<p><b>Schalter</b></p>
      <div class="lights" style="--n:${l.size}">${l.answer.map((_, i) => `<button class="cell-btn" aria-pressed="false" aria-label="Reihe ${Math.floor(i / l.size) + 1}, Spalte ${i % l.size + 1}"></button>`).join('')}</div>
      <button class="btn" id="check">Prüfen</button>`,
    start: open => {
      on('.cell-btn', b => b.setAttribute('aria-pressed', b.classList.toggle('on')));
      on('#check', () => [...app.querySelectorAll('.cell-btn')].every((b, i) => b.classList.contains('on') === l.answer[i])
        ? open() : fail('Das Muster stimmt noch nicht.'));
    },
  }),

  dial: l => ({
    title: 'Drehrad',
    text: 'Sag den Buchstaben auf der Plakette. Lies die Zahlen an den farbigen Punkten selbst ab.',
    body: `<p class="badge">Plakette ${l.letter}</p>${dialSvg(l)}
      <div class="row"><button class="btn plain" id="less" aria-label="Eine Zahl tiefer">−</button><button class="btn" id="set"></button><button class="btn plain" id="more" aria-label="Eine Zahl höher">+</button></div>
      <div class="slots" aria-live="polite">${'<b></b>'.repeat(l.answer.length)}</div>`,
    start: open => {
      let value = 0, set = [];
      const wheel = $('#wheel'), svg = $('.dial');
      const turn = 360 / DIAL_SIZE;
      const draw = () => {
        wheel.setAttribute('transform', `rotate(${-value * turn} 100 104)`);
        $('#set').textContent = `${value} einrasten`;
        app.querySelectorAll('.slots b').forEach((n, i) => { n.textContent = set[i] ?? ''; });
      };
      const move = n => { value = (value + n + DIAL_SIZE) % DIAL_SIZE; draw(); };
      on('#less', () => move(-1));
      on('#more', () => move(1));
      let from = null;
      const angle = e => {
        const r = svg.getBoundingClientRect();
        return Math.atan2(e.clientY - r.top - r.height * 104 / 204, e.clientX - r.left - r.width / 2) * 180 / Math.PI;
      };
      svg.addEventListener('pointerdown', e => { from = angle(e); svg.setPointerCapture(e.pointerId); });
      svg.addEventListener('pointermove', e => {
        if (from === null) return;
        const now = angle(e);
        const delta = ((now - from + 540) % 360) - 180;
        const steps = Math.trunc(delta / turn);
        if (steps) { move(-steps); from += steps * turn; }
      });
      for (const type of ['pointerup', 'pointercancel']) svg.addEventListener(type, () => { from = null; });
      on('#set', () => {
        set.push(value);
        if (set.length === l.answer.length) {
          if (set.join() === l.answer.join()) return open();
          set = [];
          fail('Falsche Zahlen. Fangt mit der ersten neu an.');
        }
        draw();
      });
      draw();
    },
  }),
};

function dialSvg(l) {
  const marks = Array.from({ length: DIAL_SIZE }, (_, n) => {
    const dot = l.dots.find(d => d.at === n);
    return `<g transform="rotate(${n * 360 / DIAL_SIZE} 100 104)"><path d="M100 16v7" stroke="var(--edge)" stroke-width="2"/><text x="100" y="32">${n}</text>${
      dot ? `<circle cx="100" cy="47" r="6" fill="var(--${dot.color})" stroke="#fff" stroke-width="1.5"/>` : ''}</g>`;
  }).join('');
  const label = l.dots.map(d => `${d.color} bei ${d.at}`).join(', ');
  return `<svg class="dial" viewBox="0 0 200 204" role="img" aria-label="Drehrad mit Zahlen 0 bis ${DIAL_SIZE - 1}. Punkte: ${label}">
    <circle cx="100" cy="104" r="94" fill="var(--steel)"/><g id="wheel">${marks}
    <circle cx="100" cy="104" r="40" fill="var(--edge)"/><path d="M100 70v68M66 104h68" stroke="var(--steel)" stroke-width="7" stroke-linecap="round"/></g>
    <path d="M92 1h16l-8 14z" fill="var(--brass)"/></svg>`;
}

function mazeGrid(l, walls = false) {
  let out = `<div class="maze" style="--n:${l.size}"><span></span>`;
  for (let x = 0; x < l.size; x++) out += `<span>${letter(x)}</span>`;
  for (let y = 0; y < l.size; y++) {
    out += `<span>${y + 1}</span>`;
    for (let x = 0; x < l.size; x++) {
      const css = walls ? Object.entries({ up: 'top', right: 'right', down: 'bottom', left: 'left' })
        .filter(([dir]) => !l.open[y][x].includes(dir)).map(([, side]) => `border-${side}:3px solid var(--red)`).join(';') : '';
      const goal = !walls && l.goal.join() === [x, y].join();
      out += `<span class="cell${goal ? ' goal' : ''}" data-at="${x},${y}" style="${css}"></span>`;
    }
  }
  return out + '</div>';
}

// ---------- Ansichten der Akte ----------

const ORDER = ['ersten', 'zweiten', 'dritten', 'vierten', 'fünften', 'sechsten'];
const ENDING = { rot: 'rote', blau: 'blaue', gelb: 'gelbe', grün: 'grüne', weiß: 'weiße' };
const CONDITION = {
  none: c => `Gibt es keinen ${ENDING[c]}n Draht`,
  one: c => `Gibt es genau einen ${ENDING[c]}n Draht`,
  many: c => `Gibt es mindestens zwei ${ENDING[c]} Drähte`,
  first: c => `Ist der oberste Draht ${c}`,
  last: c => `Ist der unterste Draht ${c}`,
};
const RULE = {
  both: 'Einschalten, was in <b>beiden</b> Mustern an ist.',
  one: 'Einschalten, was in <b>genau einem</b> der beiden Muster an ist.',
  any: 'Einschalten, was in <b>mindestens einem</b> der beiden Muster an ist.',
};

const FILE = {
  symbols: l => ({
    title: 'Geheimzeichen',
    text: 'Achtung, viele sehen sich ähnlich: Achtet auf Form, Inhalt und die Richtung des Strichs.',
    body: `<div class="table">${l.table.map(t => `<div>${glyphSvg(t.glyph)}<b>${t.digit}</b></div>`).join('')}</div>`,
  }),
  digits: l => ({
    title: 'Zahlenschloss',
    text: 'Fehlversuche eines anderen Einbrechers. Alle Ziffern im Code sind verschieden. Am Schloss stehen weitere Hinweise.',
    body: clues(l.file),
  }),
  wires: l => ({
    title: 'Alarmdrähte',
    text: 'Geht die Regeln der Reihe nach durch. Nur die erste, die zutrifft, gilt.',
    body: `<ol class="rules">${l.rules.map(r => `<li>${r.kind === 'else' ? 'Sonst' : CONDITION[r.kind](r.color)}: den <b>${ORDER[r.cut]} Draht</b> durchtrennen.</li>`).join('')}</ol>`,
  }),
  maze: l => ({
    title: 'Lasergang',
    text: 'Rote Linien sind Laser. Frag nach Start und Ziel und führe die andere Person hindurch.',
    body: mazeGrid(l, true),
  }),
  lights: l => ({
    title: 'Lichtfeld',
    text: RULE[l.rule],
    body: `<p><b>Muster aus der Akte</b> (dunkel = an)</p>${grid(l.file, l.size)}`,
  }),
  dial: l => ({
    title: 'Drehrad',
    text: `Frag nach dem Buchstaben und den Zahlen an den Punkten. Nach ${DIAL_SIZE - 1} kommt wieder 0.`,
    body: `<div class="cards">${l.cards.map(c => `<div><b>Plakette ${c.letter}</b><ol>${c.steps.map(s =>
      `<li>${s.from === 'last' ? 'Letzte Zahl' : `${chip(s.from)} Zahl am Punkt ${s.from}`} ${s.move > 0 ? 'plus' : 'minus'} ${Math.abs(s.move)}</li>`).join('')}</ol></div>`).join('')}</div>`,
  }),
};

// ---------- Ende ----------

function won() {
  const left = game.endsAt - game.finishedAt;
  show(html`<div class="center">${safeSvg(true)}<h1>Tresor geknackt!</h1>
    <p>${safe.name} ist leer geräumt. ${game.endsAt ? `Ihr hattet noch ${clock(left)} Minuten übrig.` : `Ihr habt ${clock(game.finishedAt - game.startedAt)} Minuten gebraucht.`}</p></div>
    <button class="btn" id="again">Neuer Tresor</button>`);
  on('#again', leave);
}

function lost() {
  show(html`<div class="center">${safeSvg()}<h1>Alarm! Die Zeit ist um.</h1>
    <p>Ihr wart bei Schloss ${game.index + 1} von ${safe.locks.length}. Ihr könnt den Tresor noch ohne Zeitlimit zu Ende knacken. Tippt dafür beide auf Weiter.</p></div>
    <div class="stack"><button class="btn" id="on">Weiter ohne Zeit</button><button class="btn plain" id="again">Neuer Tresor</button></div>`);
  on('#on', () => { game.endsAt = 0; game.phase = 'play'; save(); render(); });
  on('#again', leave);
}

// ---------- Start ----------

try {
  const old = JSON.parse(localStorage.getItem(KEY));
  if (old && isCode(old.code)) { game = old; safe = createSafe(old.code); }
} catch { /* kein gespeichertes Spiel */ }
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
