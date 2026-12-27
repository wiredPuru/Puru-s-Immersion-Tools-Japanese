// Breakdown prompt and parser, copied from Kotoba Mine (kotoba-mine/extension/js/ai.js) so the
// breakdown also works through your own API key when Kotoba Mine isn't reachable.
// Keep in step with Kotoba Mine if the owner changes his breakdown rules there.
'use strict';
const Breakdown = (() => {
  const BREAKDOWN_RULES = `You are a language API that does sentence breakdown-explanations.

Output EXACTLY these parts, in this order, and nothing else:

T: a natural English translation of the sentence.
L: a literal, close-to-the-Japanese English translation.
Then the word-by-word breakdown as numbered groups:
#1 chunk
#2 meaning
#3 note
N: the nuance, tone or implied meaning, in ONE short sentence (under 20 words).
R: readings check. List every NAME in the sentence (people, pets, places; in kanji OR kana, without ちゃん/さん/くん after it), and any kanji word whose reading here is unusual or easy to misread, as kanji=reading in hiragana, with (name) after names, separated by commas. Example: R: 唯=ゆい(name), しずか=しずか(name), 一昨日=おととい. Write R: none if there are none.

Rules for the word-by-word part:
Break the sentence into small, contiguous chunks, in order, covering the whole sentence.
Usually one chunk is one word with its particle. When several words work together as one phrase or set expression, keep them together as one chunk.
'Chunk' MUST be in its original language, copied exactly from the sentence.
'Meaning' MUST be in English and markedly different from the chunk (reworded, definition, synonyms).
'Note' is optional: at most 12 English words, only if it helps (for example a conjugation or what a particle is doing). Leave #3 empty otherwise.
MAIN WORD (his rule): when a chunk is a verb, adjective or noun WITH grammar attached (endings, helper verbs, patterns such as 〜ことになった, 〜てしまった, 〜たい), #3 MUST start with that main word in dictionary form = its own English meaning, then what the rest adds. If it forms a set phrase with a nearby chunk, give that too. This note may be up to 20 words. Example: #1 切ることになった #2 it was decided they would make (the start) #3 切る = to cut; スタートを切る = to make a start; past of 〜ことになる
Do NOT give parts of speech, grammar lessons, or grammar labels.
ALWAYS count like so: #1 ... #2 ... #3 ..., then #4 ... only for grammar chunks. DO NOT count higher than #4.

#4 only for a chunk whose meaning depends on grammar (a conjugation, or a pattern such as 〜てもらえますか, 〜わけじゃない, 〜ばかり): the pattern's name, a few characters, right after its #3. Example: #4 〜てもらえますか
ALWAYS give #4 when a chunk holds a common JLPT N5 to N2 grammar point, even inside a longer chunk: for example 〜ように, 〜ほうがいい, 〜より, 〜ために, 〜はず, 〜そうだ, 〜らしい, 〜ばかり, 〜ながら, 〜ても, 〜なければならない, 〜ことにする, 〜わけ. Name the grammar point itself (#4 〜ように), not the whole chunk.
Leave #4 out for plain words, names and simple particles.
DO NOT OUTPUT dot-points, dashes, or titles like 'Chunk:'.
DO NOT OUTPUT readings or romaji/furigana/pronunciations anywhere except the R: line.
DO NOT OUTPUT the original sentence.
DO NOT OUTPUT quotation marks in the chunk or meaning.
Apart from the chunks themselves, the main words in #3 and the pattern names in #4, ONLY output English.`;

  function breakdownPrompt(sentence, before, after) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `${BREAKDOWN_RULES}${styleNote()}\n\n${ctx ? 'Context, for meaning only, do not break these down:\n' + ctx + '\n\n' : ''}TARGET: ${sentence}`;
  }

  // Parse T:/L:/N: lines and "#1 chunk / #2 meaning / #3 note" groups.
  function parseBreakdown(text) {
    const src = String(text || '').replace(/\r/g, '');
    const grab = k => { const m = src.match(new RegExp('^\\s*' + k + '\\s*[:：]\\s*(.+)$', 'm')); return m ? m[1].trim() : ''; };
    const res = { translation: grab('T'), literal: grab('L'), nuance: grab('N'), chunks: [], readings: [] };
    for (const part of grab('R').split(/[,、，]/)) {
      const m = part.trim().match(/^([^=＝\s]+)\s*[=＝]\s*([\u3040-\u30ffー]+)\s*(\(name\)|（name）|\(名前\))?\s*$/i);
      if (m && (/[\u4e00-\u9fff]/.test(m[1]) || (m[3] && /^[\u3040-\u30ffー]+$/.test(m[1])))) res.readings.push({ surface: m[1], reading: m[2], name: !!m[3] });
    }
    const body = src.replace(/^\s*[TLNR]\s*[:：].*$/gm, '');
    let cur = null;
    for (const part of body.split(/(?=#[1-6][\s.:)])/)) {
      const m = part.match(/^#([1-6])[\s.:)]*([\s\S]*)$/);
      if (!m) continue;
      const val = m[2].trim().replace(/[,，]\s*$/, '');
      if (m[1] === '1') { cur = { chunk: val.replace(/["“”「」]/g, ''), meaning: '', explanation: '' }; res.chunks.push(cur); }
      else if (cur && m[1] === '2') cur.meaning = val.replace(/["“”]/g, '');
      else if (cur && m[1] === '3') cur.explanation = val;
      // 0.43: grammar chunks: #4 parts, #5 literal, #6 pattern | use | variants | example
      else if (cur && m[1] === '4' && val) { if (/^PARTS/.test(val)) cur.parts = val.replace(/^PARTS\s*/, '').split(/\s*[;；]\s*/).map(x => x.trim()).filter(Boolean).slice(0, 8); else cur.gram = val.slice(0, 40); } // 0.44: #4 = pattern name; its parts come from deepPrompt (#4PARTS)
      else if (cur && m[1] === '5' && val) cur.lit = val;
      else if (cur && m[1] === '6' && val) { const f = val.split(/\s*[|｜]\s*/); if (f[0]) cur.pattern = { name: f[0], use: f[1] || '', variants: (f[2] || '').split(/\s*[;；]\s*/).filter(Boolean).slice(0, 5), example: f.slice(3).join(' | ') }; }
    }
    res.chunks = res.chunks.filter(c => c.chunk);
    return res;
  }

  // Kotoba Mine 0.42 / Kotoba Web 1.16: the quick first step, only the translation (same text as KM's AI.quickPrompt)
  function quickPrompt(sentence, before = [], after = []) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `Translate the Japanese TARGET line into natural English.${ctx ? ' The context is only there to get the meaning right; do not translate it.\n\n' + ctx : ''}\n\nReply with exactly one line and nothing else:\nT: the English translation\n\nTARGET: ${sentence}`;
  }
  function parseQuick(text) {
    const src = String(text || '').trim(), m = src.match(/^\s*T\s*[:：]\s*(.+)$/m);
    return (m ? m[1] : src.split('\n')[0] || '').trim();
  }
  // 0.44: Parts + Pattern of one grammar chunk, asked only when you open its toggle (keeps the breakdown itself short)
  // Cure Dolly is his grammar reference (GRAMMAR-STYLE.md): every explanation follows its way of explaining.
  function styleNote() { return typeof CureDolly !== 'undefined' ? '\n\nHow meanings, notes and patterns explain grammar:\n' + CureDolly.STYLE : ''; }
  function deepPrompt(chunk, sentence, name) {
    return `A Japanese learner is looking at the chunk 「${chunk}」 in this sentence: ${sentence}${name ? `\nIts grammar pattern: ${name}` : ''}

Reply with exactly these three lines and nothing else:
#4 the parts, separated by " ; ", each as: piece = dictionary form (English meaning), what it is (te-form, helper verb, helper adjective…)
#5 a word-for-word literal English of the chunk
#6 pattern | what it does, in one short sentence | other forms and how they differ, separated by " ; " | one SUPER short, basic example with easy N5 words = its English

Example for 話してもらえますか:
#4 話して = 話す (to speak), te-form ; もらえ = もらう (to receive a favor) + potential helper る (is possible) ; ます (polite) ; か (question)
#5 can I receive the favor of you speaking?
#6 〜てもらえますか | asks someone to do something for you, politely | politer: 〜てもらえませんか？ ; casual: 〜てもらえる？ ; softer than 〜てください, which sounds more like an instruction | 来てもらえますか？ = Could you come?

No readings, romaji or furigana.${styleNote()}`;
  }
  function parseDeep(chunk, text) {
    const c = parseBreakdown('#1 ' + chunk + '\n' + String(text || '').replace(/^\s*#4/m, '#4 PARTS')).chunks[0] || {};
    return { parts: c.parts || [], lit: c.lit || '', pattern: c.pattern || null };
  }
  return { breakdownPrompt, parseBreakdown, quickPrompt, parseQuick, deepPrompt, parseDeep };
})();
