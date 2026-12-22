import { plan } from './plan.js';
import { en, tr } from './text.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const words = { en, tr };
const first = { kind: 'adapter', volts: '9', amps: '1', output: 'dc', polarity: 'positive', count: '3', cellAmps: '0.5', capacity: '1200', series: '1', jack: '', lang: navigator.language.startsWith('tr') ? 'tr' : 'en' };
let state = { ...first };

function load() {
  state = { ...first };
  for (const [k, value] of new URLSearchParams(location.hash.slice(1))) if (Object.hasOwn(first, k)) state[k] = value.slice(0, 12);
  if (!Object.hasOwn(words, state.lang)) state.lang = 'en';
  if (!Object.hasOwn(en.kinds, state.kind)) state.kind = 'adapter';
}

const number = (s) => Number(String(s).replace(',', '.'));

function result() {
  const { kind } = state;
  if (kind === 'aa') return plan({ kind, count: number(state.count), amps: number(state.cellAmps) });
  if (kind === 'liion') return plan({ kind, capacity: number(state.capacity), series: number(state.series), jack: state.jack === '1' });
  return plan({ kind, volts: number(state.volts), amps: number(state.amps), output: state.output, polarity: state.polarity });
}

/** The parts as boxes with two wires between them. */
function drawing(p, t) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attributes, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, value] of Object.entries(attributes)) e.setAttribute(k, value);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  // On a phone the boxes go from top to bottom
  const tall = innerWidth < 720;
  const [W, H, GAP] = [150, 74, 46];
  const parts = p.parts.filter((x) => x.id !== 'cell');
  const cell = p.parts.find((x) => x.id === 'cell');
  const n = parts.length;
  const width = tall ? (cell ? 372 : 330) : n * W + (n - 1) * GAP + 8;
  const height = (tall ? n * H + (n - 1) * GAP : H) + (cell && !tall ? 100 : 0) + 8;
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${t.wiring}: ${p.parts.map((x) => t.short[x.id]).join(' → ')}` });
  root.style.maxWidth = `${width * 1.15}px`;
  const wire = (x1, y1, x2, y2, minus) => root.append(svg('line', { x1, y1, x2, y2, class: minus ? 'minus' : 'plus' }));
  const box = (x, y, part) => {
    root.append(svg('rect', { x, y, width: W, height: H, rx: 6, class: `box ${part.id}` }));
    root.append(svg('text', { x: x + W / 2, y: y + 33, class: 'name' }, t.short[part.id]));
    const volts = part.id === 'charger' ? `${part.watts} W` : part.volts ? `${+part.volts.toFixed(2)} V` : part.id === 'cell' ? `${part.capacity} mAh` : part.milliamps ? `${part.milliamps} mA` : part.id === 'socket' ? '5 V' : '';
    root.append(svg('text', { x: x + W / 2, y: y + 54, class: 'value' }, volts));
  };
  parts.forEach((part, i) => {
    const x = tall ? (cell ? 4 : 90) : 4 + i * (W + GAP);
    const y = tall ? 4 + i * (H + GAP) : 4;
    if (i > 0) {
      const usb = i === 1;
      if (tall) {
        wire(x + 50, y - GAP, x + 50, y);
        if (!usb) wire(x + 100, y - GAP, x + 100, y, true);
        root.append(svg('text', { x: x + (usb ? 60 : 38), y: y - GAP / 2 + 5, class: usb ? 'sign left' : 'sign right' }, usb ? 'USB-C' : '+'));
        if (!usb) root.append(svg('text', { x: x + 110, y: y - GAP / 2 + 5, class: 'sign left' }, '−'));
      } else {
        wire(x - GAP, y + 24, x, y + 24);
        if (!usb) wire(x - GAP, y + 52, x, y + 52, true);
        root.append(svg('text', { x: x - GAP / 2, y: y + 17, class: 'sign' }, usb ? 'USB-C' : '+'));
        if (!usb) root.append(svg('text', { x: x - GAP / 2, y: y + 67, class: 'sign' }, '−'));
      }
    }
    box(x, y, part);
    if (cell && part.id === 'tp4056' && !tall) {
      wire(x + 45, y + H, x + 45, y + H + 26);
      wire(x + 105, y + H, x + 105, y + H + 26, true);
      root.append(svg('text', { x: x + 38, y: y + H + 18, class: 'sign right' }, 'B+'), svg('text', { x: x + 112, y: y + H + 18, class: 'sign left' }, 'B−'));
      box(x, y + H + 26, cell);
    }
    if (cell && part.id === 'tp4056' && tall) {
      wire(x + W, y + 24, x + W + 64, y + 24);
      wire(x + W, y + 52, x + W + 64, y + 52, true);
      root.append(svg('text', { x: x + W + 32, y: y + 17, class: 'sign' }, 'B+'), svg('text', { x: x + W + 32, y: y + 68, class: 'sign' }, 'B−'));
      box(x + W + 64, y, cell);
    }
  });
  return root;
}

function render() {
  const t = words[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  for (const k of ['adapter', 'aa', 'liion', 'mains']) $(`kind-${k}`).textContent = t.kinds[k];
  for (const e of $('polarity').options) e.textContent = t.polarities[e.value];
  for (const group of document.querySelectorAll('[data-kind]')) group.hidden = group.dataset.kind !== state.kind;
  for (const e of document.querySelectorAll('[name]')) {
    if (e.type === 'radio') e.checked = e.value === state[e.name];
    else if (e.type === 'checkbox') e.checked = state[e.name] === '1';
    else if (e !== document.activeElement) e.value = state[e.name];
  }

  const p = result();
  const out = $('out');
  if (p.stop) {
    const [head, text] = t.stop[p.stop];
    out.className = p.stop === 'numbers' ? 'stop quiet' : 'stop';
    out.replaceChildren(el('h2', { textContent: head }), el('p', { textContent: text }));
    return;
  }
  out.className = '';
  const list = p.parts.filter((x) => x.id !== 'device').map((x) => {
    const [name, note] = t.part[x.id](x);
    return el('li', {}, el('strong', { textContent: name }), el('span', { textContent: note }));
  });
  out.replaceChildren(
    el('p', { className: 'facts', textContent: [t.uses(p), p.range ? t.range(p) : ''].join(' ') }),
    el('h2', { textContent: t.wiring }), el('div', { className: 'drawing' }, drawing(p, t)),
    el('h2', { textContent: t.parts }), el('ul', { className: 'parts' }, ...list),
    ...(p.other ? [el('p', { className: 'other' }, el('strong', { textContent: `${t.another}: ` }), t[p.other.id])] : []),
    ...(p.warn.length ? [el('h2', { textContent: t.careful }), el('ul', { className: 'warn' }, ...p.warn.map((x) => el('li', { textContent: t.warning[x] })))] : []),
    el('h2', { textContent: t.todo }), el('ol', {}, ...p.steps.filter((x) => x !== 'program' || p.warn.includes('programNeeded')).map((x) => el('li', { textContent: t.step[x] }))),
  );
}

function save() {
  const q = new URLSearchParams();
  for (const [k, value] of Object.entries(state)) if (value !== first[k] || k === 'lang') q.set(k, value);
  history.replaceState(null, '', `#${q}`);
}

$('form').addEventListener('input', (e) => {
  const { name, type, value, checked } = e.target;
  if (!Object.hasOwn(first, name)) return;
  state[name] = type === 'checkbox' ? (checked ? '1' : '') : value;
  save();
  render();
});
$('form').addEventListener('submit', (e) => e.preventDefault());
for (const lang of ['en', 'tr']) $(lang).onclick = () => { state.lang = lang; save(); render(); };
$('share').onclick = async () => {
  save();
  try {
    await navigator.clipboard.writeText(location.href);
    $('share').textContent = words[state.lang].copied;
  } catch {
    prompt('', location.href);
  }
  setTimeout(() => ($('share').textContent = words[state.lang].share), 1800);
};
addEventListener('hashchange', () => { load(); render(); });
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; render(); } });
load();
render();
