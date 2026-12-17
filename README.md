# Terminal Tint

Every new VS Code terminal gets its own subtle background tint, and its tab icon gets the matching color. With several terminals open (a dev server, tests, Claude Code, a shell) you can tell them apart at a glance.

- **Calm, not loud.** The accent is laid over your theme's own terminal background like a semi-transparent layer, and the hue changes while the brightness barely does. The terminal blends with the rest of the window, and text and ANSI colors keep at least 90% of their contrast (checked by tests on ten themes).
- **Bluloco accents.** Eight accents taken from Bluloco Dark and Bluloco Light, over whatever theme you use.
- **Dark and light.** Every color has a dark and a light variant. Switch themes and open terminals follow.
- **Text untouched.** Only the background and the tab icon change. Titles set by programs (e.g. Claude Code's status) still show.
- **Different neighbours.** Colors go round-robin, skipping colors already used by open terminals.

## Getting started

1. Install the extension.
2. Click **Set up** in the prompt, or run **Terminal Tint: Set Up** from the Command Palette. This:
   - makes **Terminal Tint** your default terminal profile, so new terminals (`+`, splits, the keyboard shortcut) go through it. It starts your usual shell.
   - adds one line to `~/.zshrc` (zsh) or `~/.bashrc` / `~/.bash_profile` (bash):
     ```sh
     [ -r "$TERMINAL_TINT_SCRIPT" ] && . "$TERMINAL_TINT_SCRIPT" # terminal-tint
     ```
     It does nothing in terminals that Terminal Tint did not start.
3. Open a few terminals.

**Terminal Tint: Undo Set Up** removes the line and restores your previous default profile.

## Settings

| Setting | Default | |
|---|---|---|
| `terminalTint.enabled` | `true` | Tint new terminals. When off, tinted terminals return to the theme background at their next prompt. |
| `terminalTint.intensity` | `medium` | Strength of the accent layer: `subtle` (6%) or `medium` (10%). |

## How it works

VS Code has no API for the background of a single terminal; `terminal.background` applies to all of them. Terminal Tint uses the terminal itself instead:

- The tab icon color is set when the terminal is created (a theme color contributed by the extension).
- The background is set by the shell with the standard OSC 11 escape sequence, which VS Code's terminal applies to that terminal only. The snippet re-sends it at every prompt, reading the current color from a small file the extension keeps up to date.
- The extension works out your theme's terminal background by reading the active theme's file (VS Code has no API for theme colors), including `workbench.colorCustomizations` and automatic light/dark switching. If a theme can't be read, VS Code's default background is used.

## Limitations

- **Theme switch:** VS Code resets terminal colors when the theme changes. The tint comes back at the next prompt. If a long-running program is in the foreground (for example `claude`), that happens when it exits.
- **Only terminals started by the profile** are tinted. Task, debug and other extensions' terminals are left alone. To get a tinted Claude Code session, run `claude` in a normal terminal.
- **Terminals moved to the editor area** may lose the tint when switching tabs, and their icon may not be colored.
- **Shells:** zsh and bash. In other shells only the tab icon is colored.
- **High-contrast themes** are left untouched.

## License

MIT
