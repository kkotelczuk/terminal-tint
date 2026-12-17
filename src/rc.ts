import * as fs from 'fs';
import * as path from 'path';

export const MARKER = '# terminal-tint';

/**
 * The one line added to the user's shell startup file. It does nothing unless
 * the terminal was launched by the Terminal Tint profile, which sets
 * TERMINAL_TINT_SCRIPT.
 */
export const RC_LINE = `[ -r "$TERMINAL_TINT_SCRIPT" ] && . "$TERMINAL_TINT_SCRIPT" ${MARKER}`;

export type SupportedShell = 'zsh' | 'bash';

export function detectShell(shellPath: string | undefined): SupportedShell | undefined {
  const base = path.basename(shellPath ?? '');
  return base === 'zsh' || base === 'bash' ? base : undefined;
}

/** Startup files that interactive terminals of this shell read. */
export function rcFiles(
  shell: SupportedShell,
  home: string,
  platform: NodeJS.Platform,
  zdotdir?: string
): string[] {
  if (shell === 'zsh') {
    return [path.join(zdotdir || home, '.zshrc')];
  }
  // macOS terminals start bash as a login shell, which reads ~/.bash_profile, not ~/.bashrc.
  return platform === 'darwin'
    ? [path.join(home, '.bashrc'), path.join(home, '.bash_profile')]
    : [path.join(home, '.bashrc')];
}

export function isInstalled(file: string): boolean {
  return readOrEmpty(file).split('\n').some((l) => l.includes(MARKER));
}

/** Appends RC_LINE unless already present. Returns true if the file changed. */
export function install(file: string): boolean {
  const current = readOrEmpty(file);
  if (current.split('\n').some((l) => l.includes(MARKER))) {
    return false;
  }
  const sep = current === '' || current.endsWith('\n') ? '' : '\n';
  fs.writeFileSync(file, `${current}${sep}${RC_LINE}\n`);
  return true;
}

/** Removes every line carrying the marker. Returns true if the file changed. */
export function uninstall(file: string): boolean {
  if (!fs.existsSync(file)) {
    return false;
  }
  const current = fs.readFileSync(file, 'utf8');
  const next = current
    .split('\n')
    .filter((l) => !l.includes(MARKER))
    .join('\n');
  if (next === current) {
    return false;
  }
  fs.writeFileSync(file, next);
  return true;
}

function readOrEmpty(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}
