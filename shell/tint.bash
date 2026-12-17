# Terminal Tint — sourced from ~/.bashrc / ~/.bash_profile only in terminals
# launched by the Terminal Tint profile. Sets this terminal's background with
# OSC 11 on every prompt, so it comes back after VS Code resets terminal colors.
if [ -n "$TERMINAL_TINT" ] && [ -z "$_TERMINAL_TINT_LOADED" ]; then
  _TERMINAL_TINT_LOADED=1

  _terminal_tint_emit() {
    [ -r "$TERMINAL_TINT_STATE" ] || return 0
    local key value kind= hex=
    while IFS='=' read -r key value; do
      case $key in
        kind) kind=$value ;;
        "$TERMINAL_TINT") hex=$value ;;
      esac
    done < "$TERMINAL_TINT_STATE"
    if [ "$kind" = off ]; then
      printf '\033]111\007'
    elif [[ $hex =~ ^#[0-9a-fA-F]{6}$ ]]; then
      printf '\033]11;%s\007' "$hex"
    fi
  }

  PROMPT_COMMAND="_terminal_tint_emit${PROMPT_COMMAND:+;$PROMPT_COMMAND}"

  # A color sent before VS Code has drawn the terminal (e.g. the first terminal,
  # opened together with the panel) is lost, so send it again shortly after start.
  # The double subshell keeps bash from printing a job notice.
  case $- in
    *i*) ( ( sleep 0.4; _terminal_tint_emit; sleep 1.5; _terminal_tint_emit ) & ) ;;
  esac
fi
