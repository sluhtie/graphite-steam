import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { late, unfold, unfoldSheet } from './unfold.mjs';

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
 * The client's main window is a single page of 2000 to 3000 elements, and Steam opens a game in 60 to
 * 140 small steps, each with its own style run. What a plugin draws often has no class at all, but
 * "div:has(...)" for those is tried on every div. Chromium remembers that on each of them for as long
 * as the window is open: from then on every change inside has the boxes around it computed anew. It
 * took 650 ms of style work to open a game instead of 20. ":root.<plugin> div:has(...)" only spares
 * that to the people who don't have the plugin.
 */
const client = ['main', 'dialogs', 'friends', 'menus', 'toasts', 'options/shell', 'options/nav-clean', 'options/hide-url-bar'].flatMap(f => [...new Set(selectors(bare(read(`build/${f}.css`))))]);

test('client: ":has()" on a bare tag stands behind a class', () => {
  // (tools/unfold.mjs has the browser look for that class first.) One on <html> doesn't count, it is
  // above everything. (A dialog has only one <form>.)
  const named = c => /[.#]|^form\b/.test(c.replace(/:(?:has|not)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '')) && !/^(?::root|html)/.test(c);
  const bad = client.filter(s => compounds(s).some(([c], i, all) => c.includes(':has(') && !named(c) && !all.slice(0, i).some(([x]) => named(x))));
  assert.ok(client.some(s => s.includes(':has(')));
  assert.deepEqual(bad, [], 'put a class of the place in front, or go by an attribute or the inline style');
});

test('client: only the last part of a selector looks at the inline style', () => {
  // Steam changes it all the time, on large boxes too: with "[style...] .x" the browser then looks
  // for every .x below
  const bad = client.filter(s => compounds(s).slice(0, -1).some(([x]) => /\[(?:style|class|id)\b/.test(x)));
  assert.deepEqual(bad, []);
});

test('lists are written out where the browser would try them on every element (tools/unfold.mjs)', () => {
  assert.deepEqual(unfold('.x > :is(.a, .b):hover'), ['.x > .a:hover', '.x > .b:hover']);
  assert.deepEqual(unfold(':is(#a, .b.c)::before'), ['#a::before', ':where(.b.c):not(#gr-0)::before']);
  assert.deepEqual(unfold('.x :is(a[href="/x, y"], a:not(.b, #c))'), ['.x :where(a[href="/x, y"]):not(#gr-0):not(gr-0)', '.x a:not(.b, #c)']);
  assert.deepEqual(unfold('.x :is(.a .b, .c)'), ['.x :is(.a .b)', '.x .c:not(.gr-0)']);
  // in front of a tag as well
  assert.deepEqual(unfold(':is(.a, .b) div'), ['.a div', '.b div']);
  assert.deepEqual(unfold('.x > .y:where(.a, div) > span:hover'), ['.x > .y:where(.a) > span:hover', '.x > .y:where(div) > span:hover']);
  for (const s of ['.x', ':is(.a, .b) .c', '.x:is(.a, .b)', '.x :is(.a)', '.x :is(.a::part(b), .c)', ':not(.a, .b) > div']) assert.deepEqual(unfold(s), [s]);
  const bad = [...selectors(css), ...client].filter(s => { const [c] = compounds(s).at(-1); return c.startsWith(':is(') && split(c.slice(4, c.indexOf(')')), ',').length > 1 && !plain(c).match(/[.#[]/); });
  assert.deepEqual(bad.filter(s => unfold(s).length > 1), [], 'tried on every element of the page');
});

test('":has()" comes after everything else in a selector (tools/unfold.mjs)', () => {
  assert.equal(late('.x > div:has(a):hover::after'), '.x > div:hover:where(.x > div):has(a)::after');
  assert.equal(late('.x .y.z:not(:has(*), .b):first-child'), '.x .y.z:first-child:where(.x .y.z):not(:has(*), .b)');
  for (const s of ['.x > div', 'div:has(a)', '.x:has(a) + div:has(b)']) assert.equal(late(s), s);
  // else Steam's Chromium looks for it in every such element of every page
  const bad = [...selectors(css), ...client].filter(s => { const c = compounds(s), [last] = c.at(-1); return c.length > 1 && last.includes(':has(') && !/^[^:]*(?::(?!has\(|where\()[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?)*:where\(/.test(last); });
  assert.deepEqual(bad, []);
});

test('":has()" only stands in the last part of a selector (tools/unfold.mjs)', () => {
  const sheet = css => unfoldSheet(css, 't').replace(/\s+/g, ' ');
  assert.equal(sheet('.x:has(a) .y { top: 0 }'), '@container style(--gr-has-t-1: 1) { .x .y:not(gr-0) { top: 0 } } .x:has(a) { --gr-has-t-1: 1 }');
  // an .x without a link can be inside of one with it: for its own children it says 0 again
  assert.equal(sheet('.x:has(.a) > div::before { top: 0 }'), '@container style(--gr-has-t-1: 1) { .x > div:not(.gr-0)::before { top: 0 } } .x { --gr-has-t-1: 0 } .x:has(.a) { --gr-has-t-1: 1 }');
  // the rest of a list stays, and a second selector with the same box shares its variable
  assert.equal(sheet('.z, .x:has(a) i { top: 0 } .x:has(a) b { left: 0 }'), '.z { top: 0 } @container style(--gr-has-t-1: 1) { .x i:not(gr-0) { top: 0 } } @container style(--gr-has-t-1: 1) { .x b:not(gr-0) { left: 0 } } .x:has(a) { --gr-has-t-1: 1 }');
  // in a rule nested in another one
  assert.equal(sheet('.p { & > .x:has(a) .y { top: 0 } }'), '.p { @container style(--gr-has-t-1: 1) { & > .x .y:not(gr-0) { top: 0 } } } .p > .x:where(.p > .x):has(a) { --gr-has-t-1: 1 }');
  // what comes after a box isn't inside of it
  for (const s of ['.x:has(a) { top: 0 }', '.x:has(a) + div { top: 0 }', '.x:has(a) ~ .y > b { top: 0 }']) assert.equal(sheet(s), s);
  // which elements a change inside of such a box can reach, Chromium looks up in one list for all
  // rules and all pages: a single "div" there is every div below each box that has a ":has()"
  const bad = [...selectors(css), ...client].filter(s => compounds(s).slice(0, -1).some(([c]) => c.includes(':has(')));
  assert.deepEqual(bad, []);
});
