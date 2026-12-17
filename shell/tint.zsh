# Terminal Tint — sourced from ~/.zshrc only in terminals launched by the
# Terminal Tint profile. Sets this terminal's background with OSC 11 on every
# prompt, so it comes back after VS Code resets terminal colors (theme change).
[[ -n $TERMINAL_TINT && -z $_TERMINAL_TINT_LOADED ]] || return 0
typeset -g _TERMINAL_TINT_LOADED=1

_terminal_tint_emit() {
  [[ -r $TERMINAL_TINT_STATE ]] || return 0
  local key value kind= hex=
  while IFS='=' read -r key value; do
    case $key in
      kind) kind=$value ;;
      "$TERMINAL_TINT") hex=$value ;;
    esac
  done < "$TERMINAL_TINT_STATE"
  if [[ $kind == off ]]; then
    printf '\e]111\a'
  elif [[ $hex =~ '^#[0-9a-fA-F]{6}$' ]]; then
    printf '\e]11;%s\a' "$hex"
  fi
}

autoload -Uz add-zsh-hook
add-zsh-hook precmd _terminal_tint_emit

# A color sent before VS Code has drawn the terminal (e.g. the first terminal,
# opened together with the panel) is lost, so send it again shortly after start.
if [[ -o interactive ]]; then
  { sleep 0.4; _terminal_tint_emit; sleep 1.5; _terminal_tint_emit; } &!
fi
