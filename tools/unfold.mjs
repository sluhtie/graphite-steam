/*
 * Writes ".x :is(.a, .b)" out as ".x .a, .x .b".
 *
 * Chromium files every rule under an id, a class, an attribute or a tag of the
 * last part of its selector, and tries on an element only the rules filed under
 * something it has. ":is(.a, .b)" at the end can't be filed: such a rule is tried
 * on every element of the page. There were about 240 of them in the web CSS.
 * Without them the store and the community need a fifth to two fifths less time
 * for their styles while a page loads (news hub 440 -> 282 ms, start page
 * 446 -> 268 ms, December 2026).
 *
 * Nothing else changes. In ":is(#a, .b)" every entry weighs as much as the
 * heaviest one, so a lighter entry gets a ":not()" that is always true.
 */
const NAME = '(?:[\\w-]|\\\\.|[^\\0-\\x7f])+';
const PIECE = new RegExp(`(?<id>#${NAME})|(?<cls>\\.${NAME})|(?<attr>\\[)|::(?<element>${NAME})|:(?<pseudo>${NAME})(?<args>\\()?|(?<tag>${NAME})|(?<parent>&)|[\\s\\S]`, 'y');
const heavier = (a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2];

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

/** The selectors that one selector becomes. */
export function unfold(selector) {
  let last = 0;
  for (let at = find(selector, 0, ' >+~'); at < selector.length; at = find(selector, last, ' >+~')) last = at + 1;
  if (!selector.startsWith(':is(', last)) return [selector];
  const end = find(selector, last + 4, ')');
  const entries = split(selector.slice(last + 4, end), ',');
  const weights = entries.map(weight);
  if (entries.length < 2 || weights.includes(null)) return [selector];
  const before = selector.slice(0, last), after = selector.slice(end + 1);
  const most = [...weights].sort(heavier)[0];
  const pad = by => ':not(#gr-0)'.repeat(by[0]) + ':not(.gr-0)'.repeat(by[1]) + ':not(gr-0)'.repeat(by[2]);
  return entries.map((entry, i) => {
    const missing = most.map((n, k) => n - weights[i][k]);
    // "p" next to ".a": a tag can't be taken away again, so it counts nothing at first
    if (missing.some(n => n < 0)) return `${before}:where(${entry})${pad(most)}${after}`;
    // ".x :is(.a .b)": the .a may be outside of the .x
    const whole = before && find(entry, 0, ' >+~') < entry.length ? `:is(${entry})` : entry;
    return before + whole + pad(missing) + after;
  });
}

/** A whole stylesheet, with the rules nested in rules. */
export function unfoldSheet(css) {
  let out = '';
  for (let at = 0; at < css.length;) {
    const open = find(css, at, '{};');
    if (css[open] !== '{') { out += css.slice(at, open + 1); at = open + 1; continue; }
    const close = find(css, open + 1, '}');
    const [space] = css.slice(at, open).match(/^(?:\s|\/\*[\s\S]*?\*\/)*/);
    let head = css.slice(at + space.length, open);
    if (!head.startsWith('@')) {
      const selectors = split(head.replace(/\/\*[\s\S]*?\*\//g, ''), ',').map(s => s.replace(/\s+/g, ' '));
      const all = selectors.flatMap(unfold);
      if (all.length > selectors.length) head = all.join(',\n') + ' ';
    }
    out += space + head + '{' + unfoldSheet(css.slice(open + 1, close)) + '}';
    at = close + 1;
  }
  return out;
}
