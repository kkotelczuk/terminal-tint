const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pickNext } = require('../out/assign');
const { stateFileContent } = require('../out/state');
const rc = require('../out/rc');
const { ACCENTS } = require('../out/palette');

test('pickNext cycles and skips colors in use', () => {
  assert.equal(pickNext(-1, new Set(), 8), 0);
  assert.equal(pickNext(0, new Set(), 8), 1);
  assert.equal(pickNext(7, new Set(), 8), 0);
  assert.equal(pickNext(0, new Set([1, 2]), 8), 3);
  assert.equal(pickNext(6, new Set([7, 0]), 8), 1);
  assert.equal(pickNext(2, new Set([0, 1, 2, 3, 4, 5, 6, 7]), 8), 3);
});

test('state file lists kind and one hex per accent', () => {
  const lines = stateFileContent('dark', 'medium', '#2e3440').trim().split('\n');
  assert.equal(lines[0], 'kind=dark');
  assert.equal(lines.length, ACCENTS.length + 1);
  for (const line of lines.slice(1)) {
    assert.match(line, /^[a-z]+=#[0-9a-f]{6}$/);
  }
  assert.equal(stateFileContent('off', 'medium', ''), 'kind=off\n');
});

test('rc install is idempotent and uninstall restores the file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-rc-'));
  const file = path.join(dir, '.zshrc');
  const original = 'export FOO=1\nalias ll="ls -l"'; // no trailing newline on purpose
  fs.writeFileSync(file, original);

  assert.equal(rc.install(file), true);
  assert.equal(rc.install(file), false);
  const installed = fs.readFileSync(file, 'utf8');
  assert.equal(installed.split('\n').filter((l) => l.includes(rc.MARKER)).length, 1);
  assert.ok(installed.startsWith(original + '\n'));
  assert.ok(rc.isInstalled(file));

  assert.equal(rc.uninstall(file), true);
  assert.equal(fs.readFileSync(file, 'utf8'), original + '\n');
  assert.equal(rc.uninstall(file), false);
});

test('rc install creates a missing file', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tt-rc-')), '.bashrc');
  assert.equal(rc.install(file), true);
  assert.equal(fs.readFileSync(file, 'utf8'), rc.RC_LINE + '\n');
});

test('rcFiles picks the right startup files', () => {
  assert.deepEqual(rc.rcFiles('zsh', '/h', 'darwin'), ['/h/.zshrc']);
  assert.deepEqual(rc.rcFiles('zsh', '/h', 'darwin', '/z'), ['/z/.zshrc']);
  assert.deepEqual(rc.rcFiles('bash', '/h', 'linux'), ['/h/.bashrc']);
  assert.deepEqual(rc.rcFiles('bash', '/h', 'darwin'), ['/h/.bashrc', '/h/.bash_profile']);
  assert.equal(rc.detectShell('/bin/zsh'), 'zsh');
  assert.equal(rc.detectShell('/opt/homebrew/bin/bash'), 'bash');
  assert.equal(rc.detectShell('/usr/bin/fish'), undefined);
});

test('only VS Code\'s own startup terminal counts as a plain default shell', () => {
  const { isPlainDefaultShellOptions: plain } = require('../out/assign');
  assert.equal(plain({ shellPath: '/bin/zsh', shellArgs: ['-l'] }), true);
  assert.equal(plain({ shellPath: "/bin/bash" }), true);
  assert.equal(plain({ shellPath: "/bin/zsh", shellArgs: ["-l"], name: undefined, cwd: undefined }), true);
  assert.equal(plain({}), false); // createTerminal() from another extension
  assert.equal(plain({ name: 'auto-task', shellPath: '/bin/zsh', shellArgs: ['-l', '-c', 'npm run dev'], cwd: {}, env: {} }), false);
  assert.equal(plain({ shellPath: '/bin/zsh', shellArgs: ['-c', 'echo'] }), false);
  assert.equal(plain({ name: 'Claude Code', iconPath: {}, isTransient: true, env: {} }), false);
});
