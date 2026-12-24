import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

/*
 * :has() in the CSS for Steam's web pages.
 *
 * The store moves things by script in every frame (the covers behind "Explore
 * your discovery queue", trailers, carousels), and one of Steam's own rules has
 * a :has([style...]). So on each of those changes Chromium checks every element
 * again on which any :has() was ever tried. That costs nothing for
 * ".gr-card:has(> img)". It costs 30 ms per frame, a whole CPU core, once a rule
 * was tried on the outer boxes of the page. These tests keep the shapes out that
 * do that; such parts get a class in src/scripts/web-recolor.js instead.
 */
const css = fs.readFileSync(new URL('../build/options/webkit.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// splits at the given characters, but not inside of brackets
const split = (text, at) => {
  const parts = [''];
  let depth = 0;
  for (const c of text) {
    if ('(['.includes(c)) depth++;
    if (')]'.includes(c)) depth--;
    if (!depth && at.includes(c)) parts.push(''); else parts[parts.length - 1] += c;
  }
  return parts;
};
// every selector of the sheet, the nested ones written out
function selectors(text, parents = ['']) {
  const out = [];
  for (let i = 0; i < text.length;) {
    const open = text.slice(i).search(/[{};]/) + i;
    if (open < i) break;
    if (text[open] !== '{') { i = open + 1; continue; }
    let end = open + 1;
    for (let depth = 1; depth && end < text.length; end++) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
    const head = text.slice(i, open).trim();
    const own = head.startsWith('@') ? parents : split(head, ',').flatMap(s => parents.map(p => (s.includes('&') ? s.replaceAll('&', p) : p + ' ' + s).trim().replace(/\s+/g, ' ')));
    if (!head.startsWith('@')) out.push(...own);
    if (!/^@(?:keyframes|font-face)/.test(head)) out.push(...selectors(text.slice(open + 1, end - 1), own));
    i = end;
  }
  return out;
}
// [compound, the combinator after it] of a selector
const compounds = selector => {
  const parts = split(selector.replace(/\s*([>+~])\s*(?![^([]*[)\]])/g, '$1'), ' >+~');
  let at = 0;
  return parts.map(p => { at += p.length + 1; return [p, selector.replace(/\s*([>+~])\s*(?![^([]*[)\]])/g, '$1')[at - 1] || '']; });
};
// a compound without its :has(), :not(), :is() ...
const plain = compound => { let s = compound, before; do { before = s; s = s.replace(/:[\w-]+\([^()]*\)/g, ''); } while (s !== before); return s; };
const withHas = [...new Set(selectors(css))].filter(s => s.includes(':has('));

test('the parser finds the rules', () => {
  assert.ok(withHas.length > 50, `${withHas.length} selectors with :has()`);
});

test('no :has() on the page itself', () => {
  const bad = withHas.filter(s => compounds(s).some(([c]) => c.includes(':has(') && /^(?:html|body|:root)/.test(c)));
  assert.deepEqual(bad, [], 'give <html> a class instead: HOLDS in web-recolor.js');
});

test('no "div:has(...) something"', () => {
  // looking for the div, Chromium tries :has() on every box up to the page's root
  const bad = withHas.filter(s => compounds(s).some(([c, next]) => next === ' ' && c.includes(':has(') && /^(?:div|\*)?(?:$|:)/.test(plain(c))));
  assert.deepEqual(bad, [], 'use ">" or a class from web-recolor.js');
});

test('no :has() that depends on what Steam changes all the time', () => {
  const bad = withHas.filter(s => /:has\((?:[^()]|\([^()]*\))*\[(?:style|class|id)\b/.test(s));
  assert.deepEqual(bad, [], 'look for a class, a tag or another attribute');
});
