"""Builds extension/data/jmdict.json.gz: a compact JMdict slice for English <-> Japanese matching.
Input: jamdict.db (sqlite, from the jamdict-data package) and optionally a Yomitan JPDB frequency zip.
Usage: python3 build_jmdict.py jamdict.db out.json.gz [jpdb_freq.zip]
Each entry: [kanji[], kana[], rank, senses, jpdbRank (0 = unknown)], rank 1..48 from nfXX (lower = more common), 49 common w/o nf, 99 not common.
Sense: [pos, uk, glosses[]] where pos is one of n, vs, v1, v5k.., vk, vz, vs-i, adj-i, adj-ix, adj-na, adv."""
import sqlite3, sys, json, gzip, re
from collections import defaultdict
db = sqlite3.connect(sys.argv[1])
POS = {
 'noun (common) (futsuumeishi)': 'n', "nouns which may take the genitive case particle 'no'": 'n',
 'noun or participle which takes the aux. verb suru': 'vs', 'Ichidan verb': 'v1', 'Ichidan verb - kureru special class': 'v1',
 'Kuru verb - special class': 'vk', 'Ichidan verb - zuru verb (alternative form of -jiru verbs)': 'vz',
 'suru verb - included': 'vs-i', 'suru verb - special class': 'vs-s',
 'adjective (keiyoushi)': 'adj-i', 'adjective (keiyoushi) - yoi/ii class': 'adj-ix',
 'adjectival nouns or quasi-adjectives (keiyodoshi)': 'adj-na', 'adverb (fukushi)': 'adv', "adverb taking the 'to' particle": 'adv',
 'Godan verb - -aru special class': 'v5aru', 'Godan verb - Iku/Yuku special class': 'v5ik',
 "Godan verb with 'u' ending (special class)": 'v5u', "Godan verb with 'ru' ending (irregular verb)": 'v5r',
}
for k in 'bu gu ku mu nu ru su tsu u'.split():
    POS[f"Godan verb with '{k}' ending"] = 'v5' + {'tsu': 't'}.get(k, k[0])
SKIPMISC = {'archaism', 'obscure term', 'obsolete term', 'proverb', 'yojijukugo', 'rare term', 'vulgar expression or word', 'derogatory', 'idiomatic expression'}
q = lambda s, *a: db.execute(s, a).fetchall()
kanji = defaultdict(list); kprio = {}
for kid, seq, t in q('select id, idseq, text from Kanji'): kanji[seq].append((kid, t))
kp = defaultdict(list)
for kid, t in q('select kid, text from KJP'): kp[kid].append(t)
kana = defaultdict(list)
for kid, seq, t in q('select id, idseq, text from Kana'): kana[seq].append((kid, t))
np_ = defaultdict(list)
for kid, t in q('select kid, text from KNP'): np_[kid].append(t)
senses = defaultdict(list)
for sid, seq in q('select id, idseq from Sense order by id'): senses[seq].append(sid)
pos = defaultdict(list)
for sid, t in q('select sid, text from pos'): pos[sid].append(t)
misc = defaultdict(list)
for sid, t in q('select sid, text from misc'): misc[sid].append(t)
gl = defaultdict(list)
for sid, t in q("select sid, text from SenseGloss where lang='eng' order by rowid"): gl[sid].append(t)
def rank(tags):
    nf = [int(t[2:]) for t in tags if t.startswith('nf')]
    if nf: return min(nf)
    return 49 if any(t in ('news1', 'ichi1', 'spec1', 'spec2', 'gai1') for t in tags) else 99
jpdb = {}
if len(sys.argv) > 3:
    import zipfile
    z = zipfile.ZipFile(sys.argv[3])
    for n in z.namelist():
        if not n.startswith('term_meta_bank'): continue
        for term, kind, d in json.loads(z.read(n)):
            if kind != 'freq' or not isinstance(d, dict): continue
            r = d.get('reading', ''); f = d.get('frequency', d)
            v = f.get('value') if isinstance(f, dict) else f
            kana_rank = '㋕' in str(f.get('displayValue', '')) if isinstance(f, dict) else False
            if not isinstance(v, int): continue
            k = (term, r, kana_rank)
            if k not in jpdb or v < jpdb[k]: jpdb[k] = v
def jrank(kanji_forms, kana_forms):
    best = 0
    cands = [(k, r, False) for k in kanji_forms[:2] for r in kana_forms[:2]] if kanji_forms else [(r, '', False) for r in kana_forms[:2]] + [(r, r, False) for r in kana_forms[:2]] + [(r, '', True) for r in kana_forms[:2]]
    for c in cands:
        v = jpdb.get(c)
        if v and (not best or v < best): best = v
    return best
out = []
for seq in sorted(senses):
    ks = kanji.get(seq, []); ns = kana.get(seq, [])
    tags = [t for kid, _ in ks for t in kp[kid]] + [t for kid, _ in ns for t in np_[kid]]
    r = rank(tags)
    # common forms first
    ks.sort(key=lambda x: rank(kp[x[0]])); ns.sort(key=lambda x: rank(np_[x[0]]))
    cur = []; ss = []
    for sid in senses[seq]:
        if pos[sid]: cur = pos[sid]
        if set(misc[sid]) & SKIPMISC: continue
        codes = [POS[p] for p in cur if p in POS]
        if not codes or not gl[sid]: continue
        # one code per sense: verbs/adj first, then vs, then n/adv
        order = ['v1','v5k','v5g','v5s','v5t','v5n','v5b','v5m','v5r','v5u','v5aru','v5ik','vk','vz','vs-i','vs-s','adj-i','adj-ix','adj-na','vs','adv','n']
        codes.sort(key=order.index)
        uk = 1 if 'word usually written using kana alone' in misc[sid] else 0
        ss.append([' '.join(dict.fromkeys(codes)), uk, gl[sid][:6]])
        if len(ss) >= 4: break
    if not ss: continue
    kf = [t for _, t in ks]; nf_ = [t for _, t in ns]
    out.append([kf, nf_, r, ss, jrank(kf, nf_)])
data = json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode()
with gzip.open(sys.argv[2], 'wb', 9) as f: f.write(data)
print(len(out), 'entries', len(data) // 1024, 'KB raw')
