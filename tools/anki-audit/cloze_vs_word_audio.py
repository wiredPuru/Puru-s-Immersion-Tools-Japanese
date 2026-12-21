#!/usr/bin/env python3
"""Anki audit: Sentence Cloze vs Word Audio.

The Word Audio deck is the source of truth. Every note in the Sentence Cloze deck
must have its word in the Word Audio deck; a cloze note whose word isn't there is an
"orphan". Talks to AnkiConnect (Anki must be open). Python 3 standard library only.

  python3 cloze_vs_word_audio.py                    report only (changes nothing)
  python3 cloze_vs_word_audio.py --action tag       tag orphans audit::no-word-audio
  python3 cloze_vs_word_audio.py --action suspend   suspend orphan cards
  python3 cloze_vs_word_audio.py --action delete    delete orphan notes (backup first)

Options: --cloze-deck / --audio-deck (default: the deck named "...Sentence Cloze" /
"...Word Audio"), --url (default http://127.0.0.1:8765), --out DIR (report + backup,
default ~/Desktop), --json (print the result as JSON).
"""
import argparse, datetime, html, json, os, re, sys, unicodedata, urllib.request

TAG = 'audit::no-word-audio'
WORD_FIELDS = ['Word', 'Expression', 'Vocab', 'Vocabulary', 'Target Word', 'TargetWord', 'Key', 'Front']
READING_FIELDS = ['Reading', 'Kana', 'Furigana', 'WordReading']
SENTENCE_FIELDS = ['Sentence', 'Text', 'Expression']
CLOZE_RE = re.compile(r'\{\{c\d+::(.*?)(?:::[^{}]*?)?\}\}', re.S)


def invoke(url, action, **params):
    req = urllib.request.Request(url, json.dumps({'action': action, 'version': 6, 'params': params}).encode(),
                                 {'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        res = json.load(r)
    if res.get('error'):
        raise RuntimeError(f'AnkiConnect {action}: {res["error"]}')
    return res['result']


def plain(v):
    """Field HTML -> plain text: no tags, no <rt> furigana, no Anki 漢字[かんじ] brackets."""
    v = str(v or '')
    v = re.sub(r'<rt>.*?</rt>|<rp>.*?</rp>', '', v, flags=re.S)
    v = re.sub(r'\[sound:[^\]]*\]', '', v)
    v = re.sub(r'<[^>]+>', '', v)
    v = html.unescape(v)
    v = re.sub(r' ?([^ \[\]]+)\[[^\]]*\]', r'\1', v)  # Anki furigana syntax
    return v


def norm(v):
    v = unicodedata.normalize('NFKC', plain(CLOZE_RE.sub(r'\1', str(v or ''))))
    return re.sub(r'\s+', '', v).strip('。、！？!?.,「」『』()（）')


def field(note, names):
    f = note.get('fields', {})
    for n in names:
        if n in f and plain(f[n]['value']).strip():
            return f[n]['value']
    return ''


def word_of(note):
    w = field(note, WORD_FIELDS)
    if not w:  # cloze note with no Word field: the hidden part is the word
        m = CLOZE_RE.search(field(note, ['Text']) or '')
        w = m.group(1) if m else ''
    return norm(w)


def find_deck(decks, suffix, given):
    if given:
        if given not in decks:
            sys.exit(f'No deck called "{given}". Decks: {", ".join(sorted(decks))}')
        return given
    hits = [d for d in decks if d.lower().split('::')[-1] == suffix.lower()]
    if len(hits) != 1:
        sys.exit(f'Found {len(hits)} decks named "{suffix}" ({", ".join(hits) or "none"}). '
                 f'Pick one with --{"cloze" if "cloze" in suffix.lower() else "audio"}-deck.')
    return hits[0]


def notes_in(url, deck):
    ids = invoke(url, 'findNotes', query=f'"deck:{deck}"')
    out = []
    for i in range(0, len(ids), 500):
        out += invoke(url, 'notesInfo', notes=ids[i:i + 500])
    return out


def audit(url, cloze_deck=None, audio_deck=None):
    decks = invoke(url, 'deckNames')
    cloze_deck = find_deck(decks, 'Sentence Cloze', cloze_deck)
    audio_deck = find_deck(decks, 'Word Audio', audio_deck)
    cloze, audio = notes_in(url, cloze_deck), notes_in(url, audio_deck)
    words = {word_of(n) for n in audio} - {''}
    readings = {}
    for n in audio:
        r = norm(field(n, READING_FIELDS))
        if r:
            readings.setdefault(r, set()).add(word_of(n))
    orphans, no_word = [], []
    for n in cloze:
        w = word_of(n)
        row = {'noteId': n['noteId'], 'word': w, 'reading': norm(field(n, READING_FIELDS)),
               'sentence': plain(CLOZE_RE.sub(r'\1', field(n, SENTENCE_FIELDS)))[:80].strip(),
               'model': n.get('modelName'), 'cards': n.get('cards', [])}
        if not w:
            no_word.append(row)
        elif w not in words:
            same = sorted(readings.get(row['reading'], set()) - {''}) if row['reading'] else []
            if same:
                row['sameReadingInWordAudio'] = same
            orphans.append(row)
    return {'clozeDeck': cloze_deck, 'audioDeck': audio_deck, 'clozeNotes': len(cloze),
            'wordAudioNotes': len(audio), 'orphans': orphans, 'noWord': no_word}


def report_md(r, action, stamp):
    L = [f'# Anki audit: Sentence Cloze vs Word Audio ({stamp})', '',
         f'Source of truth: **{r["audioDeck"]}** ({r["wordAudioNotes"]} notes). '
         f'Checked: **{r["clozeDeck"]}** ({r["clozeNotes"]} notes).', '',
         f'**{len(r["orphans"])}** cloze notes have a word that is not in Word Audio. Action: {action}.', '']
    if r['orphans']:
        L += ['| Word | Reading | Sentence | Note id | Same reading in Word Audio |', '|---|---|---|---|---|']
        for o in r['orphans']:
            L.append(f'| {o["word"]} | {o["reading"]} | {o["sentence"].replace("|", "/")} | {o["noteId"]} | '
                     f'{", ".join(o.get("sameReadingInWordAudio", []))} |')
    if r['noWord']:
        L += ['', f'{len(r["noWord"])} cloze notes have no word to check (left alone):', '']
        L += [f'- {o["noteId"]}: {o["sentence"]}' for o in r['noWord']]
    return '\n'.join(L) + '\n'


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--url', default='http://127.0.0.1:8765')
    p.add_argument('--cloze-deck'); p.add_argument('--audio-deck')
    p.add_argument('--action', choices=['report', 'tag', 'suspend', 'delete'], default='report')
    p.add_argument('--out', default=os.path.expanduser('~/Desktop'))
    p.add_argument('--json', action='store_true')
    a = p.parse_args(argv)
    try:
        invoke(a.url, 'version')
    except Exception as e:
        sys.exit(f'Cannot reach AnkiConnect at {a.url}: open Anki (with AnkiConnect installed). ({e})')
    r = audit(a.url, a.cloze_deck, a.audio_deck)
    stamp = datetime.datetime.now().strftime('%Y-%m-%d-%H%M')
    os.makedirs(a.out, exist_ok=True)
    ids = [o['noteId'] for o in r['orphans']]
    cards = [c for o in r['orphans'] for c in o['cards']]
    if ids and a.action != 'report':
        backup = os.path.join(a.out, f'anki-audit-backup-{stamp}.json')
        with open(backup, 'w', encoding='utf-8') as f:
            json.dump(invoke(a.url, 'notesInfo', notes=ids), f, ensure_ascii=False, indent=1)
        r['backup'] = backup
        if a.action == 'tag':
            invoke(a.url, 'addTags', notes=ids, tags=TAG)
        elif a.action == 'suspend':
            invoke(a.url, 'suspend', cards=cards)
        elif a.action == 'delete':
            invoke(a.url, 'deleteNotes', notes=ids)
    r['action'] = a.action
    path = os.path.join(a.out, f'anki-audit-cloze-vs-word-audio-{stamp}.md')
    with open(path, 'w', encoding='utf-8') as f:
        f.write(report_md(r, a.action, stamp))
    r['report'] = path
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=1))
    else:
        print(f'{r["clozeDeck"]}: {r["clozeNotes"]} notes. {r["audioDeck"]}: {r["wordAudioNotes"]} notes.')
        print(f'{len(r["orphans"])} cloze notes not in Word Audio ({a.action}). '
              f'{len(r["noWord"])} without a word. Report: {path}' + (f' Backup: {r["backup"]}' if 'backup' in r else ''))
        for o in r['orphans']:
            extra = f'  (Word Audio has same reading: {", ".join(o["sameReadingInWordAudio"])})' if o.get('sameReadingInWordAudio') else ''
            print(f'  {o["word"]}【{o["reading"]}】 {o["sentence"]}  nid:{o["noteId"]}{extra}')
    return r


if __name__ == '__main__':
    main()
