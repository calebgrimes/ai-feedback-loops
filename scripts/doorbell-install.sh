#!/bin/sh
# Writes the launchd agent that keeps the doorbell listening, and prints the command that loads it.
# It does not run launchctl: you run the printed command yourself.
#   sh doorbell-install.sh [--python /path/to/python3] [--config /path/to/doorbell.json]
#   sh doorbell-install.sh --uninstall
# Run it from the kit folder you keep (not from a temporary copy): the agent calls doorbell.py by its full path.
set -e
# The kit was called artifact-app-kit, then ai-feedback-loops, and now Telic. New names come first; for the
# config and the logs, a folder under an old name is used if it is the only one there.
LABEL=com.telic.doorbell
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
OLD_PLIST="$HOME/Library/LaunchAgents/com.artifact-app-kit.doorbell.plist"  # the agent from before the rename
LOGS="$HOME/Library/Logs/telic"
for n in ai-feedback-loops artifact-app-kit; do [ -d "$LOGS" ] || { [ -d "$HOME/Library/Logs/$n" ] && LOGS="$HOME/Library/Logs/$n"; }; done
PY=/opt/homebrew/bin/python3.14
CONFIG="$HOME/.config/telic/doorbell.json"
for n in ai-feedback-loops artifact-app-kit; do [ -f "$CONFIG" ] || { [ -f "$HOME/.config/$n/doorbell.json" ] && CONFIG="$HOME/.config/$n/doorbell.json"; }; done
SCRIPT="$(cd "$(dirname "$0")" && pwd)/doorbell.py"

while [ $# -gt 0 ]; do
  case "$1" in
    --python) PY=$2; shift 2 ;;
    --config) CONFIG=$2; shift 2 ;;
    --uninstall)
      echo "Run this first to stop the doorbell:"
      echo "  launchctl bootout gui/$(id -u) \"$PLIST\""
      [ -f "$OLD_PLIST" ] && echo "  launchctl bootout gui/$(id -u) \"$OLD_PLIST\""
      rm -f "$PLIST" "$OLD_PLIST"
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
# Two agents would fight for the same port: stop the one from before the rename first.
[ -f "$OLD_PLIST" ] && echo "  launchctl bootout gui/$(id -u) \"$OLD_PLIST\" && rm \"$OLD_PLIST\""
echo "  launchctl bootstrap gui/$(id -u) \"$PLIST\""
