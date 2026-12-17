const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const t = require('../out/theme');

test('terminal background follows VS Code fallbacks', () => {
  assert.equal(t.terminalBackground({ 'terminal.background': '#2e3440', 'panel.background': '#111111' }, 'dark'), '#2e3440');
  assert.equal(t.terminalBackground({ 'panel.background': '#22252a', 'editor.background': '#282c34' }, 'dark'), '#22252a');
  assert.equal(t.terminalBackground({ 'editor.background': '#f8f8f8' }, 'light'), '#f8f8f8'); // Brackets Light Pro
  assert.equal(t.terminalBackground({}, 'dark'), '#1e1e1e');
  assert.equal(t.terminalBackground({}, 'light'), '#ffffff');
  assert.equal(t.terminalBackground({ 'terminal.background': 'not a color', 'editor.background': '#123456' }, 'dark'), '#123456');
});

test('normalizes short and translucent colors', () => {
  assert.equal(t.normalize('#ABC', '#000000'), '#aabbcc');
  assert.equal(t.normalize('#ffffff80', '#000000'), '#808080');
  assert.equal(t.normalize('#fff0', '#123456'), '#123456');
  assert.equal(t.normalize('red', '#000000'), undefined);
});

test('loads JSONC themes and their includes', () => {
  const files = {
    '/t/base.json': '{ "colors": { "editor.background": "#111111", "panel.background": "#222222" } }',
    '/t/child.json': `{
      // comments and trailing commas are fine
      "include": "./base.json",
      "colors": { "panel.background": "#333333", },
    }`,
  };
  const read = (f) => { if (!(f in files)) throw new Error('missing ' + f); return files[path.normalize(f)]; };
  assert.deepEqual(t.loadThemeColors('/t/child.json', read), { 'editor.background': '#111111', 'panel.background': '#333333' });
});

test('applies global and theme-scoped color customizations', () => {
  const custom = { 'terminal.background': '#000001', '[Nord]': { 'terminal.background': '#000002' }, '[Other]': { 'terminal.background': '#000003' } };
  assert.equal(t.applyCustomizations({}, custom, 'Nord')['terminal.background'], '#000002');
  assert.equal(t.applyCustomizations({}, custom, 'Brackets Light Pro')['terminal.background'], '#000001');
  assert.deepEqual(t.applyCustomizations({ a: '#1' }, undefined, 'Nord'), { a: '#1' });
});

test('picks the theme VS Code is showing', () => {
  const s = { colorTheme: 'Brackets Light Pro', autoDetectColorScheme: true, preferredDarkColorTheme: 'Nord', preferredLightColorTheme: 'Brackets Light Pro' };
  assert.equal(t.activeThemeName(s, 'dark'), 'Nord');
  assert.equal(t.activeThemeName(s, 'light'), 'Brackets Light Pro');
  assert.equal(t.activeThemeName({ ...s, autoDetectColorScheme: false }, 'dark'), 'Brackets Light Pro');
});
