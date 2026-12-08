// Plays word audio for the hover card (pages can't block it here).
let a = null;
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (!msg || msg.type !== 'ke-play') return false;
  if (a) a.pause();
  a = new Audio(msg.url);
  a.play().then(() => reply({ ok: true }), e => reply({ error: e.message }));
  return true;
});
