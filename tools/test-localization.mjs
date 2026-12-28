import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const LOCALES = { english: 'en-US', german: 'de-DE', spanish: 'es-ES', french: 'fr-FR', russian: 'ru-RU' };
const catalogs = Object.fromEntries(Object.keys(LOCALES).map(l => [l, JSON.parse(read(`src/locales/${l}.json`))]));

const context = vm.createContext({});
vm.runInContext(read('src/scripts/locale.js'), context);
const [translate, countText] = ['translate', 'countText'].map(name => vm.runInContext(name, context));

test('missing strings retain the original text and nested entries', () => {
  const original = { title: 'Original', nested: { one: 'One', two: 'Two' }, array: ['First', 'Second'] };
  const result = translate(original, { title: null, nested: { one: 'Uno' }, array: ['Primero'] });
  assert.equal(result.title, 'Original');
  assert.equal(result.nested.one, 'Uno');
  assert.equal(result.nested.two, 'Two');
  assert.equal(result.array[1], 'Second');
  assert.equal(original.nested.one, 'One');
  assert.equal(translate('Original', ''), '');
});

test('counts use the plural form of the language', () => {
  const games = (l, n) => countText(catalogs[l].library.games, n, LOCALES[l]);
  assert.equal(games('english', 1), '1 game');
  assert.equal(games('english', 1234), '1,234 games');
  assert.equal(games('german', 2), '2 Spiele');
  // French counts 0 as singular; Russian: 1 / 21, 2 - 4, 5 - 20
  assert.notEqual(games('french', 0).replace('0', ''), games('french', 2).replace('2', ''));
  const form = n => games('russian', n).replace(/[\d\s]/g, '');
  assert.equal(form(21), form(1));
  assert.equal(form(3), form(2));
  assert.equal(form(11), form(5));
  assert.equal(new Set([1, 2, 5].map(form)).size, 3);
  assert.equal(countText('{count} online', 3, 'en-US'), '3 online');
});

// "a.b" -> text, list or plural forms ({ one, other ... })
const isPlural = v => typeof v === 'object' && !Array.isArray(v) && 'other' in v;
const flat = (o, path = '') => Object.entries(o).flatMap(([k, v]) =>
  (typeof v === 'object' && !Array.isArray(v) && !isPlural(v) ? flat(v, path + k + '.') : [[path + k, v]]));
const holes = s => (s.match(/\{\w+\}/g) || []).sort().join();

test('every language has every text, with the same placeholders', () => {
  const english = new Map(flat(catalogs.english));
  assert.deepEqual(fs.readdirSync(new URL('../src/locales', import.meta.url)).sort(), Object.keys(LOCALES).map(l => l + '.json').sort());
  for (const [language, catalog] of Object.entries(catalogs)) {
    const own = new Map(flat(catalog));
    assert.deepEqual([...own.keys()], [...english.keys()], language + ': keys');
    for (const [key, text] of own) {
      const reference = english.get(key);
      if (Array.isArray(reference)) { assert.deepEqual(Array.isArray(text) && text.map(s => !!s.trim()), reference.map(s => !!s.trim()), `${language}: ${key}`); continue; }
      if (isPlural(text)) for (const n of [0, 1, 2, 5, 21, 1.5]) assert.ok(new Intl.PluralRules(LOCALES[language]).select(n) in text, `${language}: ${key} has no form for ${n}`);
      for (const s of isPlural(text) ? Object.values(text) : [text]) {
        assert.ok(s.trim(), `${language}: ${key} is empty`);
        assert.equal(holes(s), holes(isPlural(reference) ? reference.other : reference), `${language}: ${key}`);
      }
    }
  }
});

test('the choices on the Graphite page are the ones in skin.json', () => {
  const conditions = JSON.parse(read('skin.json')).Conditions;
  const choices = Object.values(conditions).flatMap(c => Object.keys(c.values)).filter(v => v !== 'yes' && v !== 'no');
  assert.deepEqual(Object.keys(catalogs.english.settings.values).sort(), [...new Set(choices)].sort());
});

test('shipped scripts follow Steam\'s language', () => {
  const code = read('build/scripts/theme-page.js');
  const start = code.indexOf('const translate =');
  const last = 'const language = clientLanguage(steamLang);';
  const end = code.indexOf(last, start) + last.length;
  assert.ok(start >= 0 && end > start);
  // languages without a file (and those Steam may add) are English
  for (const [steamLang, language] of [['english', 'english'], ['german', 'german'], ['spanish', 'spanish'], ['latam', 'spanish'], ['french', 'french'], ['russian', 'russian'], ['koreana', 'english']]) {
    // as it is after Big Picture: the address is one of its routes, and only the one Steam was
    // loaded with still says the language
    const W = {
      location: { href: 'https://steamloopback.host/routes/library', search: '' },
      performance: { getEntriesByType: () => [{ name: `https://steamloopback.host/index.html?LANGUAGE=${steamLang}&COUNTRY=DE` }] },
    };
    const ctx = vm.createContext({ W, URL });
    vm.runInContext(code.slice(start, end), ctx);
    assert.equal(vm.runInContext("texts(catalogs, language, 'settings').accent", ctx), catalogs[language].settings.accent, steamLang);
  }
});

test('store and community pages follow the page\'s language', () => {
  for (const [lang, language] of [['en', 'english'], ['de', 'german'], ['es-419', 'spanish'], ['fr', 'french'], ['ru', 'russian'], ['ja', 'english'], ['', 'english']]) {
    const ctx = vm.createContext({ document: { documentElement: { lang } } });
    vm.runInContext(read('src/scripts/locale.js'), ctx);
    assert.equal(vm.runInContext('pageLanguage()', ctx), language, lang);
  }
});

test('every text a script reads exists', () => {
  const src = f => read('src/scripts/' + f);
  const shell = src('shell.js');
  const nav = src('nav.js');
  const store = shell.indexOf('/* @locales store');
  const main = shell.indexOf('/* @locales navigation');
  assert.ok(store >= 0 && main > store);
  const parts = src('shell-home.js') + src('shell-libview.js') + src('add-game.js');
  const reads = {
    navigation: [/\bT\.(\w+)/g, shell.slice(main) + parts + nav],
    settings: [/\bG\.(\w+)/g, src('shell-theme.js')],
    home: [/\bHS\.(\w+)/g, parts],
    library: [/\bLS\.(\w+)/g, parts],
    store: [/\bT\.(\w+)/g, shell.slice(store, main)],
    points: [/\bT\.(\w+)/g, src('points.js')],
  };
  // the community navigation reads its labels by the link's key
  for (const [, key] of nav.matchAll(/^\t+\['(\w+)', `/gm)) assert.ok(key in catalogs.english.navigation, `navigation.${key}`);
  // read by name as well: the store's category chips and the library's filters
  for (const [, key] of shell.slice(store, main).matchAll(/\['(\w+)', '\/(?:category|genre|specials)/g)) assert.ok(key in catalogs.english.store, `store.${key}`);
  for (const key of ['installed', 'uncategorized', 'tools']) assert.ok(key in catalogs.english.library, `library.${key}`);
  for (const [section, [re, code]] of Object.entries(reads)) {
    const keys = new Set([...code.matchAll(re)].map(m => m[1]));
    assert.ok(keys.size > 3, section);
    for (const key of keys) assert.ok(key in catalogs.english[section], `${section}.${key} is read by a script but in no language file`);
  }
});

test('generated scripts parse and carry their texts in every language', () => {
  const sections = { 'shell.js': Object.keys(catalogs.english).filter(s => s !== 'points'), 'web-recolor.js': ['points'], 'clean.js': ['navigation', 'settings'], 'theme-page.js': ['settings'] };
  for (const [name, own] of Object.entries(sections)) {
    const code = read('build/scripts/' + name);
    new vm.Script(code, { filename: name });
    assert.ok(!code.includes('/* @locales '));
    for (const [language, catalog] of Object.entries(catalogs)) {
      for (const s of own) assert.ok(code.includes(`${JSON.stringify(s)}:${JSON.stringify(catalog[s])}`), `${name} lacks ${language}: ${s}`);
    }
  }
});
