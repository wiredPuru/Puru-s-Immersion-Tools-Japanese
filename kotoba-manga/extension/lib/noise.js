// Names and sounds found WITHOUT AI (Kotoba Web 1.20.6, his ask): names the parser knows (固有名詞: people, groups,
// places, but not countries like 日本), sound effects (ガタッ, ドンッ) and stretched cries (うわあああ, えーー).
// Used by yt.js (subtitles) and testable from the background.
var KMNoise = (() => {
  function local(w) {
    if (!w || !w.content) return null;
    if (w.pd === '固有名詞' && !/^地域\/国/.test(w.pn || '')) return 'name';
    const t = w.surface || '';
    if (/^[ァ-ヺ]{1,5}ー?ッ$/.test(t)) return 'sound';
    if (/^[ぁ-ゖァ-ヺー～〜っッ]+$/.test(t) && (/([ぁ-ゖァ-ヺ])\1\1/.test(t) || /[ー～〜]{2,}/.test(t))) return 'sound';
    return null;
  }
  return { local };
})();
