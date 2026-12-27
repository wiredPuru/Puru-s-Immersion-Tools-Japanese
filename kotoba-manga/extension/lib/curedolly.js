// Cure Dolly ("Organic Japanese") is the owner's reference for grammar (his ask, 2026-12-18): every grammar
// explanation in his tools follows its way of explaining, and grammar points link the lesson that covers it.
// The book itself is NOT in this (public) repo; the lesson index below is titles + YouTube videos only.
// MASTER COPY. Copied unchanged to kotoba-manga/extension/lib/curedolly.js and kotoba-tutor/curedolly.js: keep them in sync.
// See GRAMMAR-STYLE.md at the repo root.
(function (root) {
  // How every AI explanation should sound (added to breakdown, pattern, card and tutor prompts). Our own summary.
  const STYLE = `Explain grammar the way Cure Dolly's "Organic Japanese" lessons do (Japanese logic, not English patterns):
- Every sentence has a core: a subject marked by が (said or not) and an engine: a verb, the copula だ, or an い-adjective. When no subject is said, it is the invisible "zero pronoun": say who or what it is here.
- は is not the subject: it only flags the topic ("as for X"). The logical particles が, を, に, で, へ decide who does what.
- Japanese has no "conjugation": a verb stem plus helper verbs or helper adjectives (ない and たい are helper adjectives; ます, the potential る/られる, the receptive れる/られる, the causative せる/させる are helper verbs).
- Call れる/られる "receptive" (the subject receives the action: "gets scolded"), not passive. い-adjectives already contain "is" (赤い = is-red); な-words are adjectival nouns.
- Give the Japanese logic first, then natural English: 好き = "is liked/pleasing" (the liked thing takes が), 分かる = "becomes clear", ほしい = "is wanted", できる = "is possible".
- Short, plain, friendly words. No long textbook labels.`;

  // [id, short title, YouTube id, first PDF page, last PDF page]  (page 0 = a video that isn't in the book)
  const LESSONS = [
    ['1', 'The core sentence: が and だ', 'pSvH9vH60Ig', 19, 26], ['2', 'The invisible subject (zero pronoun), を', 'P3n8n0u3LHA', 27, 32],
    ['3', 'は flags the topic; に', 'U9_T4eObNXg', 33, 40], ['4', 'Past, present and future', 'lU5rmrAORDY', 41, 45],
    ['5', 'Verb groups, て and た forms', 'GzEVLMDC8nw', 46, 53], ['6', '"Adjectives", noun sentences, の', 'iyVZlaEqU24', 54, 62],
    ['7', 'Negatives (ない) and ます', 'KIPhvGxp43c', 63, 70], ['8b', 'Logical and non-logical particles', 'dwcTI9qvO-U', 71, 74],
    ['8', 'に and へ', 'uqlQYrE2oFM', 75, 81], ['9', 'Desire: 好き, 分かる, ほしい, たい, がる', 'vk3aKqMQwhM', 82, 93],
    ['10', 'Helper verbs, not conjugation; potential', 'qcOhHmU0znI', 94, 99], ['11', 'Compound sentences, くれる, あげる, て-form', '3X2ZCWazrDw', 100, 106],
    ['12', 'と quotation, すぎる, てください', '7dYT6Xf1BkA', 107, 118], ['13', 'The receptive helper (れる/られる)', 'cvV6d-RETs8', 119, 125],
    ['14', 'も, こと, adverbs', '9DR9ifftMvs', 126, 134], ['15', 'Transitive and intransitive verbs', 'ELk1dqaEmyk', 135, 143],
    ['16', 'てみる, の, と and や, から', 'H_jePzcPFAQ', 144, 154], ['17', 'です / ます and the volitional', 'ymJWb31qWI8', 155, 161],
    ['18', 'って, とする, という, として', '40avkmkQR8M', 162, 169], ['19', 'Causative and causative-receptive', 'LCvGHWbhDKw', 170, 178],
    ['20', 'こ・そ・あ・ど words', 'xLkY6whr7T4', 179, 189], ['21', 'ておく and てある', 'cYrqFjPvwSI', 190, 198],
    ['22', 'ては, ても, てもいい', 'qV-TZbsH1kI', 199, 207], ['23', 'だって, だから, それから', 'kO89HzRQygQ', 208, 214],
    ['24', 'そう: looks like / hearsay', 'uSJukXcyccw', 215, 220], ['25', 'らしい, そうです, っぽい', 'y3KlZ6IwtQ0', 221, 226],
    ['26', 'ようだ, のように, みたい', 'Ft_zw0mdeyI', 227, 232], ['27', 'ばかり', 'jqC60f-c1ng', 233, 237],
    ['28', 'ようになる, ようにする, ように', 'IE7WgIOOGbM', 238, 247], ['29', 'ことにする, ことになる', 'sH3iGBkA93w', 248, 250],
    ['30', 'The と conditional', 'IkolA524WC0', 251, 255], ['31', 'The ば conditional', 'O81EPCsPUpw', 256, 260],
    ['32', 'たら and なら', 'fzNo53_b8W0', 261, 263], ['33', 'だけ, しか, ばかり, のみ', 'OoJLexUR_o0', 264, 269],
    ['34', 'How to analyse any sentence', 'uot49Z85wNs', 270, 279], ['35', 'より, ほう, 一方', 'ma1yZwt1XAc', 280, 286],
    ['36', 'ところ', 'z2cgY9o-cO0', 287, 293], ['37', 'する nouns, adjectival nouns, な vs の', 'GB8fWjQuz9A', 294, 303],
    ['38', 'じゃない / ではない', 'so7BXOwSyEU', 304, 308], ['39', 'か: かどうか, かな, かもしれない, もんか, どころか', 'TOv3voBcEv8', 309, 317],
    ['40', '3 pitfalls: で, が (but), に', 'Qf7IGkrnnjY', 318, 324], ['41', '5 facts about Japanese structure', '8AXyP5GeJFg', 325, 332],
    ['42', 'Misleading "grammar points"; まま', 'rCdhDCmhMZc', 333, 338], ['43', 'Paradigm shift: 好き, たい, られる, zero pronoun', 'X_HlngOAvX8', 339, 348],
    ['44', 'ちゃう, ちゃった', 'VyZWoJCSQ5Q', 349, 351], ['46', 'Word order matters', 'T5PD1lORiwk', 352, 361],
    ['47', 'Breaking down sentences', 'z9S2J8tlnUE', 362, 368], ['48', 'Dealing with ambiguity', 'gcbbSW-KuTQ', 369, 373],
    ['49', 'もらう, てもらう (point of view)', 'CESFJaFp8FI', 374, 375], ['50', 'させてもらう', 'r2j1o9wj2oA', 376, 379],
    ['51', 'Reading a kaidan', 'uO1rHcwjADA', 380, 381], ['52', 'Sentence analysis in native context', 'I38yhYh4Lfg', 382, 385],
    ['53', 'Japanese horror reading', '8DHRS4B5SQA', 386, 388], ['54', '見る/見られる/見れる/見える, 聞く/聞ける/聞こえる', 'WuMCOHisAvY', 389, 391],
    ['55', 'The で particle', 'OiKgudW9xB8', 392, 395], ['56', 'Deeper は and の', 'FdMeXqweBJ0', 396, 398],
    ['57', '込む', '31xnxSFUCiw', 399, 401], ['58', 'Double particles', 'iPiLVZoYhfM', 402, 404],
    ['59', 'Untranslatable Japanese', 'wLrK_YxdPoM', 405, 407], ['60', 'Topic/comment structure', '_nXHpkTTfGs', 408, 409],
    ['61', 'は and が, deeper', 'o-hK4-qv9Yk', 410, 413], ['62', 'ておく vs てしまう', 'q6vDkjv4ac0', 414, 415],
    ['63', 'Sentence enders: かい, だい, ぜ, ぞ, さ, から, し', 'CVJ4jTlxyno', 416, 418], ['64', 'もの and こと: ものだ, ことがある', 'aYlgQaK7lS4', 419, 421],
    ['65', 'ていく and てくる', 'CCa5Ma_HZQI', 422, 424], ['66', 'Hidden subjects', 'GN_tGX0W-LE', 425, 427],
    ['67', 'もう and まだ', 'sBhD_Z5_pHw', 428, 430], ['68', 'わけ', 'iU79wvDyDfk', 431, 434],
    ['69', 'Native material: kaidan 4', 'Iezf0NR-cTE', 435, 438], ['70', 'かける / かかる', '1MbqmZPySPQ', 439, 442],
    ['71', 'Counters', 'OA78aKz0oIQ', 443, 446], ['72', 'The い-stem connector', '_qj9ZkAC2tE', 447, 450],
    ['73', '気: 気になる, 気にする, 気がする, 気に入る', 'ZHHd3nHkFb0', 451, 454], ['74', 'こと: ということ, そういうこと', 'aoP6sFyTsIk', 455, 456],
    ['75', 'Japanese is not English', 'UCmnwgCc54A', 457, 460], ['76', '開く, 開ける, あく, ひらく', 'QEInorgR6Rs', 461, 463],
    ['77', 'Real structure vs Tae Kim', '-JuHi-yKGFc', 464, 468], ['78', 'The copula core', 'u2RBlHxD7fk', 469, 473],
    ['79', 'Deeper secret of the copula', 'euHYPcMoao4', 474, 476], ['80', 'Dropped particles, casual speech', 'wamt3AAJI6M', 477, 481],
    ['81', 'The global principle of word-forms', 'uoj5l8-Ppws', 482, 488], ['82', 'なんて, なんか, など', 'OlUG9ym-b4Y', 489, 491],
    ['83', 'Commands: て, なさい, な', 'zayeW4AQ0Is', 492, 494], ['84', 'である, でございます', 'hS02cADsjfI', 495, 498],
    ['85', 'まい', 'f4A9DK7Rtcw', 499, 501], ['86', '次第', 'yIv12DTlQl0', 502, 504],
    ['87', 'しか', 'iEnUH0L6VYs', 505, 506], ['88', 'をしたい vs がしたい', 'Gi3BmIRZZPs', 507, 510],
    ['89', 'The universal structure', 'CEgGnitwXGA', 511, 512], ['90', 'Punctuation', 'LDQlGnqElTU', 513, 516],
    ['v-tsumori', 'つもり, はず, べき', 'bvqKNsr0rmA', 0, 0], ['v-kurai', 'くらい vs ほど', '6PEQTcDnbBk', 0, 0],
    ['v-sae', 'さえ and すら', '5ShzapsyGPg', 0, 0], ['v-kuseni', 'くせに', 'QvuNXIYqFNM', 0, 0],
    ['v-tame', 'ため and ながら', 'spiQA-GKDuo', 0, 0], ['v-kagiri', '限る / 限り', 'jWCLPJwZS5E', 0, 0],
    ['v-uchi', 'うち: いまのうち, そのうち', '56sy0qfY0Js', 0, 0], ['v-toori', '通り and せっかく', 'G3qc0esEbvE', 0, 0],
    ['v-teki', '的', 'uYmH7FXbel8', 0, 0],
  ].map(([id, title, yt, page, end]) => ({ id, n: /^v-/.test(id) ? '' : id, title, url: 'https://www.youtube.com/watch?v=' + yt, page, end }));
  const BY = new Map(LESSONS.map(l => [l.id, l]));

  // Which lessons explain a grammar point (Kotoba Mine grammar.js names, breakdown pattern names like 〜てしまう,
  // or English form names like "causative"). First match wins; most specific first.
  const MAP = [
    // look-alikes the book doesn't cover (empty = no link rather than a wrong one)
    [/にしては|にしても|ならでは|ほかならない|ものなら|といったら|たりとも|ごとき|ごとく|によって|による|にとって|に沿って|^〜?んだ|のです|に違いない|ことはない|ないで済む|たまらない|ざるを得ない|かねない|っこない|ようがない|に過ぎない|までもない|ずにはいられない|しょうがない/, []],
    [/です\s*\/\s*だ|copula/i, ['1', '79']], [/わけ/, ['68']], [/negative command|prohibit/i, ['83']], [/conditional ば/i, ['31']], [/conditional と/i, ['30']],
    [/nominali/i, ['14', '74']], [/quot/i, ['12', '18']], [/appearance|〜そう$/i, ['24']], [/non[- ]?past|dictionary form/i, ['4']], [/\bstem\b|continuative/i, ['72']], [/contraction/i, ['44']], [/ことにする|ことになる|ことになっている/, ['29']],
    [/causative[- ]?(passive|receptive)|させられ|(さ|か|た|ま|ら|わ|が|ば|な)され(る|た)/i, ['19']],
    [/させてもら/, ['50']], [/てあげ|てくれ/, ['11', '49']], [/てもら|もらう|もらえ/, ['49']], [/あげる|くれる/, ['11', '49']],
    [/causative|させ[るた]?|せる/i, ['19']],
    [/receptive|passive|れる\s*\/\s*られる/i, ['13', '43']],
    [/potential|ことができる|できる|られる|見れる/i, ['10', '54']],
    [/ようとする/, ['18', '17']], [/volitional|ましょう|ようと思う/i, ['17', '18']],
    [/ないでください|てください|ください/, ['12', '40']],
    [/てしまう|ちゃう|ちゃった|じゃう|てしま/, ['62', '44']], [/ておく|^〜?とく$/, ['21', '62']], [/てある/, ['21']],
    [/ていく|てくる|て行く|て来る/, ['65']], [/てみる|てみ/, ['16']],
    [/てもいい|ても|ては(いけない)?|ちゃだめ|てはいけない/, ['22']],
    [/なければ|なきゃ|ないと/, ['31', '30']],
    [/ってば|ったら/, ['32']], [/たら|tara/i, ['32']], [/なら/, ['32']], [/と\s*\(conditional\)|と conditional/i, ['30']],
    [/ている|てる|でいる/, ['4', '36']], [/たことがある|ことがある/, ['64']],
    [/ようにする|ようになる|ように/, ['28']],
    [/そうだ.*hearsay|そうです|hearsay/i, ['24', '25']], [/そうだ|そうな|looks like/i, ['24']],
    [/らしい|っぽい/, ['25']], [/ようだ|みたい|のように|のような|まるで/, ['26']],
    [/ばかりか|ばかりに|ばかり/, ['27', '33']], [/ばいい|さえ.*ば|^〜?ば(\s|$)|ば\s*conditional|ba[- ]conditional/i, ['31']], [/だけでなく|だけ|しかない|しか|のみ/, ['33', '87']],
    [/ほうが|より|一方/, ['35']], [/たところで|ところ/, ['36']], [/まま/, ['42']],
    [/かどうか|かもしれない|かな|もんか|ものか|どころか|か\s*\(question\)|question/i, ['39']],
    [/ものだ|もんだ|ものの|ものを/, ['64']], [/まだ|もう/, ['67']],
    [/たって|だって/, ['23']], [/として|という|とする|^〜?って|って\s*\(quot/, ['18']], [/すぎる/, ['12']],
    [/なんて|なんか|など/, ['82']], [/次第/, ['86']], [/まい/, ['85']], [/である|でござ/, ['84']], [/なさい|imperative|command/i, ['83']],
    [/じゃない|ではない|じゃん/, ['38']], [/たい|ほしい|がる|desire/i, ['9', '88']],
    [/つもり|はず|べき|べく|べからず/, ['v-tsumori']], [/くらい|ぐらい|ほど/, ['v-kurai']], [/さえ|すら/, ['v-sae']],
    [/くせに/, ['v-kuseni']], [/ために|ため|ながら/, ['v-tame']], [/限る|限り/, ['v-kagiri']], [/うちに/, ['v-uchi']],
    [/気に|気が/, ['73']], [/かける|かかる/, ['70']], [/込む/, ['57']], [/ちゃう|ちゃった/, ['44']],
    [/から\s*\(reason\)|から/, ['16', '23']], [/が\s*\(but\)/, ['40']], [/も$|^も\b/, ['14']], [/の\s*\(possessive\)|^の$/, ['6', '16']],
    [/よ\s*\/\s*ね|sentence end/i, ['63']], [/し\s*\(listing/, ['63']], [/あります|います|ある\b/, ['11']],
    [/ませんか|ます|です|polite/i, ['17', '7']], [/^〜?ない|negative/i, ['7']], [/た form|past/i, ['4', '5']], [/て form|te-form/i, ['5', '11']],
    [/^は$|topic/i, ['3', '61']], [/^を$/, ['2']], [/^に$/, ['8', '28']], [/^で$/, ['55', '40']], [/^へ$/, ['8']], [/^[とや]$/, ['16']],
  ];
  function find(text) {
    const t = String(text || '').trim(); if (!t) return [];
    for (const [re, ids] of MAP) if (re.test(t)) return ids.map(id => BY.get(id)).filter(Boolean);
    return [];
  }
  const label = l => (l.n ? 'Lesson ' + l.n + ': ' : 'Video: ') + l.title;
  // A small link (or links) for a card back / panel: "📺 Cure Dolly · Lesson 21: ておく and てある"
  function linkHTML(text, cls = 'km-cd', max = 1) {
    const ls = find(text).slice(0, max); if (!ls.length) return '';
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    return `<div class="${cls}">📺 Cure Dolly · ${ls.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(label(l))}</a>`).join(' · ')}</div>`;
  }
  root.CureDolly = { STYLE, LESSONS, find, label, linkHTML };
})(typeof self !== 'undefined' ? self : globalThis);
