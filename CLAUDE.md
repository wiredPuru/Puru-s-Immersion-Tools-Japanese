# japanese-tools

Anthony's Japanese-learning browser extensions. This repo is the only master copy (see README.md).

- Follow **UI.md** for every UI change, in every extension. It records rules Anthony has asked for; don't undo them.
- Kotoba Mine is loaded on his Mac from ~/Developer/kotoba-mine (symlink into this repo). Its extension ID depends on that path: never ask him to load it from somewhere else.
- **Kotoba Mine: read kotoba-mine/ARCHITECTURE.md first** (files, globals, saved data, main flows, testing). Keep it current when you add a file, a storage key or a flow.
- Bump the extension's manifest version and add a README section for each change. Test with Playwright (`<extension>/test/`). Kotoba Mine: `node kotoba-mine/test/run-tests.js <name>` runs a test with fresh mocks; run the whole suite with no name only when needed.
