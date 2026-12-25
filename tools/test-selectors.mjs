import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { unfold } from './unfold.mjs';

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
 *
 * The styles that scripts bring along count too: "html:has(.gr-ps-cats) ..." in
 * points.js made the Points Shop need 17 s for its styles in a narrow window,
 * because the script marks hundreds of elements and each mark had it checked.
 */
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const inScripts = ['points', 'marketing', 'nav', 'shell'].flatMap(f => [...read(`src/scripts/${f}.js`).matchAll(/const (?:css|frame) = `([\s\S]*?)`/g)].map(m => m[1].replace(/\$\{[^}]*\}/g, 'x')));
// (brackets and commas in quotes would confuse the parser below)
const bare = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"\n]*"/g, q => q.replace(/[^\w"-]/g, '_'));
const css = bare([read('build/options/webkit.css'), ...inScripts].join('\n'));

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
  assert.ok(withHas.length > 100, `${withHas.length} selectors with :has()`);
  assert.equal(inScripts.length, 6, 'stylesheets in scripts');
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

test('no "#page div:has(...)"', () => {
  // tried on every box in it, the outer ones too: whenever something is added inside,
  // Chromium computes all of the page anew (the news hub needed nine times as long to scroll)
  const page = /^(?:#responsive_page_template_content|#(?:Store|Community)Template|\.react_landing_background|\.gr-(?:newshub|hub-browser|com|[pc]-[\w-]+))$/;
  const bad = withHas.filter(s => compounds(s).some(([c], i, all) => i && c.includes(':has(') && /^(?:div|\*)?(?:$|:)/.test(plain(c)) && all[i - 1][1] === ' ' && page.test(plain(all[i - 1][0]))));
  assert.deepEqual(bad, [], 'use a class from web-recolor.js (BOXES)');
});

test('no :has() that depends on what Steam or we change all the time', () => {
  const bad = withHas.filter(s => /:has\((?:[^()]|\([^()]*\))*\[(?:style|class|id|data-gr-[\w-]+)\b/.test(s));
  assert.deepEqual(bad, [], 'look for a class, a tag or another attribute');
});

test('no "[style...] > div" or "[class...] *"', () => {
  // whatever changes its style, its classes or its id, Chromium then computes all divs
  // below it anew, or everything: on every page, for every element (a hub loaded with six
  // such runs over 2700 elements instead of two)
  const bad = [...new Set(selectors(css))].filter(s => { const c = compounds(s).map(([x]) => x); return c.slice(0, -1).some(x => /\[(?:style|class|id)\b/.test(x)) && !/[.#]/.test(plain(c.at(-1))); });
  assert.deepEqual(bad, [], 'name the classes, or set one (BOXES in web-recolor.js)');
});

/*
 * The client's main window is a single page of some 3000 elements, and Steam opens a game in about
 * 180 small steps, each with its own style run. What a plugin draws often has no class at all:
 * "div:has(...)" for those made that a fifth slower, for everyone, with or without the plugin.
 * (dialogs.css may have them, its windows are small: that is what plugins-windows.css is for.)
 */
const client = ['main', 'friends', 'menus', 'toasts', 'options/shell', 'options/nav-clean', 'options/hide-url-bar'].flatMap(f => [...new Set(selectors(bare(read(`build/${f}.css`))))]);

test('client: ":has()" on a bare tag stands behind a class', () => {
  // the browser only tries it below an element with that class, ":root.<plugin>" will do:
  // Millennium puts the names of active plugins on <html>
  const named = c => /[.#[]/.test(c.replace(/:(?:has|not)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, ''));
  const bad = client.filter(s => compounds(s).some(([c], i, all) => c.includes(':has(') && !named(c) && !all.slice(0, i).some(([x]) => named(x))));
  assert.ok(client.some(s => s.includes(':has(')));
  assert.deepEqual(bad, [], 'put ":root.<plugin>" or a class in front, or move it to plugins-windows.css');
});

test('client: no "[style...] > div"', () => {
  const bad = client.filter(s => { const c = compounds(s); return c.slice(0, -1).some(([x, next]) => next !== '+' && /\[(?:style|class|id)\b/.test(x)) && !/[.#]/.test(plain(c.at(-1)[0])); });
  assert.deepEqual(bad, [], 'let only the last part of the selector look at the style');
});

test('lists at the end of a selector are written out (tools/unfold.mjs)', () => {
  assert.deepEqual(unfold('.x > :is(.a, .b):hover'), ['.x > .a:hover', '.x > .b:hover']);
  assert.deepEqual(unfold(':is(#a, .b.c)::before'), ['#a::before', ':where(.b.c):not(#gr-0)::before']);
  assert.deepEqual(unfold('.x :is(a[href="/x, y"], a:not(.b, #c))'), ['.x :where(a[href="/x, y"]):not(#gr-0):not(gr-0)', '.x a:not(.b, #c)']);
  assert.deepEqual(unfold('.x :is(.a .b, .c)'), ['.x :is(.a .b)', '.x .c:not(.gr-0)']);
  for (const s of ['.x', ':is(.a, .b) .c', '.x:is(.a, .b)', '.x :is(.a)', '.x :is(.a::part(b), .c)']) assert.deepEqual(unfold(s), [s]);
  const bad = [...selectors(css), ...client].filter(s => { const [c] = compounds(s).at(-1); return c.startsWith(':is(') && split(c.slice(4, c.indexOf(')')), ',').length > 1 && !plain(c).match(/[.#[]/); });
  assert.deepEqual(bad.filter(s => unfold(s).length > 1), [], 'tried on every element of the page');
});
