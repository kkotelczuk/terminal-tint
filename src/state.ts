import { ACCENTS, Intensity, Kind, tintBackground } from './palette';

export type StateKind = Kind | 'off';

/**
 * Content of the state file read by the shell snippet on every prompt.
 * One `key=value` per line: `kind`, then one hex background per accent,
 * already resolved for the current theme background, kind and intensity.
 * `kind=off` (extension disabled, high-contrast theme) makes the snippet reset
 * the terminal to the theme background.
 */
export function stateFileContent(kind: StateKind, intensity: Intensity, background: string): string {
  const lines = [`kind=${kind}`];
  if (kind !== 'off') {
    for (const accent of ACCENTS) {
      lines.push(`${accent.name}=${tintBackground(accent, kind, intensity, background)}`);
    }
  }
  return lines.join('\n') + '\n';
}
