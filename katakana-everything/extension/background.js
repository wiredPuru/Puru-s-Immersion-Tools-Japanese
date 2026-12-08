// Holds the English -> katakana dictionary once, so each tab doesn't have to load it.

let dictPromise = null;

function loadDict() {
  if (!dictPromise) {
    dictPromise = fetch(chrome.runtime.getURL("data/katakana.tsv"))
      .then((r) => r.text())
      .then((text) => {
        const map = new Map();
        for (const line of text.split("\n")) {
          const tab = line.indexOf("\t");
          if (tab > 0) map.set(line.slice(0, tab), line.slice(tab + 1));
        }
        return map;
      });
  }
  return dictPromise;
}

// Try the word itself, then common English endings on top of a known stem.
function lookup(dict, w) {
  const hit = dict.get(w);
  if (hit) return hit;
  const tryStem = (stem, kana) => {
    const k = stem.length > 1 && dict.get(stem);
    return k ? k + kana : null;
  };
  if (w.endsWith("'s")) return tryStem(w.slice(0, -2), "ズ");
  if (w.endsWith("ies")) return tryStem(w.slice(0, -3) + "y", "ズ");
  if (/(s|x|z|ch|sh)es$/.test(w)) return tryStem(w.slice(0, -2), "ズ");
  if (w.endsWith("s") && !w.endsWith("ss")) return tryStem(w.slice(0, -1), /[pktf]s$/.test(w) ? "ス" : "ズ");
  if (w.endsWith("ed")) return tryStem(w.slice(0, -2), "ド") || tryStem(w.slice(0, -1), "ド");
  if (w.endsWith("ly")) return tryStem(w.slice(0, -2), "リー");
  if (w.endsWith("er")) return tryStem(w.slice(0, -2), "アー") || tryStem(w.slice(0, -1), "アー");
  if (w.endsWith("est")) return tryStem(w.slice(0, -3), "エスト");
  if (w.endsWith("ness")) return tryStem(w.slice(0, -4), "ネス");
  return null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "lookup") {
    loadDict().then((dict) => {
      const out = {};
      for (const w of msg.words) {
        const k = lookup(dict, w);
        if (k) out[w] = k;
      }
      sendResponse(out);
    });
    return true; // async response
  }
});

chrome.runtime.onInstalled.addListener(() => {
  loadDict();
});
