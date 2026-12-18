const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../out/palette');
const pkg = require('../package.json');

// Terminal backgrounds of real themes (and the extremes).
const BACKGROUNDS = {
  dark: { 'Bluloco Dark': '#22252a', Nord: '#2e3440', 'Dark Modern': '#181818', 'One Dark': '#282c34', 'Dracula': '#282a36', black: '#000000' },
  light: { 'Bluloco Light': '#e8e8e8', 'Brackets Light Pro': '#f8f8f8', 'Solarized Light': '#fdf6e3', white: '#ffffff' },
};
const FOREGROUNDS = {
  dark: ['#cccccc', '#d8dee9', '#abb2bf', '#f8f8f2'],
  light: ['#333333', '#383a42', '#657b83', '#000000'],
};
// Bluloco ANSI colors that carry meaning (errors, diffs, prompts).
const ANSI = {
  dark: ['#fc2f52', '#25a45c', '#ff936a', '#3375fe', '#9f7efe', '#4483aa', '#ff6480', '#3fc56b', '#f9c859', '#10b1fe', '#ff78f8', '#5fb9bc'],
  light: ['#d52753', '#23974a', '#df631c', '#275fe4', '#823ff1', '#26608c', '#ff637f', '#3cbc66', '#c5a332', '#0099e1', '#ce33c0', '#6d92ba'],
};

for (const kind of ['dark', 'light']) {
  for (const [theme, bg] of Object.entries(BACKGROUNDS[kind])) {
    for (const intensity of ['subtle', 'medium']) {
      const tints = p.ACCENTS.map((a) => p.tintBackground(a, kind, intensity, bg));
      const label = `${theme}/${intensity}`;

      test(`${label}: text and ANSI colors keep >= 90% of their contrast`, () => {
        for (const [i, tint] of tints.entries()) {
          for (const fg of [...FOREGROUNDS[kind], ...ANSI[kind]]) {
            const kept = p.contrast(tint, fg) / p.contrast(bg, fg);
            assert.ok(kept >= 0.9, `${p.ACCENTS[i].name} ${tint} with ${fg}: ${kept.toFixed(3)}`);
          }
        }
      });

      test(`${label}: a gentle layer — visible but close to the theme background`, () => {
        for (const [i, tint] of tints.entries()) {
          const d = p.distance(tint, bg);
          if (theme !== 'black') assert.ok(d >= (intensity === 'subtle' ? 1.5 : 2), `${p.ACCENTS[i].name} invisible: ${d.toFixed(1)}`);
          assert.ok(d <= 12, `${p.ACCENTS[i].name} too strong: ${d.toFixed(1)}`);
        }
      });
    }

    test(`${theme}: medium is stronger than subtle`, () => {
      for (const a of p.ACCENTS) {
        const medium = p.distance(p.tintBackground(a, kind, 'medium', bg), bg);
        const subtle = p.distance(p.tintBackground(a, kind, 'subtle', bg), bg);
        // On pure black the 8-bit rounding can make both layers land on the same color.
        assert.ok(theme === 'black' ? medium >= subtle : medium > subtle, a.name);
      }
    });
  }
}

test('neighbouring colors (assigned one after another) differ', () => {
  for (const kind of ['dark', 'light']) {
    for (const [theme, bg] of Object.entries(BACKGROUNDS[kind])) {
      if (theme === 'black' || theme === 'white') continue;
      const tints = p.ACCENTS.map((a) => p.tintBackground(a, kind, 'medium', bg));
      for (let i = 0; i < tints.length; i++) {
        const next = (i + 1) % tints.length;
        assert.ok(p.distance(tints[i], tints[next]) >= 5, `${theme}: ${p.ACCENTS[i].name} -> ${p.ACCENTS[next].name}`);
      }
    }
  }
});

test('package.json contributes exactly one color per accent, with matching defaults', () => {
  const colors = pkg.contributes.colors;
  assert.equal(colors.length, p.ACCENTS.length);
  for (const a of p.ACCENTS) {
    const c = colors.find((x) => x.id === p.colorId(a));
    assert.ok(c, `missing ${p.colorId(a)}`);
    assert.equal(c.defaults.dark, a.dark);
    assert.equal(c.defaults.light, a.light);
  }
});

test('color math', () => {
  assert.equal(p.mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(p.contrast('#000000', '#ffffff').toFixed(1), '21.0');
  assert.throws(() => p.parseHex('#fff'));
});
