# Probes

Scripts here open the extension and print values or screenshots for a person to look at.
They have no PASS/FAIL checks, so `run-tests.js` skips them. Run one by hand:

    node test/servers.js &      # mocks, if the probe needs Anki or AI
    node test/probes/<name>.js

When a probe's feature needs a real check, turn it into a test in `test/` (print `PASS …` / `FAIL …`).
