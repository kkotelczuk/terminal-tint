# Terminal Tint — specification (v1)

Give every new VS Code terminal session its own subtle background tint, matched to the Bluloco palette, plus a tab-icon color that matches the tint. Text color is never changed.

## Scope

| In scope (v1) | Out of scope |
|---|---|
| New terminals opened with "+", keyboard shortcut, and splits | Task and debug terminals |
| `claude` (Claude Code CLI) run inside such a terminal | Terminals created by other extensions (incl. Claude Code's `useTerminal` mode and its webview panel) |
| Terminals in the panel (full support) | Terminals moved to the editor area (best effort, see Limitations) |
| zsh, bash | fish (later) |

## How it works

1. **Terminal profile.** The extension contributes a terminal profile "Terminal Tint" (`contributes.terminal.profiles` + `window.registerTerminalProfileProvider`). On first activation it offers **Set up** once (answer remembered), which makes it `terminal.integrated.defaultProfile.<os>` and installs the shell line. The profile launches the user's normal shell (`$SHELL`, login shell on macOS), so nothing changes except color.
   - VS Code creates a terminal while restoring a window, before extensions start, so it bypasses the profile. If such a terminal is a plain default shell (only `shellPath` / login flag in its creation options) and `isInteractedWith` is false, it is replaced by a tinted one. Tasks and other extensions' terminals never match.
2. **Color assignment.** Each launch of the profile gets the next color from the palette, round-robin, skipping colors already used by open tinted terminals while the palette is not exhausted.
3. **Icon color.** Set via `TerminalOptions.color` with a `ThemeColor` contributed by the extension (`contributes.colors`, one id per palette entry, with `dark` / `light` / `highContrast` defaults). VS Code switches the variant automatically when the theme kind changes. Persists across window reload (persistent terminal sessions).
4. **Background.** VS Code has no per-terminal background API (`terminal.background` is global). The shell sets its own background with the OSC 11 escape sequence (`ESC ] 11 ; #rrggbb BEL`), which xterm.js applies per terminal instance.
   - The profile passes the palette entry to the shell via env (e.g. `TERMINAL_TINT_COLOR=<id>`, plus resolved dark/light hex values).
   - The extension keeps a state file (`kind=dark|light|off` + one resolved hex per accent) in its global storage, rewritten on theme or setting changes. The profile passes its path, the accent name and the snippet path via env (`TERMINAL_TINT_STATE`, `TERMINAL_TINT`, `TERMINAL_TINT_SCRIPT`).
   - A shell snippet (copied to global storage so its path survives extension updates) emits OSC 11 on every prompt (zsh `precmd`, bash `PROMPT_COMMAND`), plus twice shortly after start, because a color sent before VS Code draws the terminal is lost. `kind=off` emits OSC 111 (reset). It is a no-op when `TERMINAL_TINT` is absent and ignores malformed values.
   - Re-emitting on every prompt makes the tint self-heal after VS Code resets terminal colors (theme change, reload).
5. **Shell integration install.** "Terminal Tint: Set Up" shows a modal with the exact line and files, then appends one guarded line to `~/.zshrc` (`$ZDOTDIR` respected) or `~/.bashrc` (+ `~/.bash_profile` on macOS). "Terminal Tint: Undo Set Up" removes exactly that line and restores the previous default profile.
6. **Theme switch.** Each terminal keeps its palette entry; both icon and background switch between dark and light variants (background on the next prompt).

## Palette

- 8 accents from Bluloco Dark / Bluloco Light: blue, orange, green, pink, cyan, yellow, purple, red (in assignment order; similar hues are never neighbours).
- **Base = the current theme's terminal background** (changed in 0.2.0 from a fixed Bluloco base, which clashed with other themes such as Nord). VS Code has no API for resolved theme colors, so the extension reads the active theme's JSON file (following `include`), applies `workbench.colorCustomizations` (global and `[Theme Name]`), and picks `terminal.background` → `panel.background` → `editor.background` → VS Code default. The active theme is `workbench.colorTheme`, or `preferredDark/LightColorTheme` when `window.autoDetectColorScheme` is on.
- Tint = accent over the base at `alpha` (subtle 3%, medium 5%, default medium; 0.2.0 used 6% / 10%), then 70% of the brightness change removed, so the hue shifts but brightness barely moves.
- Icon color = the accent itself.
- **Contrast requirement:** on ten reference backgrounds (Bluloco, Nord, Dark/Light Modern, One Dark, Dracula, Brackets Light Pro, Solarized Light, pure black/white), every tint keeps ≥ 90% of the contrast of typical foregrounds and all Bluloco ANSI colors; tints stay within a gentle distance of the base. Enforced by unit tests.
- Text color is untouched. `terminal.integrated.minimumContrastRatio` is left at its default.

## Settings (v1)

| Setting | Values | Default |
|---|---|---|
| `terminalTint.enabled` | boolean | `true` |
| `terminalTint.intensity` | `subtle` \| `medium` | `medium` |

## Commands (v1)

- Terminal Tint: Set Up
- Terminal Tint: Undo Set Up

Not in v1: "change color of this terminal". The icon color cannot be changed after creation, so the icon and background would drift apart. Revisit if VS Code adds an API.

## Limitations (documented in README)

- After a theme change, the background is restored at the next prompt; while a long-running program (e.g. `claude`) is in the foreground, it returns when that program exits. A fix depends on VS Code preserving OSC colors (microsoft/vscode#312815, PR #312856).
- Terminals in the editor area: the background resets on tab switch and the custom icon color may not apply.
- Terminals not launched through the profile are not tinted.

## Release

- 0.2.0: overlay tints on the current theme background; terminal titles set by programs show again (the profile must not set `name`, which pins the tab title).
- Name `terminal-tint`, display name "Terminal Tint", publisher `kkotelczuk` (extension id `kkotelczuk.terminal-tint`), MIT license, public repo.
- Published to the VS Code Marketplace and Open VSX.
- GitHub Actions publishes on a version tag.
  - VS Code Marketplace: Trusted Publishing (GitHub OIDC, `vsce publish --oidc`, `@vscode/vsce` ≥ 4.0, Node ≥ 22). No Azure DevOps PAT — global PATs are being retired.
  - Open VSX: access token stored as a repository secret.

## Spike results (VS Code 1.147.0, macOS, zsh)

Verified by querying each terminal's background with OSC 11 `?`:

- ✅ The contributed profile set as `defaultProfile.osx` handles `workbench.action.terminal.new` ("+"); its `env` reaches the shell and its `color` id is kept in `creationOptions`.
- ✅ OSC 11 changes only the emitting terminal's background (other terminals keep the theme background).
- ✅ A tint set while the terminal is visible survives tab switches, panel maximize/restore and panel close/reopen.
- ⚠️ A tint emitted while the terminal has never been shown is lost when it is first shown. Not an issue for user-opened terminals (shown on creation); `precmd` heals the rest.
- ⚠️ Theme change resets the tint; it comes back at the next prompt via `precmd` (verified).
- ⚠️ A terminal auto-created at window startup was not created through the profile (extension not activated yet, even with `*` activation), so it got no tint. Solved by replacing it while untouched (see "How it works" 1).
- ✅ Icon color from an extension-contributed color id shows in the tab list, both via `createTerminal({ color })` and via the profile (visually confirmed; microsoft/vscode#167643 does not reproduce).

Resolved: the shell learns the current theme kind and intensity from the state file (see "How it works" 4).

## End-to-end test (isolated VS Code 1.147, separate user data and `ZDOTDIR`)

Verified by OSC 11 queries: round-robin colors across `+` and split; correct dark tints; light tints after a theme switch and a new prompt; `subtle` after a setting change; reset to theme background when disabled; first terminal tinted even when the panel opens with it; startup terminal replaced, auto-run task terminal left running.
