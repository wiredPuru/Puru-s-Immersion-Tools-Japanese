#!/bin/bash
# Stop the Kotoba helper and don't start it at login any more.
PL="$HOME/Library/LaunchAgents/com.kotoba.claude-helper.plist"
launchctl bootout "gui/$(id -u)" "$PL" 2>/dev/null || true
rm -f "$PL"
echo "Kotoba helper stopped and removed from login items. Its log stays in ~/.kotoba-helper."
