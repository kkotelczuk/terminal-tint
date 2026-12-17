/**
 * Round-robin color assignment: start after the last color handed out and
 * take the first one no open tinted terminal is using. When every color is in
 * use, just continue the cycle.
 */
export function pickNext(lastIndex: number, inUse: ReadonlySet<number>, count: number): number {
  for (let step = 1; step <= count; step++) {
    const candidate = (lastIndex + step) % count;
    if (!inUse.has(candidate)) {
      return candidate;
    }
  }
  return (lastIndex + 1) % count;
}

/**
 * True for the options VS Code uses for the terminal it creates itself while
 * restoring a window: only the default shell path, optionally with a login flag.
 * Tasks and other extensions' terminals always carry more (name, cwd, env, `-c`),
 * and `createTerminal()` with no options at all has no shellPath.
 */
export function isPlainDefaultShellOptions(options: Readonly<Record<string, unknown>>): boolean {
  const allowed = new Set(['shellPath', 'shellArgs']);
  const extraKeys = Object.entries(options).some(([key, value]) => value !== undefined && !allowed.has(key));
  if (typeof options.shellPath !== 'string' || extraKeys) {
    return false;
  }
  const args = options.shellArgs;
  return args === undefined || (Array.isArray(args) && args.every((a) => a === '-l' || a === '--login'));
}
