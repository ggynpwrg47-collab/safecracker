// Reine Spiellogik ohne Anzeige. Aus demselben Code entsteht auf beiden Handys
// exakt derselbe Tresor. Wer hier etwas an der Erzeugung ändert, muss VERSION
// erhöhen: Dann zeigen Handys mit altem Stand einen anderen Tresornamen an.
export const VERSION = 1;

export const LEVELS = {
  easy: { name: 'Entspannt', locks: 4, minutes: 0 },
  normal: { name: 'Normal', locks: 6, minutes: 12 },
  pro: { name: 'Profi', locks: 6, minutes: 7 },
};

export const TYPES = ['symbols', 'wires', 'digits', 'maze', 'lights', 'dial'];
export const COLORS = ['rot', 'blau', 'gelb', 'grün', 'weiß'];
export const DIAL_SIZE = 24;

const WORDS = ['Fuchs', 'Anker', 'Kerze', 'Mond', 'Tiger', 'Regen', 'Koffer', 'Birne', 'Schloss', 'Wolke',
  'Zebra', 'Hammer', 'Insel', 'Lampe', 'Pirat', 'Kaktus', 'Orgel', 'Vulkan', 'Nebel', 'Drache'];
const PLACES = ['Bankhaus', 'Villa', 'Museum', 'Schloss', 'Casino', 'Grand Hotel', 'Juwelier', 'Reederei'];
const OWNERS = ['Goldammer', 'von Zitter', 'Silberfisch', 'Morgenrot', 'Pfefferkorn', 'Rabenstein',
  'Winterfeld', 'Blaubart', 'Mondschein', 'Knausrig', 'Sternberg', 'Donnerwetter'];

// ---------- Zufall mit festem Startwert ----------

export function makeRng(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const int = n => next() % n;
  const pick = list => list[int(list.length)];
  const shuffle = list => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return { int, pick, shuffle };
}

// ---------- Spielcode ----------

// Die erste Ziffer legt die Schwierigkeit fest: 1–3, 4–6 oder 7–9.
export const isCode = code => /^[1-9]\d{3}$/.test(code);
export const levelOf = code => ['easy', 'normal', 'pro'][Math.floor((Number(code[0]) - 1) / 3)];
export function randomCode(level) {
  const first = Object.keys(LEVELS).indexOf(level) * 3 + 1 + Math.floor(Math.random() * 3);
  return first + String(Math.floor(Math.random() * 1000)).padStart(3, '0');
}

// ---------- Schlösser ----------

function symbols(r, level) {
  const [size, length] = { easy: [6, 3], normal: [9, 4], pro: [12, 5] }[level];
  // Nur wenige Grundformen, damit sich die Zeichen ähneln.
  const shapes = r.shuffle(['circle', 'square', 'triangle', 'diamond']).slice(0, level === 'easy' ? 3 : 2);
  const all = [];
  for (const shape of shapes)
    for (const inner of ['none', 'dot', 'line', 'cross'])
      for (const tail of ['top', 'right', 'bottom', 'left']) all.push({ shape, inner, tail });
  const digits = [...r.shuffle([...'0123456789']), ...r.shuffle([...'0123456789'])];
  const table = r.shuffle(all).slice(0, size).map((glyph, i) => ({ glyph, digit: digits[i] }));
  const shown = r.shuffle(table).slice(0, length);
  return { glyphs: shown.map(x => x.glyph), table, answer: shown.map(x => x.digit).join('') };
}

const count = (wires, color) => wires.filter(w => w === color).length;
export const matches = (rule, wires) => ({
  none: () => count(wires, rule.color) === 0,
  one: () => count(wires, rule.color) === 1,
  many: () => count(wires, rule.color) >= 2,
  first: () => wires[0] === rule.color,
  last: () => wires[wires.length - 1] === rule.color,
})[rule.kind]();

function wires(r, level) {
  const size = { easy: 4, normal: 5, pro: 6 }[level];
  const target = r.int(5); // welche Regel zuerst zutrifft; 4 = "sonst"
  for (;;) {
    const list = Array.from({ length: size }, () => r.pick(COLORS));
    const conditions = [];
    for (const kind of ['none', 'one', 'many', 'first', 'last'])
      for (const color of COLORS) conditions.push({ kind, color });
    const rules = r.shuffle(conditions).slice(0, 4).map(c => ({ ...c, cut: r.int(size) }));
    rules.push({ kind: 'else', cut: r.int(size) });
    const hit = rules.findIndex(rule => rule.kind === 'else' || matches(rule, list));
    if (hit === target) return { wires: list, rules, answer: rules[hit].cut };
  }
}

export function score(guess, secret) {
  let place = 0, other = 0;
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === secret[i]) place++;
    else if (secret.includes(guess[i])) other++;
  }
  return { place, other };
}

export const ALL_CODES = [];
for (let n = 0; n < 1000; n++) {
  const s = String(n).padStart(3, '0');
  if (new Set(s).size === 3) ALL_CODES.push(s);
}
export const candidates = clues => ALL_CODES.filter(code => clues.every(c => {
  const s = score(c.guess, code);
  return s.place === c.place && s.other === c.other;
}));

function digits(r) {
  for (;;) {
    const answer = r.pick(ALL_CODES);
    // Ein Hinweis schließt immer drei Ziffern ganz aus, das gibt einen Einstieg.
    const clues = [{ guess: r.pick(ALL_CODES.filter(c => { const s = score(c, answer); return !s.place && !s.other; })), place: 0, other: 0 }];
    let left = candidates(clues).length;
    while (left > 1 && clues.length < 5) {
      const guess = r.pick(ALL_CODES);
      const clue = { guess, ...score(guess, answer) };
      if (clue.place + clue.other === 0 || clue.place + clue.other === 3) continue;
      const now = candidates([...clues, clue]).length;
      if (now === left) continue;
      clues.push(clue);
      left = now;
    }
    if (left !== 1 || clues.length < 4) continue;
    const mixed = r.shuffle(clues);
    const lock = mixed.filter((_, i) => i % 2), file = mixed.filter((_, i) => !(i % 2));
    if (candidates(lock).length > 1 && candidates(file).length > 1) return { lock, file, answer };
  }
}

export const DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

// open[y][x] enthält die Richtungen ohne Wand.
export function step(maze, [x, y], dir) {
  return maze.open[y][x].includes(dir) ? [x + DIRS[dir][0], y + DIRS[dir][1]] : null;
}

export function distances(maze, start) {
  const dist = new Map([[start.join(), 0]]);
  const queue = [start];
  for (const pos of queue)
    for (const dir of maze.open[pos[1]][pos[0]]) {
      const next = step(maze, pos, dir);
      if (dist.has(next.join())) continue;
      dist.set(next.join(), dist.get(pos.join()) + 1);
      queue.push(next);
    }
  return dist;
}

function maze(r, level) {
  const size = { easy: 5, normal: 6, pro: 7 }[level];
  const min = { easy: 6, normal: 9, pro: 13 }[level];
  const back = { up: 'down', down: 'up', left: 'right', right: 'left' };
  for (;;) {
    const open = Array.from({ length: size }, () => Array.from({ length: size }, () => []));
    const seen = new Set();
    const visit = (x, y) => {
      seen.add(x + ',' + y);
      for (const dir of r.shuffle(Object.keys(DIRS))) {
        const nx = x + DIRS[dir][0], ny = y + DIRS[dir][1];
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || seen.has(nx + ',' + ny)) continue;
        open[y][x].push(dir);
        open[ny][nx].push(back[dir]);
        visit(nx, ny);
      }
    };
    visit(r.int(size), r.int(size));
    const start = [r.int(size), r.int(size)], goal = [r.int(size), r.int(size)];
    const length = distances({ open }, start).get(goal.join());
    if (length >= min && length <= min + 6) return { size, open, start, goal };
  }
}

export const COMBINE = {
  both: (a, b) => a && b,
  one: (a, b) => a !== b,
  any: (a, b) => a || b,
};

function lights(r, level) {
  const size = level === 'easy' ? 3 : 4;
  const rule = r.pick(Object.keys(COMBINE));
  const odds = rule === 'any' ? 3 : 2; // bei "any" sonst fast alles an
  const pattern = () => Array.from({ length: size * size }, () => r.int(odds) === 0);
  for (;;) {
    const lock = pattern(), file = pattern();
    const answer = lock.map((on, i) => COMBINE[rule](on, file[i]));
    const lit = answer.filter(Boolean).length;
    const differs = p => p.some((on, i) => on !== answer[i]);
    if (lit >= 3 && lit <= size * size - 3 && differs(lock) && differs(file)) return { size, rule, lock, file, answer };
  }
}

function dial(r, level) {
  const steps = level === 'easy' ? 2 : 3;
  const colors = r.shuffle(['rot', 'blau', 'gelb']);
  const spots = r.shuffle([...Array(DIAL_SIZE).keys()]).slice(0, 3);
  const dots = colors.map((color, i) => ({ color, at: spots[i] }));
  const letters = r.shuffle([...'ABEHKMRTX']).slice(0, level === 'pro' ? 4 : 3).sort();
  const cards = letters.map(letter => ({
    letter,
    steps: Array.from({ length: steps }, (_, i) => ({
      from: i && r.int(2) ? 'last' : r.pick(colors), // "last" = von der letzten Zahl aus
      move: (2 + r.int(7)) * (r.int(2) ? 1 : -1),
    })),
  }));
  const letter = r.pick(letters);
  const answer = [];
  for (const s of cards.find(c => c.letter === letter).steps) {
    const from = s.from === 'last' ? answer[answer.length - 1] : dots.find(d => d.color === s.from).at;
    answer.push((from + s.move + DIAL_SIZE) % DIAL_SIZE);
  }
  return { dots, letter, cards, answer };
}

const MAKERS = { symbols, wires, digits, maze, lights, dial };

// ---------- Ganzer Tresor ----------

export function createSafe(code) {
  const level = levelOf(code);
  const r = makeRng(VERSION + ':' + code);
  const types = r.shuffle(TYPES).slice(0, LEVELS[level].locks);
  const words = r.shuffle(WORDS);
  const locks = types.map((type, i) => {
    const lr = makeRng(VERSION + ':' + code + ':' + i);
    const word = words[i];
    return {
      type,
      operator: i % 2 ? 'B' : 'A', // wer am Schloss sitzt; der andere hat die Akte
      word,
      choices: lr.shuffle([word, ...lr.shuffle(WORDS.filter(w => w !== word)).slice(0, 5)]),
      ...MAKERS[type](lr, level),
    };
  });
  return { code, level, name: r.pick(PLACES) + ' ' + r.pick(OWNERS), locks };
}
