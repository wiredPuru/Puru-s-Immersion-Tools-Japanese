#!/usr/bin/env python3
"""Tests for cloze_vs_word_audio.py against a fake AnkiConnect.  python3 tools/anki-audit/test_cloze_vs_word_audio.py"""
import json, os, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cloze_vs_word_audio as A

CLOZE, AUDIO = 'Kotoba Mine::Sentence Cloze', 'Kotoba Mine::Word Audio'


def note(nid, model, deck, **fields):
    return {'noteId': nid, 'modelName': model, 'deck': deck, 'tags': [], 'cards': [nid * 10],
            'fields': {k: {'value': v, 'order': i} for i, (k, v) in enumerate(fields.items())}}


NOTES = [
    # Word Audio (source of truth)
    note(1, 'Kotoba Mine Word Listening', AUDIO, Word='生む', Reading='うむ'),
    note(2, 'Kotoba Mine Word Listening', AUDIO, Word='<b>食べる</b>', Reading='たべる'),
    note(3, 'Kotoba Mine Word Listening', AUDIO, Word='向く', Reading='むく'),
    # Sentence Cloze
    note(11, 'Kotoba Mine', CLOZE, Text='子を{{c1::生んでない}}', Word='生む', Reading='うむ', Sentence='子を生んでない'),
    note(12, 'Kotoba Mine', CLOZE, Text='{{c1::食べる}}よ', Word='食べる ', Reading='たべる', Sentence='食べるよ'),
    note(13, 'Kotoba Mine', CLOZE, Text='{{c1::走った}}', Word='走る', Reading='はしる', Sentence='走った'),      # orphan
    note(14, 'Kotoba Mine', CLOZE, Text='{{c1::向う}}', Word='向う', Reading='むく', Sentence='向うよ'),        # orphan, same reading
    note(15, 'Other Cloze', CLOZE, Text='{{c1::猫[ねこ]}}がいる', Sentence=''),                                 # orphan via cloze text
    note(16, 'Other Cloze', CLOZE, Text='no cloze here'),                                                   # no word
    note(17, 'Kotoba Mine', 'Kotoba Mine::Listening Cloze', Text='{{c1::泳ぐ}}', Word='泳ぐ'),                # other deck: ignored
]
STATE = {'deleted': [], 'tagged': [], 'suspended': []}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        act, p = req['action'], req.get('params', {})
        live = [n for n in NOTES if n['noteId'] not in STATE['deleted']]
        if act == 'version': res = 6
        elif act == 'deckNames': res = sorted({n['deck'] for n in NOTES} | {'Default', 'Kotoba Mine'})
        elif act == 'findNotes':
            deck = p['query'].strip('"')[5:]
            res = [n['noteId'] for n in live if n['deck'] == deck or n['deck'].startswith(deck + '::')]
        elif act == 'notesInfo': res = [{k: v for k, v in n.items() if k != 'deck'} for n in live if n['noteId'] in p['notes']]
        elif act == 'deleteNotes': STATE['deleted'] += p['notes']; res = None
        elif act == 'addTags': STATE['tagged'] += p['notes']; res = None
        elif act == 'suspend': STATE['suspended'] += p['cards']; res = True
        else: res = None
        body = json.dumps({'result': res, 'error': None if act in ('version', 'deckNames', 'findNotes', 'notesInfo', 'deleteNotes', 'addTags', 'suspend') else 'unsupported'}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(body)


def main():
    srv = HTTPServer(('127.0.0.1', 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_port}'
    out = tempfile.mkdtemp()
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + m), c)[1]
    good = True

    r = A.main(['--url', url, '--out', out])
    good &= ok(r['clozeDeck'] == CLOZE and r['audioDeck'] == AUDIO, 'finds both decks by name')
    good &= ok(sorted(o['noteId'] for o in r['orphans']) == [13, 14, 15], f'orphans 13,14,15 (got {[o["noteId"] for o in r["orphans"]]})')
    good &= ok([o['noteId'] for o in r['noWord']] == [16], 'note with no word is listed apart')
    o14 = next(o for o in r['orphans'] if o['noteId'] == 14)
    good &= ok(o14.get('sameReadingInWordAudio') == ['向く'], 'same-reading hint 向う → 向く')
    good &= ok(next(o for o in r['orphans'] if o['noteId'] == 15)['word'] == '猫', 'word taken from cloze, furigana stripped')
    good &= ok(not STATE['deleted'] and not STATE['tagged'] and 'backup' not in r, 'report changes nothing')
    good &= ok(os.path.exists(r['report']) and '走る' in open(r['report'], encoding='utf-8').read(), 'markdown report written')

    r = A.main(['--url', url, '--out', out, '--action', 'tag'])
    good &= ok(sorted(STATE['tagged']) == [13, 14, 15] and os.path.exists(r['backup']), 'tag: orphans tagged, backup written')
    r = A.main(['--url', url, '--out', out, '--action', 'suspend'])
    good &= ok(sorted(STATE['suspended']) == [130, 140, 150], 'suspend: orphan cards suspended')
    r = A.main(['--url', url, '--out', out, '--action', 'delete'])
    bk = json.load(open(r['backup'], encoding='utf-8'))
    good &= ok(sorted(STATE['deleted']) == [13, 14, 15] and len(bk) == 3, 'delete: only orphans deleted, 3 notes backed up first')
    r = A.main(['--url', url, '--out', out])
    good &= ok(r['orphans'] == [], 'after delete: clean')

    try:
        A.main(['--url', url, '--out', out, '--cloze-deck', 'Nope'])
        good &= ok(False, 'unknown deck stops')
    except SystemExit:
        good &= ok(True, 'unknown deck stops')
    srv.shutdown()
    print('ALL PASS' if good else 'SOME FAILED')
    sys.exit(0 if good else 1)


if __name__ == '__main__':
    main()
