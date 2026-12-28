// Every question for Claude, and the checks on what comes back.
'use strict';
const Prompts = (() => {
  const BLANK = '＿＿';
  const LEVELS = [
    { id: 'simple', label: 'Simple', rule: 'Super common everyday sentences a beginner says all the time: one short clause, at most 12 characters without the blank. At least half are questions, or answers to questions, with どこ, いつ, だれ, なに, どうして or どう. Only です / ます / plain present and past, たい and ください.' },
    { id: 'everyday', label: 'Everyday', rule: 'Everyday sentences, one or two short clauses, JLPT N5 to easy N4: て-form, ている, たい, から, もう, まだ, つもり, てもいい.' },
    { id: 'longer', label: 'Longer', rule: 'Two clauses that belong together, JLPT N4: たら, とき, けど, ので, ほうがいい, と思う, たことがある, なければならない.' },
    { id: 'harder', label: 'Harder', rule: 'JLPT N3 patterns in natural sentences: ようにする, ばかり, わけじゃない, はず, てしまう, ば…のに, うちに.' },
    { id: 'native', label: 'Native', rule: 'How people really talk, JLPT N2 and up: casual contractions, nuance words, sentences with an attitude or a reason behind them.' },
  ];
  const HELPERS = 'これ, それ, ここ, そこ, なに, だれ, どこ, いつ, どう, どうして, いくら, 私, する, ある, いる, なる, いい, particles, numbers, and grammar endings';

  function frames(levelId, words, recent, n = 8) {
    const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
    return `Write ${n} Japanese sentences for a learner who practises making their own sentences. Each has ONE blank, and the learner fills it with whatever they want to say.

Level: ${level.label}. ${level.rule}

- Everything outside the blank is natural, correct Japanese${words.length ? `, built ONLY from the learner's known words below (any form of them) plus these: ${HELPERS}` : ' made of the most common beginner words'}.
- The blank is an obvious spot for the learner's own meaning, with MANY possible answers. Never blank a fixed phrase or something with only one answer.
- Put the blank in different parts of the sentence across the ${n}: who, what, where, when, why, how, the action, the description, and the ending. No more than two of one kind.
- When the blank is a noun, leave its particle outside the blank. When it is the action or the ending, the words around it must make clear what form fits.
- Write the blank as ${BLANK}, exactly once, in "ja" and in "kana".${recent.length ? `\n- Don't repeat or closely copy these: ${recent.join(' / ')}` : ''}
${words.length ? `\nThe learner's known words (a sample):\n${words.join('、')}\n` : ''}
For each sentence give:
"ja": the sentence with ${BLANK}; "kana": the same sentence in hiragana with ${BLANK} (katakana words stay katakana, particles written は を へ); "en": natural English with ${BLANK} where the blank is; "slot": one of who, what, where, when, why, how, action, description, ending; "ask": what to put there, in 2 to 6 English words, without giving an answer (a place you go; something you did).

Answer with JSON only: {"sentences":[{"ja":"…","kana":"…","en":"…","slot":"…","ask":"…"}]}`;
  }
  const fixBlank = s => String(s || '').replace(/[＿_]{1,}/g, BLANK).trim();
  const parts = s => { const p = fixBlank(s).split(BLANK); return p.length === 2 ? p : null; };
  function parseFrames(a) {
    return ((a && a.sentences) || []).map(x => {
      const ja = parts(x && x.ja), kana = parts(x && x.kana);
      if (!ja || !kana || !(ja[0] + ja[1]).replace(/[。？！、]/g, '')) return null;
      return { before: ja[0], after: ja[1], kBefore: kana[0], kAfter: kana[1], en: fixBlank(x.en), slot: String(x.slot || '').toLowerCase(), ask: String(x.ask || '') };
    }).filter(Boolean);
  }

  const shown = f => f.before + BLANK + f.after;
  function check(f, typed, kana) {
    return `A Japanese learner filled the blank in this sentence:
${shown(f)}   (${f.en})
They typed: ${typed}${kana !== typed ? `   (in kana: ${kana})` : ''}

Judge the WHOLE sentence with exactly what they typed in the blank. Do not repair it silently: a wrong or missing particle, a wrong verb form, a missing ending or a word that doesn't exist is wrong. Only forgive romaji spelling slips (o for ou, a missing double letter, wa for は). An English word in the blank is wrong: say what the Japanese word is. Any meaning is fine as long as it makes sense; it does not have to be what you expected.

"verdict": "good" (correct, and people say it), "odd" (grammatical, but people would say it another way or it makes little sense) or "wrong".
"fill": what they typed, in normal Japanese writing (kanji where usual), with the SAME words and endings, not corrected. "fill_kana": its correct kana spelling.
"en": natural English of their sentence (for wrong: what it seems to say).
"note": good: at most one short sentence on what works or how it sounds, or "". odd or wrong: 1 or 2 short sentences on exactly what is off and why.
"point": the grammar point the note is about, in Japanese (〜たい, に, て-form), or "".
"better": only for odd: {"fill": a more natural way to fill the same blank with the same meaning, "fill_kana": its kana, "en": English of the whole sentence}, else null.

Answer with JSON only: {"verdict":"…","fill":"…","fill_kana":"…","en":"…","note":"…","point":"…","better":null}`;
  }
  const filled = (f, x) => x && x.fill ? { before: f.before, fill: String(x.fill), after: f.after, kBefore: f.kBefore, kFill: String(x.fill_kana || ''), kAfter: f.kAfter, en: String(x.en || '') } : null;
  function parseCheck(a, f) {
    const mine = filled(f, a);
    if (!mine || !['good', 'odd', 'wrong'].includes(a.verdict)) throw new Error('Claude answered in a form I could not read. Try again.');
    return { verdict: a.verdict, mine, note: String(a.note || ''), point: String(a.point || ''), better: a.verdict === 'odd' ? filled(f, a.better) : null };
  }

  function mean(f, typed, en, words) {
    return `A Japanese learner is practising this sentence pattern:
${shown(f)}   (${f.en})
${typed ? `They filled the blank with: ${typed}\nThat didn't work. ` : 'They got stuck. '}Now they say in English what they want to say:
${en}

Give the natural Japanese for that. Use the SAME sentence with the blank filled if it can say this naturally. If it can't, use the closest other everyday pattern and say why. Keep the words simple${words.length ? `, preferably ones they know: ${words.join('、')}` : ''}.

"ja": the full sentence; "kana": all of it in hiragana (katakana words stay katakana, particles written は を へ);
"fill": the exact part of "ja" that carries their own meaning (what they should practise saying), and "fill_kana": that part exactly as it is in "kana";
"en": natural English; "same": true if it is the same pattern; "pattern": the pattern's name in Japanese (〜に行く);
"note": 1 or 2 short sentences: how it is built${typed ? ', and what was wrong before' : ''}.

Answer with JSON only: {"ja":"…","kana":"…","fill":"…","fill_kana":"…","en":"…","same":true,"pattern":"…","note":"…"}`;
  }
  function parseMean(a) {
    const ja = String((a && a.ja) || ''), kana = String((a && a.kana) || ''), fill = String((a && a.fill) || ''), kFill = String((a && a.fill_kana) || '');
    const i = fill ? ja.indexOf(fill) : -1, k = kFill ? kana.indexOf(kFill) : -1;
    if (i < 0 || k < 0) throw new Error('Claude answered in a form I could not read. Try again.');
    return { s: { before: ja.slice(0, i), fill, after: ja.slice(i + fill.length), kBefore: kana.slice(0, k), kFill, kAfter: kana.slice(k + kFill.length), en: String(a.en || '') },
      same: !!a.same, pattern: String(a.pattern || ''), note: String(a.note || '') };
  }
  return { BLANK, LEVELS, frames, parseFrames, check, parseCheck, mean, parseMean };
})();
