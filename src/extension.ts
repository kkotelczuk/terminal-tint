import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { isPlainDefaultShellOptions, pickNext } from './assign';
import { ACCENTS, Intensity, Kind, colorId } from './palette';
import * as rc from './rc';
import { StateKind, stateFileContent } from './state';
import { Colors, activeThemeName, applyCustomizations, loadThemeColors, terminalBackground } from './theme';

const PROFILE_ID = 'terminalTint.profile';
const PROFILE_TITLE = 'Terminal Tint';
const LAST_INDEX_KEY = 'lastColorIndex';
const SETUP_DISMISSED_KEY = 'setupDismissed';
const PREVIOUS_DEFAULT_KEY = 'previousDefaultProfile';
const STARTUP_GRACE_MS = 10_000;

const isWindows = process.platform === 'win32';
const osKey = process.platform === 'darwin' ? 'osx' : isWindows ? 'windows' : 'linux';
const defaultProfileSetting = `defaultProfile.${osKey}`;

export function activate(context: vscode.ExtensionContext): void {
  const storageDir = context.globalStorageUri.fsPath;
  const statePath = path.join(storageDir, 'state');
  fs.mkdirSync(storageDir, { recursive: true });

  // Copy the shell snippets to a path that does not change between extension versions,
  // so terminals restored after an update still find them.
  for (const shell of ['zsh', 'bash'] as const) {
    fs.copyFileSync(context.asAbsolutePath(`shell/tint.${shell}`), scriptPath(storageDir, shell));
  }

  const writeState = () => {
    const kind = currentStateKind();
    const background = kind === 'off' ? '' : themeBackground(kind);
    writeAtomic(statePath, stateFileContent(kind, intensity(), background));
  };
  writeState();

  const relevantSettings = [
    'terminalTint',
    'workbench.colorTheme',
    'workbench.preferredDarkColorTheme',
    'workbench.preferredLightColorTheme',
    'workbench.colorCustomizations',
    'window.autoDetectColorScheme',
  ];
  context.subscriptions.push(
    vscode.window.onDidChangeActiveColorTheme(writeState),
    vscode.extensions.onDidChange(writeState),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (relevantSettings.some((s) => e.affectsConfiguration(s))) {
        writeState();
      }
    }),
    vscode.window.registerTerminalProfileProvider(PROFILE_ID, {
      provideTerminalProfile: () => new vscode.TerminalProfile(profileOptions(context, storageDir, statePath)),
    }),
    vscode.commands.registerCommand('terminalTint.setUp', () => setUp(context, true)),
    vscode.commands.registerCommand('terminalTint.undoSetUp', () => undoSetUp(context))
  );

  replaceUntouchedStartupTerminals(context, storageDir, statePath);
  void offerSetUp(context);
}

export function deactivate(): void {}

// ---------------------------------------------------------------------------
// Terminal profile

function profileOptions(
  context: vscode.ExtensionContext,
  storageDir: string,
  statePath: string
): vscode.TerminalOptions {
  const shellPath = userShell();
  const options: vscode.TerminalOptions = {
    // No `name`: a name set by an extension pins the tab title, so titles set by
    // programs (e.g. Claude Code's status via OSC 0) would no longer show.
    shellPath,
    // Same as VS Code's built-in macOS profiles: terminals start login shells.
    shellArgs: process.platform === 'darwin' ? ['-l'] : undefined,
  };
  if (!enabled()) {
    return options;
  }

  const last = context.workspaceState.get<number>(LAST_INDEX_KEY, -1);
  const index = pickNext(last, colorsInUse(), ACCENTS.length);
  void context.workspaceState.update(LAST_INDEX_KEY, index);
  const accent = ACCENTS[index];

  options.color = new vscode.ThemeColor(colorId(accent));
  const shell = rc.detectShell(shellPath);
  if (shell) {
    options.env = {
      TERMINAL_TINT: accent.name,
      TERMINAL_TINT_STATE: statePath,
      TERMINAL_TINT_SCRIPT: scriptPath(storageDir, shell),
    };
  }
  return options;
}

/**
 * When a window opens with the terminal panel visible, VS Code creates a terminal
 * before any extension has started, so it cannot go through the profile. If nobody
 * has typed in it yet, swap it for a tinted one. Only plain default-shell terminals
 * qualify: tasks and other extensions' terminals carry a name, cwd, env or `-c`.
 */
function replaceUntouchedStartupTerminals(
  context: vscode.ExtensionContext,
  storageDir: string,
  statePath: string
): void {
  const replace = (terminal: vscode.Terminal) => {
    if (
      !enabled() ||
      terminalConfig().get<string>(defaultProfileSetting) !== PROFILE_TITLE ||
      terminal.exitStatus ||
      terminal.state.isInteractedWith ||
      !isPlainDefaultShell(terminal)
    ) {
      return;
    }
    const wasActive = vscode.window.activeTerminal === terminal;
    const replacement = vscode.window.createTerminal(profileOptions(context, storageDir, statePath));
    if (wasActive) {
      replacement.show(true);
    }
    terminal.dispose();
  };

  vscode.window.terminals.forEach(replace);
  // The startup terminal can also appear just after activation.
  const listener = vscode.window.onDidOpenTerminal(replace);
  const timer = setTimeout(() => listener.dispose(), STARTUP_GRACE_MS);
  context.subscriptions.push(listener, { dispose: () => clearTimeout(timer) });
}

function isPlainDefaultShell(terminal: vscode.Terminal): boolean {
  return isPlainDefaultShellOptions(terminal.creationOptions as unknown as Record<string, unknown>);
}

function colorsInUse(): Set<number> {
  const used = new Set<number>();
  for (const terminal of vscode.window.terminals) {
    if (terminal.exitStatus) {
      continue;
    }
    // ThemeColor.id exists at runtime; it is only missing from older @types/vscode.
    const color = (terminal.creationOptions as vscode.TerminalOptions).color as { id?: string } | undefined;
    const index = ACCENTS.findIndex((a) => colorId(a) === color?.id);
    if (index >= 0) {
      used.add(index);
    }
  }
  return used;
}

function userShell(): string {
  if (!isWindows && process.env.SHELL) {
    return process.env.SHELL;
  }
  if (vscode.env.shell) {
    return vscode.env.shell;
  }
  return isWindows ? 'powershell.exe' : process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash';
}

// ---------------------------------------------------------------------------
// Set up / undo

async function offerSetUp(context: vscode.ExtensionContext): Promise<void> {
  if (context.globalState.get<boolean>(SETUP_DISMISSED_KEY) || isSetUp()) {
    return;
  }
  const choice = await vscode.window.showInformationMessage(
    'Terminal Tint: give every new terminal its own subtle background tint?',
    'Set up',
    'Not now',
    "Don't ask again"
  );
  if (choice === 'Set up') {
    await setUp(context, true);
  } else if (choice === "Don't ask again") {
    await context.globalState.update(SETUP_DISMISSED_KEY, true);
  }
}

function isSetUp(): boolean {
  if (terminalConfig().get<string>(defaultProfileSetting) !== PROFILE_TITLE) {
    return false;
  }
  const shell = rc.detectShell(userShell());
  return !shell || shellFiles(shell).every(rc.isInstalled);
}

async function setUp(context: vscode.ExtensionContext, confirm: boolean): Promise<void> {
  const shell = rc.detectShell(userShell());
  const files = shell ? shellFiles(shell) : [];

  if (confirm) {
    const detail = [
      `• Makes "${PROFILE_TITLE}" your default terminal profile (it starts your usual shell).`,
      files.length
        ? `• Adds this line to ${files.map(tildify).join(' and ')}:\n\n${rc.RC_LINE}\n\nIt does nothing outside Terminal Tint terminals. "Terminal Tint: Undo Set Up" removes it.`
        : '• Your shell is not zsh or bash, so only the tab icon gets a color.',
    ].join('\n');
    const ok = await vscode.window.showInformationMessage('Set up Terminal Tint?', { modal: true, detail }, 'Set up');
    if (ok !== 'Set up') {
      return;
    }
  }

  const config = terminalConfig();
  const current = config.get<string>(defaultProfileSetting);
  if (current !== PROFILE_TITLE) {
    await context.globalState.update(PREVIOUS_DEFAULT_KEY, current ?? null);
    await config.update(defaultProfileSetting, PROFILE_TITLE, vscode.ConfigurationTarget.Global);
  }
  for (const file of files) {
    rc.install(file);
  }
  void vscode.window.showInformationMessage('Terminal Tint is set up. New terminals will get their own tint.');
}

async function undoSetUp(context: vscode.ExtensionContext): Promise<void> {
  const changed: string[] = [];
  for (const shell of ['zsh', 'bash'] as const) {
    for (const file of shellFiles(shell)) {
      if (rc.uninstall(file)) {
        changed.push(tildify(file));
      }
    }
  }

  const config = terminalConfig();
  if (config.get<string>(defaultProfileSetting) === PROFILE_TITLE) {
    const previous = context.globalState.get<string | null>(PREVIOUS_DEFAULT_KEY) ?? undefined;
    await config.update(defaultProfileSetting, previous, vscode.ConfigurationTarget.Global);
    changed.push('default terminal profile');
  }
  await context.globalState.update(SETUP_DISMISSED_KEY, true);

  void vscode.window.showInformationMessage(
    changed.length ? `Terminal Tint removed from: ${changed.join(', ')}.` : 'Terminal Tint was not set up.'
  );
}

function shellFiles(shell: rc.SupportedShell): string[] {
  return rc.rcFiles(shell, os.homedir(), process.platform, process.env.ZDOTDIR);
}

// ---------------------------------------------------------------------------
// Settings & helpers

function terminalConfig() {
  return vscode.workspace.getConfiguration('terminal.integrated');
}

function enabled(): boolean {
  return vscode.workspace.getConfiguration('terminalTint').get<boolean>('enabled', true);
}

function intensity(): Intensity {
  return vscode.workspace.getConfiguration('terminalTint').get<Intensity>('intensity', 'medium');
}

function currentStateKind(): StateKind {
  if (!enabled()) {
    return 'off';
  }
  switch (vscode.window.activeColorTheme.kind) {
    case vscode.ColorThemeKind.Dark:
      return 'dark';
    case vscode.ColorThemeKind.Light:
      return 'light';
    default:
      return 'off'; // High-contrast themes are left untouched.
  }
}

/** The terminal background of the theme VS Code is showing; VS Code defaults if unknown. */
function themeBackground(kind: Kind): string {
  const workbench = vscode.workspace.getConfiguration('workbench');
  const name = activeThemeName(
    {
      colorTheme: workbench.get<string>('colorTheme'),
      autoDetectColorScheme: vscode.workspace.getConfiguration('window').get<boolean>('autoDetectColorScheme'),
      preferredDarkColorTheme: workbench.get<string>('preferredDarkColorTheme'),
      preferredLightColorTheme: workbench.get<string>('preferredLightColorTheme'),
    },
    kind
  );
  let colors: Colors = {};
  const file = name ? findThemeFile(name) : undefined;
  if (file) {
    try {
      colors = loadThemeColors(file, (f) => fs.readFileSync(f, 'utf8'));
    } catch {
      // Unreadable theme file: fall back to VS Code's defaults.
    }
  }
  return terminalBackground(applyCustomizations(colors, workbench.get('colorCustomizations'), name), kind);
}

function findThemeFile(name: string): string | undefined {
  for (const extension of vscode.extensions.all) {
    const themes: unknown = extension.packageJSON?.contributes?.themes;
    if (!Array.isArray(themes)) {
      continue;
    }
    for (const theme of themes) {
      if ((theme?.id === name || theme?.label === name) && typeof theme.path === 'string') {
        return path.join(extension.extensionPath, theme.path);
      }
    }
  }
  return undefined;
}

function scriptPath(storageDir: string, shell: rc.SupportedShell): string {
  return path.join(storageDir, `tint.${shell}`);
}

/** Write via rename so a shell reading the file at a prompt never sees half of it. */
function writeAtomic(file: string, content: string): void {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

function tildify(file: string): string {
  const home = os.homedir();
  return file.startsWith(home + path.sep) ? '~' + file.slice(home.length) : file;
}
