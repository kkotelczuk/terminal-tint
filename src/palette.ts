// Pure color logic: no `vscode` import, so it can be unit-tested in plain Node.

export type Kind = 'dark' | 'light';
export type Intensity = 'subtle' | 'medium';

export interface Accent {
  /** Stable id, used in env vars, the state file and the contributed color id. */
  readonly name: string;
  readonly label: string;
  /** Accent on dark themes (Bluloco Dark terminal palette). */
  readonly dark: string;
  /** Accent on light themes (Bluloco Light terminal palette). */
  readonly light: string;
}

/**
 * Eight accents taken from the Bluloco Dark / Bluloco Light terminal palettes
 * (uloco/theme-bluloco-dark v3.10.1, uloco/theme-bluloco-light v3.10.0).
 * Order matters: consecutive terminals get consecutive entries, so neighbours
 * are far apart in hue (red/orange and blue/cyan are never next to each other).
 */
export const ACCENTS: readonly Accent[] = [
  { name: 'blue', label: 'Blue', dark: '#3375fe', light: '#275fe4' },
  { name: 'orange', label: 'Orange', dark: '#ff936a', light: '#df631c' },
  { name: 'green', label: 'Green', dark: '#3fc56b', light: '#23974a' },
  { name: 'pink', label: 'Pink', dark: '#ff78f8', light: '#ce33c0' },
  { name: 'cyan', label: 'Cyan', dark: '#5fb9bc', light: '#26608c' },
  { name: 'yellow', label: 'Yellow', dark: '#f9c859', light: '#c5a332' },
  { name: 'purple', label: 'Purple', dark: '#9f7efe', light: '#823ff1' },
  { name: 'red', label: 'Red', dark: '#ff6480', light: '#d52753' },
];

/** Bluloco `panel.background` — the effective terminal background (Bluloco sets no `terminal.background`). */
export const BASE_BACKGROUND: Record<Kind, string> = {
  dark: '#22252a',
  light: '#e8e8e8',
};

/** VS Code's default terminal foreground per theme kind (Bluloco does not override it). */
export const DEFAULT_FOREGROUND: Record<Kind, string> = {
  dark: '#cccccc',
  light: '#333333',
};

/**
 * A tint is the base background pulled toward the accent just far enough to sit
 * `distance` (RGB units) away from the base, at a fixed luminance relative to the
 * base. Every accent ends up equally visible, and because brightness barely moves,
 * text and ANSI colors keep almost exactly the contrast they have on the theme.
 */
export const TINT: Record<Kind, Record<Intensity, { distance: number; luminance: number }>> = {
  dark: { subtle: { distance: 12, luminance: 1.08 }, medium: { distance: 18, luminance: 1.15 } },
  light: { subtle: { distance: 12, luminance: 0.97 }, medium: { distance: 18, luminance: 0.94 } },
};

export function colorId(accent: Accent): string {
  return `terminalTint.${accent.name}`;
}

export function tintBackground(accent: Accent, kind: Kind, intensity: Intensity): string {
  const base = BASE_BACKGROUND[kind];
  const { distance: target, luminance: factor } = TINT[kind][intensity];
  const targetLuminance = luminance(base) * factor;
  const at = (amount: number) => withLuminance(mix(base, accent[kind], amount), targetLuminance);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (distance(at(mid), base) < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return at(hi);
}

// ---------------------------------------------------------------------------
// Color math

type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

export function toHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
}

/** Linear blend in sRGB space. */
export function mix(base: string, accent: string, amount: number): string {
  const a = parseHex(base);
  const b = parseHex(accent);
  return toHex([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as Rgb);
}

/** WCAG 2.x relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Darken (toward black) or lighten (toward white) `hex` until its luminance is `target`. */
export function withLuminance(hex: string, target: number): string {
  const start = luminance(hex);
  const darken = start > target;
  const toward = darken ? '#000000' : '#ffffff';
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const l = luminance(mix(hex, toward, mid));
    if (darken ? l > target : l < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return mix(hex, toward, lo);
}

/** Euclidean distance in sRGB, 0..441. */
export function distance(a: string, b: string): number {
  const x = parseHex(a);
  const y = parseHex(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
