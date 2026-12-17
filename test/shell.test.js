// Runs the real shell snippets and checks the escape sequences they print.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { stateFileContent } = require('../out/state');
const { tintBackground, ACCENTS } = require('../out/palette');

const root = path.join(__dirname, '..');
const has = (bin) => { try { execFileSync('which', [bin]); return true; } catch { return false; } };

const SHELLS = {
  zsh: { script: 'shell/tint.zsh', run: 'source "$1"; _terminal_tint_emit' },
  bash: { script: 'shell/tint.bash', run: 'source "$1"; _terminal_tint_emit' },
};

function emit(shell, env, state) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-sh-'));
  const statePath = path.join(dir, 'state');
  if (state !== undefined) fs.writeFileSync(statePath, state);
  const { script, run } = SHELLS[shell];
  return execFileSync(shell, ['-c', `${run} 2>/dev/null; true`, shell, path.join(root, script)], {
    env: { PATH: process.env.PATH, TERMINAL_TINT_STATE: statePath, ...env },
    encoding: 'utf8',
  });
}

for (const shell of Object.keys(SHELLS)) {
  test(`${shell}: emits OSC 11 with this terminal's tint`, { skip: !has(shell) }, () => {
    const green = ACCENTS.find((a) => a.name === 'green');
    const out = emit(shell, { TERMINAL_TINT: 'green' }, stateFileContent('light', 'subtle', '#f8f8f8'));
    assert.equal(out, `\x1b]11;${tintBackground(green, 'light', 'subtle', '#f8f8f8')}\x07`);
  });

  test(`${shell}: kind=off resets to the theme background`, { skip: !has(shell) }, () => {
    assert.equal(emit(shell, { TERMINAL_TINT: 'green' }, 'kind=off\n'), '\x1b]111\x07');
  });

  test(`${shell}: inert outside Terminal Tint terminals`, { skip: !has(shell) }, () => {
    assert.equal(emit(shell, {}, stateFileContent('dark', 'medium', '#2e3440')), '');
  });

  test(`${shell}: ignores malformed values`, { skip: !has(shell) }, () => {
    assert.equal(emit(shell, { TERMINAL_TINT: 'green' }, 'kind=dark\ngreen=$(touch /tmp/pwned)\n'), '');
    assert.equal(emit(shell, { TERMINAL_TINT: 'green' }, undefined), '');
  });
}
