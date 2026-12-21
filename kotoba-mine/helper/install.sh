#!/bin/bash
# Kotoba helper: start it now and at every login (macOS launchd). Run again after moving the repo.
#   bash kotoba-mine/helper/install.sh
set -e
DIR="$(cd "$(dirname "$0")" && pwd -P)"
NODE="$(command -v node || true)"
[ -n "$NODE" ] || { echo "Node.js is needed (it runs the helper). Install it from https://nodejs.org and run this again."; exit 1; }
CLAUDE="$(command -v claude || true)"
for c in "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" /opt/homebrew/bin/claude /usr/local/bin/claude; do [ -z "$CLAUDE" ] && [ -x "$c" ] && CLAUDE="$c"; done
[ -n "$CLAUDE" ] || { echo "Claude Code was not found. Install it (https://claude.com/claude-code), run 'claude' once and sign in with your Claude account, then run this again."; exit 1; }
mkdir -p "$HOME/.kotoba-helper" "$HOME/Library/LaunchAgents"
PL="$HOME/Library/LaunchAgents/com.kotoba.claude-helper.plist"
cat > "$PL" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.kotoba.claude-helper</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$DIR/server.js</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>CLAUDE_BIN</key><string>$CLAUDE</string>
    <key>PATH</key><string>$(dirname "$CLAUDE"):$(dirname "$NODE"):/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/.kotoba-helper/launchd.log</string>
  <key>StandardErrorPath</key><string>$HOME/.kotoba-helper/launchd.log</string>
</dict></plist>
EOF
launchctl bootout "gui/$(id -u)" "$PL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PL"
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 1; curl -fs http://127.0.0.1:8767/health >/dev/null && break; done
echo "Health:"; curl -s http://127.0.0.1:8767/health; echo
echo "Test question (a few seconds):"; curl -s http://127.0.0.1:8767/check; echo
echo "Done. In Kotoba Mine: Settings › AI › Route › Claude Code on this Mac."
