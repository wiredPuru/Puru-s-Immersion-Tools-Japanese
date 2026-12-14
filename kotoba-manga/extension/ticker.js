// Clock for watch.js: a worker's timers keep their pace while the Game window tab is in the background.
setInterval(() => postMessage(0), 125);
