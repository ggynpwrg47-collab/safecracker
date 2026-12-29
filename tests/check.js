// Prüft alle Tresore einer Schwierigkeit. Die Dateien *.test.js rufen das je einmal
// auf, damit Node sie gleichzeitig ausführt. Start: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSafe, isCode, levelOf, randomCode, LEVELS, candidates, distances, matches, COMBINE, DIAL_SIZE } from '../logic.js';

export function checkLevel(level) {
  const safes = [];
  for (let n = 1000; n < 10000; n++) if (levelOf(String(n)) === level) safes.push(createSafe(String(n)));
  const locks = type => safes.flatMap(s => s.locks.filter(l => l.type === type));

  test('Codes und Schwierigkeit passen zusammen', () => {
    for (let i = 0; i < 300; i++) {
      const code = randomCode(level);
      assert.ok(isCode(code));
      assert.equal(levelOf(code), level);
    }
    for (const bad of ['', '0123', '123', '12345', '12a4']) assert.ok(!isCode(bad));
  });

  test('Derselbe Code ergibt immer denselben Tresor', () => {
    for (const s of safes.filter((_, i) => i % 97 === 0)) assert.deepEqual(createSafe(s.code), s);
  });

  test('Anzahl, Rollenwechsel und Kennwörter', () => {
    for (const s of safes) {
      assert.equal(s.locks.length, LEVELS[s.level].locks);
      assert.equal(new Set(s.locks.map(l => l.type)).size, s.locks.length);
      s.locks.forEach((l, i) => {
        assert.equal(l.operator, i % 2 ? 'B' : 'A');
        assert.equal(new Set(l.choices).size, 6);
        assert.ok(l.choices.includes(l.word));
      });
    }
  });

  test('Symbole: Tabelle liefert eindeutig die Lösung', () => {
    for (const l of locks('symbols')) {
      const key = g => JSON.stringify(g);
      const map = new Map(l.table.map(t => [key(t.glyph), t.digit]));
      assert.equal(map.size, l.table.length);
      assert.equal(l.glyphs.map(g => map.get(key(g))).join(''), l.answer);
    }
  });

  test('Drähte: erste passende Regel ist die Lösung', () => {
    for (const l of locks('wires')) {
      const rule = l.rules.find(x => x.kind === 'else' || matches(x, l.wires));
      assert.equal(rule.cut, l.answer);
      assert.ok(l.answer < l.wires.length);
    }
  });

  test('Zahlenlogik: nur gemeinsam eindeutig', () => {
    for (const l of locks('digits')) {
      assert.deepEqual(candidates([...l.lock, ...l.file]), [l.answer]);
      assert.ok(candidates(l.lock).length > 1 && candidates(l.file).length > 1);
    }
  });

  test('Labyrinth: Ziel erreichbar, alle Felder verbunden', () => {
    for (const l of locks('maze')) {
      const d = distances(l, l.start);
      assert.equal(d.size, l.size ** 2);
      assert.ok(d.get(l.goal.join()) >= 6);
    }
  });

  test('Lichter: Regel ergibt die Lösung, keine Hälfte reicht allein', () => {
    for (const l of locks('lights')) {
      assert.deepEqual(l.lock.map((on, i) => COMBINE[l.rule](on, l.file[i])), l.answer);
      assert.notDeepEqual(l.lock, l.answer);
      assert.notDeepEqual(l.file, l.answer);
    }
  });

  test('Drehrad: gültige Zahlen und passende Karte', () => {
    for (const l of locks('dial')) {
      assert.equal(l.cards.filter(c => c.letter === l.letter).length, 1);
      assert.equal(new Set(l.cards.map(c => c.letter)).size, l.cards.length);
      assert.ok(l.answer.every(n => Number.isInteger(n) && n >= 0 && n < DIAL_SIZE));
    }
  });
}
