// Big Picture is recolored by brightness and hue, not by class (src/scripts/big-picture.js).
// These are Steam's own colors and what has to become of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../src/scripts/big-picture.js', import.meta.url), 'utf8');
const start = code.indexOf('const RAMP ='), end = code.indexOf('/* --- Style sheets');
assert.ok(start >= 0 && end > start);
const context = vm.createContext({});
vm.runInContext(code.slice(start, end), context);
const map = (value, prop = 'background-color') => vm.runInContext(`mapValue(${JSON.stringify(value)}, ${JSON.stringify(prop)})`, context);

test('blue-greys become the theme\'s, from the background to the text', () => {
  assert.equal(map('#0e141b'), 'var(--gr-bg)');
  assert.match(map('#23262e'), /--gr-surface-2/);
  assert.match(map('#3d4450'), /--gr-surface-3/);
  assert.match(map('#67707b', 'color'), /--gr-text-3/);
  assert.match(map('#8b929a', 'color'), /--gr-text-2/);
  assert.equal(map('#dfe3e6', 'color'), 'var(--gr-text)');
  // written either way, with an alpha, and inside a gradient
  assert.equal(map('rgb(14, 20, 27)'), 'var(--gr-bg)');
  assert.equal(map('rgba(14, 20, 27, 0.5)'), 'color-mix(in srgb, var(--gr-bg) 50%, transparent)');
  assert.doesNotMatch(map('linear-gradient(90deg, #2e323acc 0%, #24282fcc 95%)', 'background-image'), /#/);
});

test('a brighter grey never becomes a darker one', () => {
  const order = ['--gr-bg', '--gr-surface', '--gr-surface-2', '--gr-surface-3', '--gr-text-3', '--gr-text-2', '--gr-text'];
  const height = value => {
    const mix = value.match(/var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)/);
    return mix ? order.indexOf(mix[3]) + mix[2] / 100 : order.indexOf(value.match(/var\((--[\w-]+)\)/)[1]);
  };
  let last = -1;
  for (let g = 12; g < 232; g += 4) {
    const now = height(map(`rgb(${g}, ${g + 3}, ${g + 9})`));
    assert.ok(now >= last, `${g}: ${now} after ${last}`);
    last = now;
  }
});

test('Steam\'s blue becomes the accent, as text its readable form', () => {
  assert.equal(map('#1a9fff'), 'var(--gr-accent)');
  assert.equal(map('#1a9fff', 'color'), 'var(--gr-accent-text)');
  assert.match(map('#135787'), /--gr-accent/);
  assert.match(map('rgba(255, 255, 255, 0.6)', 'outline-color'), /--gr-accent-text/);
});

test('every other color stays', () => {
  for (const color of ['#ffffff', '#000000', '#59bf40', '#c5170b', '#57146e', '#ffc82c', '#e64a35', '#808080']) assert.equal(map(color), color);
  assert.equal(map('rgba(255, 255, 255, 0.1)'), 'rgba(255, 255, 255, 0.1)');
});
