// Works out which parts a device needs to run from USB-C. No page, no texts: see text.js for the words.

/** The fixed steps that every USB PD charger of enough power offers. 12 V is not one of them. */
export const STEPS = [5, 9, 15, 20];

/** What a charger gives at each step at most, however large it is. */
export const LIMIT = { 5: 3, 9: 3, 15: 3, 20: 5 };

/** The smallest charger that has to offer this voltage by the rules of USB PD. */
const SMALLEST = { 5: 15, 9: 18, 12: 30, 15: 30, 20: 60 };
const SIZES = [15, 18, 20, 25, 30, 45, 60, 65, 100];

const near = (a, b, share) => Math.abs(a - b) <= b * share + 1e-9;
const round = (n) => Math.round(n * 100) / 100;

/** Loss of a voltage converter, and some room, because small chargers get hot at their limit. */
export function charger(step, watts, converter) {
  if (step === 5) return SMALLEST[5]; // a larger one gives no more than 3 A at 5 V
  const wanted = Math.max(SMALLEST[step], (converter ? watts / 0.88 : watts) * 1.15);
  return SIZES.find((s) => s >= wanted - 1e-9) ?? null;
}

/** @returns {{ stop: string } | { parts: object[], steps: string[], warn: string[], watts: number, charger: number, other?: object }} */
export function plan(input) {
  const { kind } = input;
  if (kind === 'mains') return { stop: 'mains' };
  if (kind === 'liion') return lithium(input);
  if (kind === 'aa') return cells(input);
  if (input.output === 'ac') return { stop: 'acOutput' };

  const { volts, amps } = input;
  if (!(volts > 0) || !(amps > 0)) return { stop: 'numbers' };
  if (volts > 28) return { stop: 'tooHigh' };
  const out = supply(volts, amps);
  if (out.stop) return out;
  const warn = [...out.warn];
  if (input.polarity === 'unknown') warn.push('polarityUnknown');
  if (input.polarity === 'negative') warn.push('polarityNegative');
  if (volts >= 18) warn.push('laptop');
  return { ...out, warn, polarity: input.polarity ?? 'positive' };
}

function supply(volts, amps) {
  const watts = round(volts * amps);
  if (watts > 90) return { stop: 'tooMuch' };
  const base = { watts, warn: [], steps: ['measure', 'cable', 'both'] };
  const make = (step, converter) => {
    const size = charger(step, watts, converter);
    if (size === null) return null;
    const parts = [{ id: 'charger', watts: size, volts: step }];
    if (step === 5) parts.push({ id: 'socket' });
    else parts.push({ id: 'trigger', volts: step, amps: round(converter ? watts / 0.88 / step : amps) });
    if (converter) parts.push({ id: converter, from: step, volts, amps });
    parts.push({ id: 'device', volts, amps });
    const steps = [...base.steps];
    if (step === 5) steps.unshift('resistors');
    else steps.unshift('setTrigger');
    if (converter === 'buck' || converter === 'boost') steps.splice(1, 0, 'setConverter');
    return { ...base, parts, steps, charger: size, warn: size > 60 ? ['cable5A'] : [] };
  };

  // 5 V without any conversation between charger and device. A plain socket may take 3 A at most.
  if (near(volts, 5, 0.05) && amps <= LIMIT[5]) return make(5, null);
  if (volts < 4.75 && watts / 0.88 / 5 <= 2.5) {
    // A small linear regulator is enough when little is lost in it, and it needs some volts to work with
    const heat = (5 - volts) * amps;
    return make(5, volts <= 3.6 && amps <= 0.5 && heat <= 0.8 ? 'ldo' : 'buck');
  }
  for (const step of [9, 15, 20]) if (near(volts, step, step === 20 ? 0.06 : 0.05) && amps <= LIMIT[step]) return make(step, null) ?? { stop: 'tooMuch' };

  // Between the steps: a little power comes from 5 V, so that every charger works
  const small = volts > 5 && watts / 0.85 / 5 <= 2;
  if (small) {
    const p = make(5, 'boost');
    if (near(volts, 12, 0.05)) p.other = { id: 'trigger12' };
    return p;
  }
  const step = STEPS.find((s) => s > 5 && (s > volts * 1.1 || s === 20) && watts / 0.88 / s <= LIMIT[s]);
  if (!step) return { stop: 'tooMuch' };
  const p = make(step, step > volts ? 'buck' : 'boost');
  if (!p) return { stop: 'tooMuch' };
  if (near(volts, 12, 0.05)) p.other = { id: 'trigger12' };
  return p;
}

/** Replaceable cells: the device accepts a range, from nearly empty to new. */
function cells({ count, amps }) {
  if (!(count >= 1 && count <= 8) || !(amps > 0)) return { stop: 'numbers' };
  const low = round(count * 1.1);
  const high = round(count * 1.6);
  // Any fixed step inside this range needs no converter at all
  const step = [5, 9].find((s) => s >= low && s <= high * 1.02);
  const volts = step ?? round(count * 1.5);
  const p = supply(volts, amps);
  if (p.stop) return p;
  const warn = [...p.warn, 'cellsOut'];
  if (count === 3) {
    // New cells give 4.8 V, so 5 V is a little more than it ever saw
    const three = supply(5, amps);
    if (three.stop) return three;
    const parts = [...three.parts];
    parts.splice(-1, 1, { id: 'diode', amps }, { id: 'device', volts: 4.6, amps });
    return { ...three, parts, warn, range: [low, high], polarity: 'cells' };
  }
  return { ...p, warn, range: [low, high], polarity: 'cells' };
}

/** A lithium battery inside. The charger chip decides how fast it is filled. */
function lithium({ capacity, series, jack }) {
  if (jack) return { stop: 'useJack' };
  if (!(capacity > 0)) return { stop: 'numbers' };
  if (series > 1) return { stop: 'seriesPack' };
  // Half of the capacity per hour is gentle for every cell. The module cannot do more than 1 A.
  const current = Math.min(1000, Math.floor(capacity / 2));
  if (current < 50) return { stop: 'tinyCell' };
  return {
    watts: round((5 * current) / 1000),
    charger: 15,
    parts: [
      { id: 'charger', watts: 15, volts: 5 },
      { id: 'tp4056', milliamps: current, ohms: resistor(1200 / (current / 1000)) },
      { id: 'cell', capacity },
      { id: 'device', volts: 3.7 },
    ],
    steps: ['cellCheck', 'program', 'noTape', 'cToC', 'watchFirst'],
    warn: ['lithium', ...(current >= 1000 ? [] : ['programNeeded'])],
    polarity: 'cells',
  };
}

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
/** The next larger resistor that shops have. Larger means less current, so it errs to the safe side. */
export function resistor(ohms) {
  for (let decade = 1; decade < 1e6; decade *= 10) for (const e of E12) if (e * decade >= ohms * 0.999) return e * decade;
  return null;
}
