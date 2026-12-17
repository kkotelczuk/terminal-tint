# Changelog

## 0.2.0

- Tints are now a semi-transparent layer of the Bluloco accent over your current theme's terminal background (read from the theme file, including color customizations and automatic light/dark switching), instead of a fixed Bluloco background. Gentler by default: 6% (`subtle`) / 10% (`medium`).
- Fix: terminal titles set by programs (e.g. Claude Code's status) show again. The profile no longer pins the tab name.

## 0.1.0

- First release: per-terminal background tint (OSC 11) and matching tab icon color for new terminals and splits, Bluloco-based palette for dark and light themes, `subtle` / `medium` intensity, zsh and bash.
