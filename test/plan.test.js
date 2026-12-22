import assert from 'node:assert/strict';
import { test } from 'node:test';
import { charger, plan, resistor } from '../site/plan.js';
import { en, tr } from '../site/text.js';

const adapter = (volts, amps, more = {}) => plan({ kind: 'adapter', volts, amps, output: 'dc', polarity: 'positive', ...more });
const ids = (p) => p.stop ?? p.parts.map((x) => x.id + (x.volts && x.id !== 'device' ? x.volts : '')).join(' ');

test('voltages of USB PD need no converter', () => {
  assert.equal(ids(adapter(5, 2)), 'charger5 socket device');
  assert.equal(ids(adapter(9, 2)), 'charger9 trigger9 device');
  assert.equal(ids(adapter(15, 2)), 'charger15 trigger15 device');
  assert.equal(ids(adapter(20, 3)), 'charger20 trigger20 device');
  assert.equal(ids(adapter(19, 3)), 'charger20 trigger20 device');
});

test('others get a converter in the right direction', () => {
  assert.equal(ids(adapter(3.3, 0.2)), 'charger5 socket ldo3.3 device');
  assert.equal(ids(adapter(3.3, 2)), 'charger5 socket buck3.3 device');
  assert.equal(ids(adapter(6, 0.5)), 'charger5 socket boost6 device');
  assert.equal(ids(adapter(12, 0.5)), 'charger5 socket boost12 device');
  assert.equal(ids(adapter(12, 3)), 'charger15 trigger15 buck12 device');
  assert.equal(ids(adapter(7.5, 3)), 'charger9 trigger9 buck7.5 device');
  assert.equal(ids(adapter(24, 2)), 'charger20 trigger20 boost24 device');
  assert.equal(ids(adapter(5, 4)), 'charger9 trigger9 buck5 device');
  // More than 3 A at 9 V does not exist, so the power has to come from 20 V
  assert.equal(ids(adapter(9, 5)), 'charger20 trigger20 buck9 device');
  assert.equal(adapter(12, 3).other.id, 'trigger12');
  assert.equal(adapter(16, 2).other, undefined);
});

test('a converter never gets less than it needs, and nothing is overloaded', () => {
  for (let volts = 1.5; volts <= 28; volts += 0.5) {
    for (let amps = 0.1; amps <= 6; amps += 0.3) {
      const p = adapter(volts, amps);
      if (p.stop) {
        assert.equal(p.stop, 'tooMuch', `${volts} V ${amps} A`);
        continue;
      }
      const source = p.parts[0].volts;
      const say = `${volts} V ${amps.toFixed(1)} A: ${ids(p)}`;
      const by = (id) => p.parts.find((x) => x.id === id);
      if (by('buck') || by('ldo')) assert.ok(source > volts * 1.05, say);
      if (by('boost')) assert.ok(source < volts, say);
      if (!by('buck') && !by('boost') && !by('ldo')) assert.ok(Math.abs(source - volts) <= source * 0.061, say);
      assert.ok(p.charger >= p.watts, say);
      assert.ok(p.watts / source <= (source === 20 ? 5 : 3) + 0.01, say);
      if (source === 20) assert.ok(p.charger >= 60, say);
      if (p.charger > 60) assert.ok(p.warn.includes('cable5A'), say);
    }
  }
});

test('charger sizes follow the rules of USB PD', () => {
  assert.equal(charger(5, 5), 15);
  assert.equal(charger(9, 5), 18);
  assert.equal(charger(15, 10), 30);
  assert.equal(charger(20, 20), 60);
  assert.equal(charger(20, 60), 100);
  assert.equal(charger(20, 95), null);
});

test('AA cells', () => {
  const aa = (count, amps = 0.5) => plan({ kind: 'aa', count, amps });
  assert.equal(ids(aa(1)), 'charger5 socket ldo1.5 device'.replace('ldo', aa(1).parts[2].id));
  assert.equal(aa(2).parts[2].volts, 3);
  assert.equal(ids(aa(3)), 'charger5 socket diode device');
  assert.equal(ids(aa(4)), 'charger5 socket device');
  assert.equal(ids(aa(6)), 'charger9 trigger9 device');
  for (let n = 1; n <= 8; n++) {
    const p = aa(n);
    assert.ok(p.warn.includes('cellsOut'));
    const volts = p.parts.at(-1).volts;
    assert.ok(volts >= p.range[0] && volts <= p.range[1] * 1.02, `${n} cells get ${volts} V, made for ${p.range}`);
  }
  assert.equal(aa(0).stop, 'numbers');
});

test('lithium cells are charged gently', () => {
  const cell = (capacity, more = {}) => plan({ kind: 'liion', capacity, series: 1, jack: false, ...more });
  for (const capacity of [100, 150, 500, 1200, 2000, 5000]) {
    const { milliamps, ohms } = cell(capacity).parts[1];
    assert.ok(milliamps <= capacity / 2 && milliamps <= 1000);
    // What the board really does with this resistor
    assert.ok(1200 / ohms <= milliamps / 1000 + 1e-9, `${capacity} mAh: ${ohms} ohm`);
  }
  assert.ok(cell(500).warn.includes('programNeeded'));
  assert.ok(!cell(3000).warn.includes('programNeeded'));
  assert.equal(cell(60).stop, 'tinyCell');
  assert.equal(cell(2000, { series: 2 }).stop, 'seriesPack');
  assert.equal(cell(2000, { jack: true }).stop, 'useJack');
  assert.equal(resistor(1200), 1200);
  assert.equal(resistor(4800), 5600);
});

test('what must not be done is not planned', () => {
  assert.equal(plan({ kind: 'mains' }).stop, 'mains');
  assert.equal(adapter(9, 1, { output: 'ac' }).stop, 'acOutput');
  assert.equal(adapter(48, 1).stop, 'tooHigh');
  assert.equal(adapter(20, 6).stop, 'tooMuch');
  for (const bad of [NaN, 0, -5, Infinity]) assert.ok(adapter(bad, 1).stop);
  assert.ok(adapter(9, 1, { polarity: 'unknown' }).warn.includes('polarityUnknown'));
  assert.ok(adapter(19, 3).warn.includes('laptop'));
});

test('every answer has words in both languages', () => {
  const shape = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x && typeof x === 'object' && !Array.isArray(x) ? shape(x) : typeof x]));
  assert.deepEqual(shape(tr), shape(en));
  const all = [adapter(12, 3), adapter(3.3, 0.1), adapter(24, 2), adapter(9, 1, { polarity: 'negative' }), plan({ kind: 'aa', count: 3, amps: 1 }), plan({ kind: 'liion', capacity: 500, series: 1 })];
  for (const t of [en, tr]) {
    for (const p of all) {
      for (const x of p.parts) {
        const [name, note] = t.part[x.id](x);
        assert.ok(name && typeof note === 'string' && !/undefined|NaN/.test(name + note), name + note);
        assert.ok(t.short[x.id]);
      }
      for (const x of p.steps) assert.ok(t.step[x], x);
      for (const x of p.warn) assert.ok(t.warning[x], x);
    }
  }
});
