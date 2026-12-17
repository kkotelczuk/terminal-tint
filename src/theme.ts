// Working out the terminal background of the active color theme.
// VS Code has no API for resolved theme colors, so we read the theme file.
// Pure apart from the injected file reader, so it can be unit-tested.
import * as path from 'path';
import { parse } from 'jsonc-parser';
import { Kind, mix } from './palette';

export type Colors = Record<string, string>;

/** VS Code's `editor.background` defaults, used when a theme defines nothing. */
export const DEFAULT_BACKGROUND: Record<Kind, string> = { dark: '#1e1e1e', light: '#ffffff' };

export interface ThemeSettings {
  colorTheme?: string;
  autoDetectColorScheme?: boolean;
  preferredDarkColorTheme?: string;
  preferredLightColorTheme?: string;
}

/** Name of the theme VS Code is showing, given the settings and the active theme kind. */
export function activeThemeName(settings: ThemeSettings, kind: Kind): string | undefined {
  if (settings.autoDetectColorScheme) {
    const preferred = kind === 'dark' ? settings.preferredDarkColorTheme : settings.preferredLightColorTheme;
    if (preferred) {
      return preferred;
    }
  }
  return settings.colorTheme;
}

/** Reads a theme file and the files it `include`s; later files win. */
export function loadThemeColors(file: string, readFile: (file: string) => string, depth = 0): Colors {
  if (depth > 8) {
    return {};
  }
  const json = parse(readFile(file), [], { allowTrailingComma: true }) as
    | { include?: unknown; colors?: unknown }
    | undefined;
  if (!json || typeof json !== 'object') {
    return {};
  }
  const parent =
    typeof json.include === 'string' ? loadThemeColors(path.join(path.dirname(file), json.include), readFile, depth + 1) : {};
  return { ...parent, ...stringValues(json.colors) };
}

/** Applies `workbench.colorCustomizations`: global keys, then the `[Theme Name]` block. */
export function applyCustomizations(colors: Colors, customizations: unknown, themeName: string | undefined): Colors {
  if (!customizations || typeof customizations !== 'object') {
    return colors;
  }
  const all = customizations as Record<string, unknown>;
  const global = stringValues(Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith('['))));
  const scoped = themeName ? stringValues(all[`[${themeName}]`]) : {};
  return { ...colors, ...global, ...scoped };
}

/**
 * The background of a terminal in the panel, the way VS Code picks it:
 * `terminal.background`, else `panel.background`, else `editor.background`.
 */
export function terminalBackground(colors: Colors, kind: Kind): string {
  const editor = normalize(colors['editor.background'], DEFAULT_BACKGROUND[kind]) ?? DEFAULT_BACKGROUND[kind];
  for (const key of ['terminal.background', 'panel.background']) {
    const color = normalize(colors[key], editor);
    if (color) {
      return color;
    }
  }
  return editor;
}

/** `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` → `#rrggbb` (alpha composited over `under`). */
export function normalize(color: string | undefined, under: string): string | undefined {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color?.trim() ?? '');
  if (!m) {
    return undefined;
  }
  let hex = m[1].toLowerCase();
  if (hex.length <= 4) {
    hex = [...hex].map((c) => c + c).join('');
  }
  const rgb = '#' + hex.slice(0, 6);
  if (hex.length === 8) {
    return mix(under, rgb, parseInt(hex.slice(6), 16) / 255);
  }
  return rgb;
}

function stringValues(value: unknown): Colors {
  if (!value || typeof value !== 'object') {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'));
}
