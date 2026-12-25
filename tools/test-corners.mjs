import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/*
 * The option "Corners: Sharp" only sets the variables --gr-radius-* (options/corners-sharp.css).
 * A corner with a fixed value stays round with it, as most of them did up to 2.3.1. So every
 * corner comes from a variable; what may stay fixed are corners of up to 3px and round dots.
 */
const root = new URL('../src/', import.meta.url);
const files = fs.readdirSync(root, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => /\.(css|js)$/.test(f));
const DOTS = 11; // how many "50%" there are; a new one is only right for a dot or a glow

test('corners follow the option "Corners"', () => {
  const fixed = [];
  let dots = 0;
  for (const file of files) {
    const text = fs.readFileSync(new URL(file, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, value] of text.matchAll(/border(?:-[a-z]+){0,2}-radius\s*:\s*([^;}`]+)/g)) {
      const own = value.replace(/var\([^()]*\)/g, 'var').replace(/calc\([^()]*\)/g, 'calc');
      if (/\b50%/.test(own)) dots++;
      else if ((own.match(/\d+(?=px)/g) || []).some(px => px > 3)) fixed.push(`${file}: ${value.trim()}`);
    }
  }
  assert.deepEqual(fixed, []);
  assert.ok(dots <= DOTS, `${dots} times "50%": use var(--gr-radius-pill) for anything that isn't a dot`);
});

test('Sharp sets every corner variable there is', () => {
  const names = file => [...fs.readFileSync(new URL(file, root), 'utf8').matchAll(/(--gr-radius[\w-]*)\s*:/g)].map(m => m[1]).sort();
  assert.deepEqual(names('options/corners-sharp.css'), names('partials/tokens.css'));
  const used = new Set(files.flatMap(f => fs.readFileSync(new URL(f, root), 'utf8').match(/--gr-radius(?:-\w+)?/g) || []));
  for (const name of used) assert.ok(names('partials/tokens.css').includes(name), name + ' is not defined');
});
