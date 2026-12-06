#!/bin/sh
# Writes the launchd agent that keeps the doorbell listening, and prints the command that loads it.
# It does not run launchctl: you run the printed command yourself.
#   sh doorbell-install.sh [--python /path/to/python3] [--config /path/to/doorbell.json]
#   sh doorbell-install.sh --uninstall
# Run it from the kit folder you keep (not from a temporary copy): the agent calls doorbell.py by its full path.
set -e
# The kit was called artifact-app-kit before. The launchd label stays com.artifact-app-kit.doorbell on purpose:
# an agent that is already loaded keeps running. New paths come first; old paths are the fallback.
LABEL=com.artifact-app-kit.doorbell
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOGS="$HOME/Library/Logs/ai-feedback-loops"
[ -d "$HOME/Library/Logs/artifact-app-kit" ] && [ ! -d "$LOGS" ] && LOGS="$HOME/Library/Logs/artifact-app-kit"
PY=/opt/homebrew/bin/python3.14
CONFIG="$HOME/.config/ai-feedback-loops/doorbell.json"
[ -f "$CONFIG" ] || { [ -f "$HOME/.config/artifact-app-kit/doorbell.json" ] && CONFIG="$HOME/.config/artifact-app-kit/doorbell.json"; }
SCRIPT="$(cd "$(dirname "$0")" && pwd)/doorbell.py"

while [ $# -gt 0 ]; do
  case "$1" in
    --python) PY=$2; shift 2 ;;
    --config) CONFIG=$2; shift 2 ;;
    --uninstall)
      echo "Run this first to stop the doorbell:"
      echo "  launchctl bootout gui/$(id -u) \"$PLIST\""
      rm -f "$PLIST"
      echo "Removed $PLIST"
      exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

[ -x "$PY" ] || { echo "No Python at $PY. Give one with --python." >&2; exit 1; }
[ -f "$CONFIG" ] || { echo "No config at $CONFIG. Write it first (README > Doorbell)." >&2; exit 1; }
mkdir -p "$(dirname "$PLIST")" "$LOGS"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$PY</string>
    <string>$SCRIPT</string>
    <string>--config</string>
    <string>$CONFIG</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOGS/doorbell.out.log</string>
  <key>StandardErrorPath</key><string>$LOGS/doorbell.err.log</string>
</dict>
</plist>
EOF
plutil -lint "$PLIST" >/dev/null
echo "Wrote $PLIST"
echo "Load it with:"
echo "  launchctl bootstrap gui/$(id -u) \"$PLIST\""
