/*
 * Rewrites selectors so that Chromium finds the rules for an element quickly, and has little to
 * look at again when something on the page changes. They mean the same as before.
 *
 * 1. Lists are written out: ".x :is(.a, .b)" becomes ".x .a, .x .b".
 *
 * Chromium files every rule under an id, a class, an attribute or a tag of the
 * last part of its selector, and tries on an element only the rules filed under
 * something it has. ":is(.a, .b)" at the end can't be filed: such a rule is tried
 * on every element of the page. There were about 240 of them in the web CSS.
 * Without them the store and the community need a fifth to two fifths less time
 * for their styles while a page loads (news hub 440 -> 282 ms, start page
 * 446 -> 268 ms, December 2026).
 *
 * In front of a tag a list costs as well. ".a div" is dropped at once for a div without any .a
 * around it, for ":is(.a, .b) div" Chromium goes through all the boxes around every div. (Game
 * pages: 267 -> 210 ms.)
 *
 * In ":is(#a, .b)" every entry weighs as much as the heaviest one, so a lighter
 * entry gets a ":not()" that is always true.
 *
 * 2. ":has()" comes last: ".x > div:has(a)" becomes ".x > div:where(.x > div):has(a)".
 *
 * Steam's Chromium (126) looks for the link in every div of a page before it looks whether there is
 * an .x around it, in pages without any .x as well. The web CSS has 150 such rules, nearly all of
 * them for a single page. They made most of the work with styles: 340 ms for everything in the
 * points shop, now 64 (without Graphite 44).
 *
 * 3. ":has()" only stands in the last part: ".x:has(a) > div { ... }" becomes
 *
 *      .x:has(a) { --gr-has-1: 1 }
 *      @container style(--gr-has-1: 1) { .x > div { ... } }
 *
 * What changes inside of a box with ":has()" can change what is below it. Which elements that could
 * be, Chromium collects from all rules of a page into one list, and goes by it for every such box,
 * Valve's too. ".x:has(a) > div" puts "all divs, whenever a link comes in" on it, even on a page
 * without any .x. (Scrolling through the points shop: 510 ms, now 60. In newer versions of Chromium
 * the winter sale took 5.7 s instead of 0.5.)
 */
const NAME = '(?:[\\w-]|\\\\.|[^\\0-\\x7f])+';
const PIECE = new RegExp(`(?<id>#${NAME})|(?<cls>\\.${NAME})|(?<attr>\\[)|::(?<element>${NAME})|:(?<pseudo>${NAME})(?<args>\\()?|(?<tag>${NAME})|(?<parent>&)|[\\s\\S]`, 'y');
const heavier = (a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2];
const pad = by => ':not(#gr-0)'.repeat(by[0]) + ':not(.gr-0)'.repeat(by[1]) + ':not(gr-0)'.repeat(by[2]);

// where `chars` next appear outside of brackets, strings and comments, or the end
function find(text, from, chars) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { i++; continue; }
    if (c === '"' || c === "'") {
      while (++i < text.length && text[i] !== c) if (text[i] === '\\') i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2) + 1; continue; }
    if (!depth && chars.includes(c)) return i;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
  }
  return text.length;
}
function split(text, chars) {
  const parts = [];
  for (let at = 0, end; at <= text.length; at = end + 1) {
    end = find(text, at, chars);
    parts.push(text.slice(at, end).trim());
  }
  return parts;
}

/** [ids, classes, tags] of a selector, or null where that isn't known here. */
export function weight(selector) {
  const sum = [0, 0, 0];
  const add = w => { if (!w) return false; w.forEach((n, i) => { sum[i] += n; }); return true; };
  for (let at = 0; at < selector.length;) {
    PIECE.lastIndex = at;
    const { id, cls, attr, element, pseudo, args, tag, parent } = PIECE.exec(selector).groups;
    at = PIECE.lastIndex;
    if (id) sum[0]++;
    else if (cls) sum[1]++;
    else if (tag) sum[2]++;
    else if (attr) { sum[1]++; at = find(selector, at, ']') + 1; }
    else if (element || parent) return null;
    else if (pseudo && !args) sum[1]++;
    else if (pseudo) {
      const end = find(selector, at, ')');
      if (/^(?:is|not|has)$/.test(pseudo)) {
        const inner = split(selector.slice(at, end), ',').map(weight);
        if (inner.includes(null) || !add(inner.sort(heavier)[0])) return null;
      } else if (/^nth-/.test(pseudo) && !/\bof\b/.test(selector.slice(at, end))) sum[1]++;
      else if (pseudo !== 'where') return null;
      at = end + 1;
    }
  }
  return sum;
}

// ".x > div:hover" -> [['.x', ''], ['div:hover', ' > ']], each part with what joins it to the one before
function parts(selector) {
  const out = [];
  for (let at = 0, join = ''; at < selector.length;) {
    const end = find(selector, at, ' >+~');
    if (end > at) { out.push([selector.slice(at, end), join]); at = end; continue; }
    while (at < selector.length && ' >+~'.includes(selector[at])) at++;
    join = selector.slice(end, at);
  }
  return out;
}
const whole = list => list.map(([part, join]) => join + part).join('');
const inner = part => { const from = part.indexOf('(') + 1; return split(part.slice(from, find(part, from, ')')), ','); };

// can Chromium file a rule with this last part under an id or a class?
function filed(part) {
  for (let at = 0; at < part.length;) {
    PIECE.lastIndex = at;
    const { id, cls, attr, pseudo, args } = PIECE.exec(part).groups;
    if (id || cls) return true;
    if (args && /^(?:is|where)$/.test(pseudo)) { const list = inner(part.slice(at)); if (list.length === 1 && filed(parts(list[0]).at(-1)[0])) return true; }
    at = PIECE.lastIndex;
    if (attr) at = find(part, at, ']') + 1;
    else if (args) at = find(part, at, ')') + 1;
  }
  return false;
}

// one selector per entry of a list. `before`: what stands before the list, `after`: what follows
function entries(before, kind, list, after) {
  if (kind === 'where') return list.map(entry => `${before}:where(${entry})${after}`);
  const weights = list.map(weight);
  if (weights.includes(null)) return null;
  const most = [...weights].sort(heavier)[0];
  const joined = /[^ >+~]$/.test(before); // "a:is(.b, .c)"
  return list.map((entry, i) => {
    const missing = most.map((n, k) => n - weights[i][k]);
    // "p" next to ".a": a tag can't be taken away again, so it counts nothing at first
    if (missing.some(n => n < 0)) return `${before}:where(${entry})${pad(most)}${after}`;
    // ".x :is(.a .b)": the .a may be outside of the .x
    const keep = (before && find(entry, 0, ' >+~') < entry.length) || (joined && !/^[.#:[]/.test(entry));
    return before + (keep ? `:is(${entry})` : entry) + pad(missing) + after;
  });
}

/** The selectors that one selector becomes. */
export function unfold(selector) {
  const list = parts(selector);
  const [last] = list.at(-1);
  if (last.startsWith(':is(') && inner(last).length > 1) {
    const before = selector.slice(0, selector.length - last.length);
    const all = entries(before, 'is', inner(last), last.slice(find(last, 4, ')') + 1));
    return all ? all.flatMap(unfold) : [selector];
  }
  if (filed(last)) return [selector];
  for (let i = 0, at = 0; i < list.length - 1; i++) {
    at += list[i][1].length;
    const m = /:(is|where)\(/.exec(list[i][0]);
    const options = m && find(list[i][0], 0, '(') > m.index && inner(list[i][0].slice(m.index));
    if (options && options.length > 1) {
      const from = at + m.index, end = find(selector, from + m[0].length, ')') + 1;
      const all = entries(selector.slice(0, from), m[1], options, selector.slice(end));
      if (all) return all.flatMap(unfold);
    }
    at += list[i][0].length;
  }
  return [selector];
}

// the single conditions of a part: "div.a:not(.b)::before" -> ['div', '.a', ':not(.b)', '::before']
function conditions(part) {
  const out = [];
  for (let at = 0; at < part.length;) {
    PIECE.lastIndex = at;
    const { attr, args } = PIECE.exec(part).groups;
    let end = PIECE.lastIndex;
    if (attr) end = find(part, end, ']') + 1;
    else if (args) end = find(part, end, ')') + 1;
    out.push(part.slice(at, end));
    at = end;
  }
  return out;
}

// the selector of a rule nested in another one, written out
const inside = (selector, parent) => !parent ? selector : selector.includes('&') ? selector.replaceAll('&', parent) : `${parent} ${selector}`;

/*
 * The part with ":has()" of a selector that goes on behind it, or null. `known` collects them:
 * selector up to that part, and what follows (">" or not) -> its number, and that selector without
 * any ":has()". A sibling (".x:has(a) + div") can't be told this way, it isn't inside of the .x.
 * `parent`: the selector of the rule around, if there is one.
 */
export function apart(selector, known, parent = '') {
  if (!selector.includes(':has(')) return null;
  const list = parts(selector);
  const at = list.findLastIndex(([part], i) => i < list.length - 1 && part.includes(':has('));
  if (at < 0 || /[+~]/.test(list[at + 1][1])) return null;
  const gone = [];
  const rest = list.map(([part, join], i) => {
    if (i > at || !part.includes(':has(')) return [part, join];
    const all = conditions(part);
    gone.push(...all.filter(c => c.includes(':has(')));
    return [all.filter(c => !c.includes(':has(')).join('') || '*', join];
  });
  const weights = gone.map(weight);
  if (weights.includes(null)) return null;
  // ".x:has(a) > div" and ".x:has(a) div" differ in an .x without an a inside of one with it
  const child = list[at + 1][1].includes('>'), upTo = inside(whole(list.slice(0, at + 1)), parent), key = upTo + (child ? ' >' : '');
  if (!known.has(key)) known.set(key, { n: known.size + 1, upTo, child, plain: inside(whole(rest.slice(0, at + 1)), parent) });
  // the last part weighs what is gone
  const [last, join] = rest.pop();
  const element = last.indexOf('::') < 0 ? last.length : last.indexOf('::');
  const by = weights.reduce((sum, w) => sum.map((n, k) => n + w[k]));
  return { n: known.get(key).n, selector: whole([...rest, [last.slice(0, element) + pad(by) + last.slice(element), join]]) };
}

/** ".x > div:has(a)" -> ".x > div:where(.x > div):has(a)": the ":has()" comes after everything else. */
export function late(selector) {
  const list = parts(selector);
  const [last] = list.at(-1);
  const front = selector.slice(0, selector.length - last.length);
  if (list.length < 2 || !last.includes(':has(') || front.includes(':has(')) return selector;
  const all = conditions(last), end = all.findIndex(c => c.startsWith('::'));
  const own = end < 0 ? all : all.slice(0, end), has = own.filter(c => c.includes(':has(')), rest = own.filter(c => !c.includes(':has('));
  // (its tag and classes once more, not "*": else everything below an .x would count as changed with it)
  const names = rest.filter(c => !/^[:[]/.test(c)).join('') || '*';
  return front + rest.join('') + `:where(${front}${names})` + has.join('') + (end < 0 ? '' : all.slice(end).join(''));
}

/** A whole stylesheet, with the rules nested in rules. `name` keeps the variables of two sheets apart. */
export function unfoldSheet(css, name = 'x') {
  const known = new Map();
  const flag = n => `--gr-has-${name}-${n}`;
  const when = (n, rules) => `@container style(${flag(n)}: 1) {\n${rules}\n}`;
  // `parent`: the selector of the rule around, null if that is a list
  const walk = (text, parent) => {
    let out = '';
    for (let at = 0; at < text.length;) {
      const open = find(text, at, '{};');
      if (text[open] !== '{') { out += text.slice(at, open + 1); at = open + 1; continue; }
      const close = find(text, open + 1, '}');
      const [space] = text.slice(at, open).match(/^(?:\s|\/\*[\s\S]*?\*\/)*/);
      const head = text.slice(at + space.length, open);
      const own = head.startsWith('@');
      const selectors = own ? [] : split(head.replace(/\/\*[\s\S]*?\*\//g, ''), ',').map(s => s.replace(/\s+/g, ' '));
      const body = `{${walk(text.slice(open + 1, close), own ? parent : selectors.length > 1 || parent === null ? null : inside(selectors[0], parent))}}`;
      at = close + 1;
      if (own) { out += space + head + body; continue; }
      const stay = [], moved = new Map();
      for (const s of selectors.flatMap(unfold)) {
        const r = parent === null ? null : apart(s, known, parent);
        if (!r) stay.push(late(s));
        else moved.set(r.n, [...(moved.get(r.n) || []), late(r.selector)]);
      }
      if (stay.join() === selectors.join()) out += space + head + body;
      else out += space + (stay.length ? stay.join(',\n') + ' ' + body : '');
      for (const [n, list] of moved) out += (out.trimEnd().endsWith('}') ? '\n' : '') + when(n, list.join(',\n') + ' ' + body);
    }
    return out;
  };
  let out = walk(css, '');
  // (one of these can have a ":has()" further in front, which makes another one)
  for (const { n, upTo, child, plain } of known.values()) {
    const r = apart(upTo, known), set = `{ ${flag(n)}: 1 }`;
    if (child) out += `\n${plain} { ${flag(n)}: 0 }`;
    out += '\n' + (r ? when(r.n, `${late(r.selector)} ${set}`) : `${late(upTo)} ${set}`);
  }
  return out;
}
