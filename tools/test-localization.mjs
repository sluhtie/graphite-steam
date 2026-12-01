import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const context = vm.createContext({});
vm.runInContext(read('src/scripts/locale.js'), context);
const translate = vm.runInContext('translate', context);
const spanish = JSON.parse(read('src/locales/spanish.json'));

test('missing strings retain original text, nested entries and functions', () => {
  const original = { title: 'Original', nested: { one: 'One', two: 'Two' }, array: ['First', 'Second'], count: n => n + ' games' };
  const result = translate(original, { title: null, nested: { one: 'Uno' }, array: ['Primero'] });
  assert.equal(result.title, 'Original');
  assert.equal(result.nested.one, 'Uno');
  assert.equal(result.nested.two, 'Two');
  assert.equal(result.array[1], 'Second');
  assert.equal(result.count(2), '2 games');
  assert.equal(original.nested.one, 'One');
  assert.equal(translate('Original', ''), '');
});

test('shipped settings dictionaries follow Steam language automatically', () => {
  const code = read('build/scripts/theme-page.js');
  const start = code.indexOf('const de = steamLang ===');
  const end = code.indexOf('// condition ->', start);
  assert.ok(start >= 0 && end > start);
  for (const [steamLang, expected] of [
    ['spanish', 'Color de acento'], ['latam', 'Color de acento'],
    ['german', 'Akzentfarbe'], ['english', 'Accent color'], ['french', 'Accent color'],
  ]) {
    const language = steamLang === 'latam' ? 'spanish' : steamLang;
    const ctx = vm.createContext({ steamLang, language, translate, translations: { spanish } });
    vm.runInContext(code.slice(start, end), ctx);
    assert.equal(vm.runInContext('G.accent', ctx), expected);
  }
});

test('generated scripts parse and include the local catalog without a selector', () => {
  for (const name of ['shell.js', 'clean.js', 'theme-page.js']) {
    const code = read('build/scripts/' + name);
    new vm.Script(code, { filename: name });
    assert.ok(code.includes(spanish.settings.accent));
    assert.ok(!code.includes('/* @locales '));
    assert.ok(!code.includes("const de = steamLang !== 'english'"));
    assert.ok(!code.includes('await getLanguage'));
  }
  const skin = JSON.parse(read('skin.json'));
  assert.ok(!Object.hasOwn(skin.Conditions, 'Language'));
});
