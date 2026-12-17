const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../out/palette');
const pkg = require('../package.json');

// Bluloco terminal ANSI colors that carry meaning (errors, diffs, prompts).
const ANSI = {
  dark: ['#fc2f52', '#25a45c', '#ff936a', '#3375fe', '#9f7efe', '#4483aa', '#ff6480', '#3fc56b', '#f9c859', '#10b1fe', '#ff78f8', '#5fb9bc'],
  light: ['#d52753', '#23974a', '#df631c', '#275fe4', '#823ff1', '#26608c', '#ff637f', '#3cbc66', '#c5a332', '#0099e1', '#ce33c0', '#6d92ba'],
};

for (const kind of ['dark', 'light']) {
  for (const intensity of ['subtle', 'medium']) {
    const tints = p.ACCENTS.map((a) => p.tintBackground(a, kind, intensity));

    test(`${kind}/${intensity}: text keeps >= 7:1 contrast`, () => {
      for (const [i, bg] of tints.entries()) {
        const ratio = p.contrast(bg, p.DEFAULT_FOREGROUND[kind]);
        assert.ok(ratio >= 7, `${p.ACCENTS[i].name} ${bg}: ${ratio.toFixed(2)}`);
      }
    });

    test(`${kind}/${intensity}: ANSI colors keep >= 90% of their contrast on the base`, () => {
      for (const [i, bg] of tints.entries()) {
        for (const fg of ANSI[kind]) {
          const onTint = p.contrast(bg, fg);
          const onBase = p.contrast(p.BASE_BACKGROUND[kind], fg);
          assert.ok(onTint >= onBase * 0.9, `${fg} on ${p.ACCENTS[i].name} ${bg}: ${onTint.toFixed(2)} vs ${onBase.toFixed(2)}`);
        }
      }
    });

    test(`${kind}/${intensity}: tints are distinct and differ from the base`, () => {
      const dist = (a, b) => {
        const x = p.parseHex(a), y = p.parseHex(b);
        return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
      };
      for (let i = 0; i < tints.length; i++) {
        assert.ok(dist(tints[i], p.BASE_BACKGROUND[kind]) >= 8, `${p.ACCENTS[i].name} too close to base`);
        for (let j = i + 1; j < tints.length; j++) {
          assert.ok(dist(tints[i], tints[j]) >= 4, `${p.ACCENTS[i].name} vs ${p.ACCENTS[j].name}`);
        }
      }
    });
  }
}

test('medium is further from the base than subtle', () => {
  const dist = (a, b) => {
    const x = p.parseHex(a), y = p.parseHex(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  };
  for (const kind of ['dark', 'light']) {
    for (const a of p.ACCENTS) {
      const base = p.BASE_BACKGROUND[kind];
      assert.ok(dist(p.tintBackground(a, kind, 'medium'), base) > dist(p.tintBackground(a, kind, 'subtle'), base), `${kind} ${a.name}`);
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

test('neighbouring colors (assigned one after another) are clearly different', () => {
  for (const kind of ['dark', 'light']) {
    const tints = p.ACCENTS.map((a) => p.tintBackground(a, kind, 'subtle'));
    for (let i = 0; i < tints.length; i++) {
      const next = (i + 1) % tints.length;
      assert.ok(p.distance(tints[i], tints[next]) >= 12, `${kind}: ${p.ACCENTS[i].name} -> ${p.ACCENTS[next].name}`);
    }
  }
});
