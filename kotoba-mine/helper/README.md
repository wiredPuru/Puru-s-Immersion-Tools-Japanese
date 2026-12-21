# Kotoba helper: Claude Code for Kotoba Mine

Lets Kotoba Mine (and Kotoba Web, which asks through it) use **your Claude subscription through Claude Code on this Mac**: no companion browser tab to keep alive, no API key, no API billing.

## Install (once)

1. Claude Code must be installed and signed in: run `claude` in Terminal once and sign in with your Claude account.
2. In Terminal, from the repo folder:

   ```
   bash kotoba-mine/helper/install.sh
   ```

   It starts the helper now and at every login (launchd), then asks Claude a test question.
3. In Kotoba Mine, Settings › AI: route "Your Claude subscription" with "Use Claude Code on this Mac" ticked (the default). The AI status says **Claude Code on this Mac**.

If the helper isn't running, Kotoba Mine uses the companion tab as before.

## How it works

`server.js` listens on `http://127.0.0.1:8767` (this Mac only). For each question it runs `claude -p` with no tools, no MCP servers and no saved session, in an empty folder (`~/.kotoba-helper/work`). Speed setting: quick → Haiku, default → Sonnet, best → Opus. A Claude Code process per model is started ahead of time, so a question doesn't wait for it to start. Only browser extensions (and local programs) may ask; web pages are refused.

Log: `~/.kotoba-helper/helper.log`. Remove: `bash kotoba-mine/helper/uninstall.sh`.
