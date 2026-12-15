// Breakdown prompt and parser, copied from Kotoba Mine (kotoba-mine/extension/js/ai.js) so the
// breakdown also works through your own API key when Kotoba Mine isn't reachable.
// Keep in step with Kotoba Mine if Anthony changes his breakdown rules there.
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
R: readings check. List every NAME written in kanji in the sentence, and any kanji word whose reading here is unusual or easy to misread, as kanji=reading in hiragana, with (name) after names, separated by commas. Example: R: 唯=ゆい(name), 一昨日=おととい. Write R: none if there are none.

Rules for the word-by-word part:
Break the sentence into small, contiguous chunks, in order, covering the whole sentence.
Usually one chunk is one word with its particle. When several words work together as one phrase or set expression, keep them together as one chunk.
'Chunk' MUST be in its original language, copied exactly from the sentence.
'Meaning' MUST be in English and markedly different from the chunk (reworded, definition, synonyms).
'Note' is optional: at most 12 English words, only if it helps (for example a conjugation or what a particle is doing). Leave #3 empty otherwise.
Outside #4 to #6, do NOT give parts of speech, grammar lessons, or grammar labels.
ALWAYS count like so: #1 ... #2 ... #3 ..., then #4 ... #5 ... #6 ... only for grammar chunks. DO NOT count higher than #6.

Extra lines for a chunk whose meaning depends on grammar (a conjugation, or a pattern such as 〜てもらえますか, 〜わけじゃない, 〜ばかり), right after its #3:
#4 the parts, separated by " ; ", each as: piece = dictionary form (English meaning), form name. Example: 話して = 話す (to speak), te-form ; もらえ = もらう (to receive a favor), potential form ; ます (polite) ; か (question)
#5 a word-for-word literal English of the chunk. Example: can I receive the favor of you speaking?
#6 the pattern as: pattern | what it does, in one short sentence | other forms and how they differ, separated by " ; " | one short natural example = its English. Example: 〜てもらえますか | asks someone to do something for you, politely | politer: 〜てもらえませんか？ ; casual: 〜てもらえる？ ; softer than 〜てください, which sounds more like an instruction | 写真を撮ってもらえますか？ = Could you take a picture for me?
Leave #4 to #6 out for plain words, names and simple particles.
DO NOT OUTPUT dot-points, dashes, or titles like 'Chunk:'.
DO NOT OUTPUT readings or romaji/furigana/pronunciations anywhere except the R: line. Brackets only in #4.
DO NOT OUTPUT the original sentence.
DO NOT OUTPUT quotation marks in the chunk or meaning.
Apart from the chunks themselves and the Japanese pieces in #4 and #6, ONLY output English.`;

  function breakdownPrompt(sentence, before, after) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `${BREAKDOWN_RULES}\n\n${ctx ? 'Context, for meaning only, do not break these down:\n' + ctx + '\n\n' : ''}TARGET: ${sentence}`;
  }

  // Parse T:/L:/N: lines and "#1 chunk / #2 meaning / #3 note" groups.
  function parseBreakdown(text) {
    const src = String(text || '').replace(/\r/g, '');
    const grab = k => { const m = src.match(new RegExp('^\\s*' + k + '\\s*[:：]\\s*(.+)$', 'm')); return m ? m[1].trim() : ''; };
    const res = { translation: grab('T'), literal: grab('L'), nuance: grab('N'), chunks: [], readings: [] };
    for (const part of grab('R').split(/[,、，]/)) {
      const m = part.trim().match(/^([^=＝\s]+)\s*[=＝]\s*([\u3040-\u30ffー]+)\s*(\(name\)|（name）|\(名前\))?\s*$/i);
      if (m && /[\u4e00-\u9fff]/.test(m[1])) res.readings.push({ surface: m[1], reading: m[2], name: !!m[3] });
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
      else if (cur && m[1] === '4' && val) cur.parts = val.split(/\s*[;；]\s*/).map(x => x.trim()).filter(Boolean).slice(0, 8);
      else if (cur && m[1] === '5' && val) cur.lit = val;
      else if (cur && m[1] === '6' && val) { const f = val.split(/\s*[|｜]\s*/); if (f[0]) cur.pattern = { name: f[0], use: f[1] || '', variants: (f[2] || '').split(/\s*[;；]\s*/).filter(Boolean).slice(0, 5), example: f.slice(3).join(' | ') }; }
    }
    res.chunks = res.chunks.filter(c => c.chunk);
    return res;
  }

  // Kotoba Mine 0.42 / Kotoba Manga 1.16: the quick first step, only the translation (same text as KM's AI.quickPrompt)
  function quickPrompt(sentence, before = [], after = []) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `Translate the Japanese TARGET line into natural English.${ctx ? ' The context is only there to get the meaning right; do not translate it.\n\n' + ctx : ''}\n\nReply with exactly one line and nothing else:\nT: the English translation\n\nTARGET: ${sentence}`;
  }
  function parseQuick(text) {
    const src = String(text || '').trim(), m = src.match(/^\s*T\s*[:：]\s*(.+)$/m);
    return (m ? m[1] : src.split('\n')[0] || '').trim();
  }
  return { breakdownPrompt, parseBreakdown, quickPrompt, parseQuick };
})();
