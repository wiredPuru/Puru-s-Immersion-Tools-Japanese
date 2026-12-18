// COPY of kotoba-mine/extension/js/forms.js: keep the two the same.
// Forms: plain explanations of the grammar forms that breakdown notes mention
// ("non-past form", "te-form", "passive"...). Forms.find(note) → matching entries,
// shown as a closed ▸ toggle under the note (breakdown panel + card Breakdown field).
// Fixed list, no AI call. Add an entry here when a note names a form that isn't covered.
// Explained the Cure Dolly way (GRAMMAR-STYLE.md, his rule 2026-12-18): stems + helper verbs, not "conjugation";
// れる/られる = receptive; each entry links its Cure Dolly lesson when CureDolly (js/curedolly.js) is loaded.
const Forms = (() => {
  // re: tested against the English note (case-insensitive). Order matters: longer/more specific forms first.
  const LIST = [
    { name: 'Causative-passive', re: /causative[- ]passive|causative[- ]receptive/i,
      what: 'Getting made (or let) to do something: the causative helper, then the receptive helper ("get") on top.',
      how: 'Verb + させる/せる + られる: 食べる → 食べさせられる, 行く → 行かされる / 行かせられる.',
      ex: '宿題をやらされた。 = I was made to do homework.' },
    { name: 'Causative', re: /causative/i,
      what: 'Making or letting someone do something. The causative helper verb せる/させる is added to the verb; the one made to do it takes に (or を).',
      how: 'Ichidan (る) verbs: stem + させる: 食べる → 食べさせる. Godan verbs: あ-stem + せる: 書く → 書かせる. する → させる, 来る → 来させる.',
      ex: '子供に野菜を食べさせる。 = I make/let the kid eat vegetables.' },
    { name: 'Receptive (passive)', re: /passive|receptive/i,
      what: 'The receptive helper verb れる/られる means "get / receive" the action: the が-subject receives it (叱られた = got scolded). Who does it takes に. Often used when it\'s unwelcome, and the same shape is also polite respect for someone else\'s action.',
      how: 'Ichidan (る) verbs: stem + られる: 食べる → 食べられる. Godan verbs: あ-stem + れる: 言う → 言われる. する → される, 来る → 来られる.',
      ex: '先生に怒られた。 = I got scolded by the teacher.' },
    { name: 'Potential', re: /potential|ability form|can[- ]do form/i,
      what: 'The potential helper verb: the action "is possible". The thing that can be done usually takes が: 日本語が話せる = Japanese is speak-able (for me).',
      how: 'Ichidan (る) verbs: stem + られる: 食べる → 食べられる (casually 食べれる). Godan verbs: え-stem + る: 読む → 読める. する → できる, 来る → 来られる.',
      ex: '日本語が話せる。 = I can speak Japanese.' },
    { name: 'Volitional', re: /volitional|let'?s[- ]form/i,
      what: '"Let\'s …" or "I think I\'ll …". With と思う: "I\'m thinking of …".',
      how: 'る-verbs: 食べる → 食べよう. う-verbs: お sound + う: 行く → 行こう. する → しよう, 来る → 来よう. Polite: 〜ましょう.',
      ex: 'そろそろ帰ろう。 = Let\'s head home soon.' },
    { name: 'Imperative', re: /imperative|command form/i,
      what: 'A blunt order: "Do it!". Rough or urgent; softer orders use 〜て or 〜なさい.',
      how: 'る-verbs: 食べる → 食べろ. う-verbs: え sound: 行く → 行け. する → しろ, 来る → 来い.',
      ex: '早く逃げろ！ = Run, now!' },
    { name: 'Negative command (な)', re: /prohibit|negative (imperative|command)|don'?t[- ]do form/i,
      what: '"Don\'t …!" Blunt.',
      how: 'Dictionary form + な: 行く → 行くな.',
      ex: '動くな！ = Don\'t move!' },
    { name: 'Conditional ば', re: /\bba[- ]form|\bば[- ]?(form|conditional)|provisional/i,
      what: '"If …" — the condition that leads to the result. Often hypothetical or general rules.',
      how: 'う-verbs/る-verbs: え sound + ば: 行く → 行けば, 食べる → 食べれば. い-adj: 高い → 高ければ. Negative: 〜なければ.',
      ex: '急げば間に合う。 = If you hurry, you\'ll make it.' },
    { name: 'Conditional たら', re: /\btara\b|〜たら|~たら|たら[- ]?(form|conditional)/i,
      what: '"If / when …" — once A happens, then B. The most common, casual "if".',
      how: 'Past form + ら: 行った → 行ったら, 高かった → 高かったら.',
      ex: '家に着いたら電話して。 = Call me when you get home.' },
    { name: 'Conditional なら', re: /\bnara\b|〜なら|~なら|なら[- ]?conditional/i,
      what: '"If it\'s the case that …" / "As for …" — reacting to something just said or assumed.',
      how: 'Plain form or noun + なら: 行くなら, 学生なら.',
      ex: '君が行くなら、僕も行く。 = If you\'re going, I\'ll go too.' },
    { name: 'Conditional と', re: /conditional と|と[- ]conditional|natural consequence/i,
      what: '"Whenever / if A, then B always/naturally happens."',
      how: 'Dictionary (non-past) form + と: 押すと, 春になると.',
      ex: 'このボタンを押すと、ドアが開く。 = Press this button and the door opens.' },
    { name: 'Progressive / ongoing state (〜ている)', re: /te[- ]?iru|ている|てる|progressive|ongoing|continuous|resultant state|-ing form/i,
      what: 'Either "is doing" (an action in progress) or "is in a state" (the result of something that happened: 結婚している = is married).',
      how: 'て-form + いる (casual: 〜てる): 食べている / 食べてる.',
      ex: '雨が降ってる。 = It\'s raining.' },
    { name: '〜てしまう (completion / regret)', re: /te[- ]?shimau|てしまう|ちゃう|じゃう|\bchau\b/i,
      what: 'Doing something completely, or doing it by accident / with regret. Casual: 〜ちゃう / 〜じゃう.',
      how: 'て-form + しまう: 食べてしまう → 食べちゃう, 飲んでしまう → 飲んじゃう.',
      ex: 'ケーキ全部食べちゃった。 = Oops, I ate the whole cake.' },
    { name: 'Te-form', re: /te[- ]form|て[- ]form|connective|conjunctive form/i,
      what: 'The linking form. Joins actions ("and then"), gives a reason ("because"), makes soft requests (〜て = "please"), and builds many patterns (〜ている, 〜てもいい, 〜てください...).',
      how: 'る-verbs: 食べる → 食べて. う-verbs by ending: う/つ/る → って, む/ぶ/ぬ → んで, く → いて (行く → 行って), ぐ → いで, す → して. い-adj: 高い → 高くて.',
      ex: '起きて、顔を洗った。 = I got up and washed my face.' },
    { name: 'Desire (〜たい)', re: /\btai[- ]form|〜たい|~たい|desire form|expresses (a )?(want|wish|desire)/i,
      what: 'たい is a helper ADJECTIVE: the action "is desirable" (to me). Because it is an い-adjective it changes like one: 〜たくない, 〜たかった. The thing wanted can take が or を.',
      how: 'い-stem (the ます-stem) + たい: 食べます → 食べたい.',
      ex: '寝たい。 = I want to sleep.' },
    { name: 'Explanatory の / んだ', re: /explanatory|のだ|んだ|んです|n desu|no da/i,
      what: 'Adds "the thing is…" / "it\'s that…": explaining, asking for an explanation, or adding emotion.',
      how: 'Plain form + のだ / のです; casual んだ / んです; question の？ / んですか？',
      ex: '頭が痛いんだ。 = (The thing is,) my head hurts.' },
    { name: 'Negative', re: /negative|nai[- ]form|ない[- ]form/i,
      what: 'Not doing / not being. ない is a helper ADJECTIVE ("is non-existent"), so the negative changes like an い-adjective: 〜なかった, 〜なくて.',
      how: 'Ichidan (る) verbs: stem + ない: 食べる → 食べない. Godan verbs: あ-stem + ない: 書く → 書かない, 買う → 買わない. する → しない, 来る → 来ない, ある → ない. Polite: 〜ません.',
      ex: '今日は行かない。 = I\'m not going today.' },
    { name: 'Past', re: /(?<!non[- ]?)\bpast\b(?! participle)|\bta[- ]form|た[- ]form|perfective/i,
      what: 'Something that happened or was done ("did"). Also used for realising something just now (あ、ここにあった！ = oh, here it is!).',
      how: 'Like the て-form, with た/だ instead of て/で: 食べた, 行った, 飲んだ. い-adj: 高い → 高かった. Polite: 〜ました.',
      ex: '昨日映画を見た。 = I watched a movie yesterday.' },
    { name: 'Non-past', re: /non[- ]?past|dictionary form|plain form|present(-| )?(tense|form)/i,
      what: 'Japanese has no separate future tense: the same form covers habits ("I eat"), facts, and things that will happen ("I will eat"). "Dictionary form" = the plain non-past verb.',
      how: 'The basic verb as in the dictionary: 食べる, 行く. Polite: 食べます.',
      ex: '明日行く。 = I\'ll go tomorrow. / 毎日走る。 = I run every day.' },
    { name: 'Polite ます form', re: /masu|ます|polite form|polite (verb|ending)/i,
      what: 'ます is a polite helper verb added on top of the plain sentence; it changes the politeness, not the meaning. Plain form is for friends and family.',
      how: 'い-stem + ます: 食べる → 食べます, 行く → 行きます. Past 〜ました, negative 〜ません, "let\'s" 〜ましょう.',
      ex: '行きます。 = I\'ll go. (polite)' },
    { name: 'Honorific (尊敬語)', re: /honorific|sonkeigo|尊敬/i,
      what: 'Raises the OTHER person\'s actions (customer, boss). You never use it for yourself.',
      how: 'お + ます-stem + になる (お読みになる), passive shape (言われる), or special verbs: いらっしゃる (be/go/come), おっしゃる (say), 召し上がる (eat).',
      ex: '社長がいらっしゃいました。 = The president has arrived.' },
    { name: 'Humble (謙譲語)', re: /humble|kenjougo|kenjōgo|謙譲/i,
      what: 'Lowers YOUR OWN actions to show respect to the listener.',
      how: 'お/ご + ます-stem + する (お持ちします), or special verbs: 参る (go/come), 申す (say), いただく (receive/eat), おる (be).',
      ex: '私が参ります。 = I will go. (humble)' },
    { name: 'Nominalizer (の / こと)', re: /nominali[sz]|turns? (the )?(verb|clause|it) into a noun/i,
      what: 'Turns a verb or phrase into a noun: "the act of …", "the fact that …".',
      how: 'Plain form + の or こと: 泳ぐのが好き, 見たことがある.',
      ex: '歌うのが好き。 = I like singing.' },
    { name: 'Quotation (と / って)', re: /quot/i,
      what: 'Marks what someone said or thought. って is the casual version, and also means "I heard that…" / "you know, …".',
      how: '"…" + と言う / と思う; casual …って.',
      ex: '行くって言ってた。 = He said he\'s going.' },
    { name: 'Appearance (〜そう)', re: /looks like it|appearance|〜そう|~そう|sou[- ]da|hearsay/i,
      what: 'With a stem: "looks like it\'s about to / looks …" (from what you see). With the plain form: "I heard that …".',
      how: 'Stem + そう: 雨が降りそう, おいしそう (いい → よさそう). Plain + そうだ = hearsay.',
      ex: 'おいしそう！ = That looks tasty!' },
    { name: 'Stem / continuative form', re: /\bstem\b|masu[- ]stem|連用形|continuative/i,
      what: 'The い-stem (the verb without ます), the "great connector": it joins helper words and other verbs (〜たい, 〜ながら, 〜すぎる, 〜始める) and, in writing, links clauses like "and".',
      how: '食べます → 食べ, 行きます → 行き.',
      ex: '食べすぎた。 = I ate too much.' },
    { name: 'Contraction', re: /contract|casual (form|speech|version)|slang|colloquial/i,
      what: 'A shortened spoken form of a longer phrase.',
      how: 'Common ones: 〜ている → 〜てる, 〜てしまう → 〜ちゃう, 〜なければ → 〜なきゃ, 〜ては → 〜ちゃ, 〜という → 〜って, の → ん (なんだ), 〜ておく → 〜とく.',
      ex: 'やらなきゃ。 = I have to do it.' },
  ];
  // Every distinct form named in a note (each once), most specific first.
  function find(note) {
    const s = String(note || ''), out = [];
    for (const f of LIST) if (f.re.test(s) && !out.includes(f)) out.push(f);
    // drop broad matches already covered by a more specific one (causative-passive vs passive/causative)
    if (out.some(f => f.name === 'Causative-passive')) return out.filter(f => f.name !== 'Receptive (passive)' && f.name !== 'Causative');
    return out;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Closed toggles, one per form. cls lets the player and the card style them separately.
  const cd = (name, cls) => typeof CureDolly !== 'undefined' ? CureDolly.linkHTML(name, cls + '-cd') : ''; // 📺 its Cure Dolly lesson
  function html(note, cls = 'km-form') {
    return find(note).map(f => `<details class="${cls}"><summary>${esc(f.name)}</summary><div><b>What it means:</b> ${esc(f.what)}</div><div><b>How it's made:</b> ${esc(f.how)}</div><div class="${cls}-ex">${esc(f.ex)}</div>${cd(f.name, cls)}</details>`).join('');
  }
  // 0.43 (his ask): the AI breakdown's own Parts (#4, #5) and Pattern (#6) for a grammar chunk, as closed toggles.
  // fmt turns Japanese text into HTML (furigana); the fixed list above only shows when the AI named no pattern.
  // 0.44: the breakdown only names the pattern (c.gram); Parts + Pattern load when you open "Parts & pattern" (lazy).
  // card: no loading on a card (no script in Anki), so an unloaded pattern is just named.
  function deep(c, fmt = esc, cls = 'km-form', card = false) {
    if (!c) return '';
    let h = '';
    const p = c.pattern;
    if (c.parts && c.parts.length) h += `<details class="${cls} ${cls}-parts"><summary>Parts</summary>${c.parts.map(x => `<div>• ${fmt(x)}</div>`).join('')}${c.lit ? `<div class="${cls}-ex">Literally: ${fmt(c.lit)}</div>` : ''}</details>`;
    if (p && p.name) h += `<details class="${cls} ${cls}-pat"><summary>Pattern: ${fmt(p.name)}</summary>${p.use ? `<div>${fmt(p.use)}</div>` : ''}${(p.variants || []).map(v => `<div>• ${fmt(v)}</div>`).join('')}${p.example ? `<div class="${cls}-ex">${fmt(p.example)}</div>` : ''}${cd(p.name, cls)}</details>`;
    else if (c.gram && !h) h += card ? `<div class="${cls}-gram">Pattern: ${fmt(c.gram)}</div>${cd(c.gram, cls)}` : `<details class="${cls} ${cls}-lazy" data-gram="1"><summary>Parts &amp; pattern: ${fmt(c.gram)}</summary><div class="${cls}-wait">Loading…</div></details>`;
    if (!(p && p.name) && !c.gram && c.explanation) h += html(c.explanation, cls);
    return h;
  }
  // Opening a lazy toggle inside root asks load(c) for {parts, lit, pattern}, keeps it on c, and shows Parts + Pattern open.
  function lazy(root, c, load, fmt = esc, cls = 'km-form') {
    root.addEventListener('toggle', async e => {
      const d = e.target;
      if (!d.open || !d.matches || !d.matches('details[data-gram]') || d.dataset.busy) return;
      d.dataset.busy = '1';
      try {
        Object.assign(c, await load(c));
        const box = document.createElement('div'); box.innerHTML = deep(c, fmt, cls);
        box.querySelectorAll('details').forEach(x => { x.open = true; });
        d.replaceWith(...box.childNodes);
      } catch (err) { const w = d.querySelector('.' + cls + '-wait'); if (w) w.textContent = (err && err.message) || 'Could not load it.'; delete d.dataset.busy; }
    }, true);
  }
  // 0.45.5 / 1.20.8 (his ask): "Explain grammar" in a breakdown opens the Parts + Pattern of every grammar point in root
  // at once (lazy ones load); again closes them. null when the line has no grammar point.
  function grammarButton(root, cls = 'km-gram-all') {
    const sel = 'details[data-gram], details[class*="-parts"], details[class*="-pat"]';
    const n = root.querySelectorAll('details[data-gram], details[class*="-pat"]').length; if (!n) return null;
    const b = document.createElement('button'); b.type = 'button'; b.className = cls;
    const label = open => (open ? 'Hide grammar' : 'Explain grammar') + ' (' + n + ')';
    b.textContent = label(false); b.title = 'Open what every grammar point in this line does, with a short example';
    b.onclick = e => { e.stopPropagation(); const ds = [...root.querySelectorAll(sel)], open = !ds.every(d => d.open); ds.forEach(d => { d.open = open; }); b.textContent = label(open); };
    return b;
  }
  return { LIST, find, html, deep, lazy, grammarButton };
})();
if (typeof self !== 'undefined') self.Forms = Forms;
