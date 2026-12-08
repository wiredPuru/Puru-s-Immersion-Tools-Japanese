const defaults = { enabled: true, disabledSites: [], wideSpaces: true };
const spacesBox = document.getElementById("spaces");
const globalBox = document.getElementById("global");
const siteBox = document.getElementById("site");
const hostLabel = document.getElementById("host");
let host = null;

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  try {
    const u = new URL(tabs[0].url);
    if (u.protocol === "http:" || u.protocol === "https:") host = u.hostname;
  } catch (e) { /* not a normal page */ }
  hostLabel.textContent = host || "Not available on this page";
  render();
});

function render() {
  chrome.storage.sync.get(defaults, (s) => {
    globalBox.checked = s.enabled;
    siteBox.checked = !!host && !s.disabledSites.includes(host);
    siteBox.disabled = !host || !s.enabled;
    spacesBox.checked = s.wideSpaces;
    out.classList.toggle("spaced", s.wideSpaces);
  });
}

spacesBox.addEventListener("change", () => {
  chrome.storage.sync.set({ wideSpaces: spacesBox.checked }, render);
});

globalBox.addEventListener("change", () => {
  chrome.storage.sync.set({ enabled: globalBox.checked }, render);
});

siteBox.addEventListener("change", () => {
  chrome.storage.sync.get(defaults, (s) => {
    const set = new Set(s.disabledSites);
    if (siteBox.checked) set.delete(host); else set.add(host);
    chrome.storage.sync.set({ disabledSites: [...set] }, render);
  });
});

// Live converter
function appendGap(s) {
  for (const part of s.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      const sp = document.createElement("span");
      sp.className = "sp";
      sp.textContent = part;
      out.append(sp);
    } else out.append(part);
  }
}
const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
const test = document.getElementById("test");
const out = document.getElementById("out");
test.addEventListener("input", () => {
  const text = test.value;
  const words = [...new Set([...text.matchAll(WORD_RE)].map((m) => m[0].toLowerCase()))];
  chrome.runtime.sendMessage({ type: "lookup", words }, (res) => {
    if (test.value !== text) return;
    out.textContent = "";
    let last = 0;
    for (const m of text.matchAll(WORD_RE)) {
      appendGap(text.slice(last, m.index));
      const k = res && res[m[0].toLowerCase()];
      if (k) {
        const span = document.createElement("span");
        span.className = "w";
        span.title = m[0];
        span.textContent = k;
        out.append(span);
      } else out.append(m[0]);
      last = m.index + m[0].length;
    }
    appendGap(text.slice(last));
  });
});
