#!/usr/bin/env python3
"""Build the English -> katakana dictionary shipped with the extension.

Sources:
  * overrides.tsv   hand-curated loanword spellings (always win)
  * cmudict.dict    CMU Pronouncing Dictionary, converted with phonetic rules

Output: ../extension/data/katakana.tsv  ("word<TAB>katakana" per line)

Usage: python3 build_dict.py            # build
       python3 build_dict.py word ...   # print conversions for testing
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "extension", "data", "katakana.tsv")

VOWELS = {"AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"}

# consonant -> kana for vowel columns a, i, u, e, o, and the bare (no vowel) form
ROWS = {
    "B":  ("バ", "ビ", "ブ", "ベ", "ボ", "ブ"),
    "CH": ("チャ", "チ", "チュ", "チェ", "チョ", "チ"),
    "D":  ("ダ", "ディ", "ドゥ", "デ", "ド", "ド"),
    "DH": ("ザ", "ジ", "ズ", "ゼ", "ゾ", "ズ"),
    "F":  ("ファ", "フィ", "フ", "フェ", "フォ", "フ"),
    "G":  ("ガ", "ギ", "グ", "ゲ", "ゴ", "グ"),
    "HH": ("ハ", "ヒ", "フ", "ヘ", "ホ", ""),
    "JH": ("ジャ", "ジ", "ジュ", "ジェ", "ジョ", "ジ"),
    "K":  ("カ", "キ", "ク", "ケ", "コ", "ク"),
    "L":  ("ラ", "リ", "ル", "レ", "ロ", "ル"),
    "M":  ("マ", "ミ", "ム", "メ", "モ", "ム"),
    "N":  ("ナ", "ニ", "ヌ", "ネ", "ノ", "ン"),
    "NG": ("ガ", "ギ", "グ", "ゲ", "ゴ", "ング"),
    "P":  ("パ", "ピ", "プ", "ペ", "ポ", "プ"),
    "R":  ("ラ", "リ", "ル", "レ", "ロ", "ル"),
    "S":  ("サ", "シ", "ス", "セ", "ソ", "ス"),
    "SH": ("シャ", "シ", "シュ", "シェ", "ショ", "シュ"),
    "T":  ("タ", "ティ", "トゥ", "テ", "ト", "ト"),
    "TH": ("サ", "シ", "ス", "セ", "ソ", "ス"),
    "V":  ("バ", "ビ", "ブ", "ベ", "ボ", "ブ"),
    "W":  ("ワ", "ウィ", "ウ", "ウェ", "ウォ", "ウ"),
    "Y":  ("ヤ", "イ", "ユ", "イェ", "ヨ", "イ"),
    "Z":  ("ザ", "ジ", "ズ", "ゼ", "ゾ", "ズ"),
    "ZH": ("ジャ", "ジ", "ジュ", "ジェ", "ジョ", "ジュ"),
}
BARE_VOWEL = ("ア", "イ", "ウ", "エ", "オ")
COL = {"a": 0, "i": 1, "u": 2, "e": 3, "o": 4}
SMALL_Y = {"a": "ャ", "u": "ュ", "o": "ョ", "e": "ェ"}
# final kana + "ing": ゲット -> ゲッティング, メイク -> メイキング
ING_JOIN = {"ト": "ティ", "ク": "キ", "グ": "ギ", "ド": "ディ", "プ": "ピ", "ブ": "ビ", "ム": "ミ",
            "ル": "リ", "ス": "シ", "ズ": "ジ", "フ": "フィ", "チ": "チ", "ュ": "", "ツ": "ティ", "ン": "ンニ"}
STOPS_FOR_SOKUON = {"P", "T", "K", "CH", "D", "G", "JH", "SH"}
SHORT_VOWELS = {"AE", "EH", "IH", "AA", "AH", "UH", "AO"}


def spelling_vowels(word):
    """Vowel letter groups of the spelling, in order (rough alignment aid)."""
    w = word.lower()
    groups = [m.group(0) for m in re.finditer(r"[aeiou]+|(?<=[^aeiou])y(?![aeiou])", w)]
    if len(groups) > 1 and w.endswith("e") and not w.endswith(("ee", "ie", "ye", "le")) and groups[-1] == "e":
        groups = groups[:-1]  # silent final e
    return groups


def vowel_kana(ph, stress, spell, nxt):
    """Return (column letter(s), long flag) for a vowel phoneme."""
    s = spell or ""
    if ph == "AA":
        return ("o" if s.startswith("o") else "a"), False
    if ph == "AE":
        return "a", False
    if ph == "AH":
        if stress == "0" and s:
            if s.startswith("io") or s.startswith("eo"):
                return "o", False
            if s[0] == "u" and nxt == "L":
                return "u", False  # beautiful -> ビューティフル
            if s[0] in "aiu" and s[0] != "u":
                return s[0], False
            if s[0] == "o":
                return "o", False
            if s[0] == "e":
                return "e", False
        if s.startswith("o") and stress != "0":
            return "a", False
        return "a", False
    if ph == "AO":
        if s.startswith(("au", "aw", "al", "a", "ou", "oa")) or nxt in (None, "R", "L"):
            return "o", True  # talk -> トーク, thought -> ソート
        return "o", False  # dog -> ドッグ
    if ph == "AW":
        return "a+u", False
    if ph == "AY":
        return "a+i", False
    if ph == "EH":
        return "e", False
    if ph == "ER":
        if stress == "0" and s.startswith("o") and nxt is not None:
            return "o", True  # information -> インフォメーション
        return "a", True
    if ph == "EY":
        if nxt is None or nxt == "K":
            return "e+i", False  # day -> デイ, make -> メイク
        return "e", True
    if ph == "IH":
        if stress == "0" and s.startswith("e"):
            return "e", False
        return "i", False
    if ph == "IY":
        return "i", (stress != "0" or nxt is None)
    if ph == "OW":
        return "o", True
    if ph == "OY":
        return "o+i", False
    if ph == "UH":
        return "u", False
    if ph == "UW":
        return "u", True
    return "a", False


def syl(cons, col, after_cons=False):
    """Kana for consonant (or None) + vowel column."""
    i = COL[col]
    if cons is None:
        return BARE_VOWEL[i]
    if cons == "W" and after_cons:  # queen -> クイーン, quality -> クオリティ
        return {"a": "ア", "i": "イ", "u": "ウ", "e": "エ", "o": "オ"}[col]
    return ROWS[cons][i]


def convert(word, phones):
    phones = [p for p in phones]
    seq = []  # list of (phoneme, stress)
    for p in phones:
        m = re.match(r"([A-Z]+)([012]?)$", p)
        seq.append((m.group(1), m.group(2)))
    fixed = []
    for k, (p_, st_) in enumerate(seq):
        if p_ == "ER" and k + 1 < len(seq) and seq[k + 1][0] in VOWELS:
            fixed += [("AH", st_), ("R", "")]  # around -> アラウンド, every -> エバリー
        else:
            fixed.append((p_, st_))
    seq = fixed
    spell = spelling_vowels(word)
    lw = word.lower()
    # table -> テーブル, apple -> アップル: drop the schwa of a syllabic -le
    if re.search(r"[^aeiou]le$", lw) and len(seq) >= 3 and seq[-2] == ("AH", "0") and seq[-1][0] == "L":
        seq = seq[:-2] + [seq[-1]]
        if spell and spell[-1] == "e":
            spell = spell[:-1]
    nvow = sum(1 for p, _ in seq if p in VOWELS)
    use_spell = len(spell) == nvow
    vi = 0
    out = []
    i = 0
    n = len(seq)

    def is_vowel(k):
        return 0 <= k < n and seq[k][0] in VOWELS

    def ph(k):
        return seq[k][0] if 0 <= k < n else None

    while i < n:
        p, st = seq[i]
        if p in VOWELS:
            # bare vowel (no onset consonant)
            col, long_ = vowel_kana(p, st, spell[vi] if use_spell else None, ph(i + 1))
            vi += 1
            parts = col.split("+")
            out.append(BARE_VOWEL[COL[parts[0]]])
            for extra in parts[1:]:
                out.append(BARE_VOWEL[COL[extra]])
            i += 1
            i = _coda(seq, i, n, p, st, long_, out, word)
            continue

        # consonant
        prev_cons = i > 0 and not is_vowel(i - 1)
        # palatal: C + Y + vowel
        if p not in ("Y", "W") and ph(i + 1) == "Y" and is_vowel(i + 2):
            vp, vst = seq[i + 2]
            col, long_ = vowel_kana(vp, vst, spell[vi] if use_spell else None, ph(i + 3))
            vi += 1
            c0 = col.split("+")[0]
            base = ROWS[p][1]
            if c0 == "i":
                out.append(base)
            else:
                out.append(base[0] + SMALL_Y.get(c0, "ュ"))
            for extra in col.split("+")[1:]:
                out.append(BARE_VOWEL[COL[extra]])
            i += 3
            i = _coda(seq, i, n, vp, vst, long_, out, word)
            continue
        if is_vowel(i + 1):
            vp, vst = seq[i + 1]
            col, long_ = vowel_kana(vp, vst, spell[vi] if use_spell else None, ph(i + 2))
            vi += 1
            parts = col.split("+")
            c0 = parts[0]
            if p == "NG":
                out.append("ン")
            sp = (spell[vi - 1] if use_spell else "") or ""
            if vp == "UW" and p in ("N", "T", "D") and (sp.startswith(("e", "u")) and not sp.startswith("ui")):
                out.append({"N": "ニュ", "T": "チュ", "D": "デュ"}[p])
                for extra in parts[1:]:
                    out.append(BARE_VOWEL[COL[extra]])
                i += 2
                i = _coda(seq, i, n, vp, vst, long_, out, word)
                continue
            if p in ("K", "G") and vp == "AE" and vst == "1":
                out.append(ROWS[p][1] + "ャ")
            elif p == "Y" and c0 in ("i",):
                out.append("イ")
            else:
                out.append(syl(p, c0, after_cons=prev_cons))
            for extra in parts[1:]:
                out.append(BARE_VOWEL[COL[extra]])
            i += 2
            i = _coda(seq, i, n, vp, vst, long_, out, word)
            continue
        # consonant with no following vowel
        nx = ph(i + 1)
        if p == "T" and nx in ("S", "W"):
            if nx == "S":
                out.append("ツ"); i += 2; continue
            out.append("ツ"); i += 1; continue
        if p == "T" and nx == "S":
            out.append("ツ"); i += 2; continue
        if p == "D" and nx == "Z":
            out.append("ズ"); i += 2; continue
        if p == "M" and nx in ("B", "P"):
            out.append("ン"); i += 1; continue
        if p == "NG" and nx in ("K", "G"):
            out.append("ン"); i += 1; continue
        if p == "HH":
            i += 1; continue
        out.append(ROWS[p][5])
        i += 1
    s = "".join(out)
    s = re.sub("ー+", "ー", s)
    return s


def _coda(seq, i, n, vp, vst, long_, out, word):
    """Handle what follows a vowel: R-colouring, length mark, sokuon (ッ)."""
    nxt = seq[i][0] if i < n else None
    after = seq[i + 1][0] if i + 1 < n else None
    after_is_vowel = after in VOWELS if after else False
    if nxt == "R" and not after_is_vowel and vp != "ER":
        # car -> カー, care -> ケア, tour -> ツアー
        if vp in ("EH", "IH", "UH", "AY", "AW", "IY", "UW", "EY"):
            out.append("ア")
            if vp in ("IH", "IY", "UH", "UW", "AY", "AW"):
                out.append("ー")
        else:
            out.append("ー")
        return i + 1
    if long_:
        out.append("ー")
        return i
    if (vp in SHORT_VOWELS and vst == "1" and nxt in STOPS_FOR_SOKUON):
        rest = [p for p, _ in seq[i + 1:]]
        next_is_vowel = bool(rest) and rest[0] in VOWELS
        word_end = not rest or rest in (["S"], ["Z"]) or (rest == ["L"] and word.lower().endswith("le"))
        if word_end:
            out.append("ッ")
        elif next_is_vowel and nxt == "P" and "pp" in word.lower():
            out.append("ッ")
    elif vp in SHORT_VOWELS and nxt in ("T", "K", "P", "SH", "CH") and i == n - 1:
        out.append("ッ")  # ticket -> チケット, english -> イングリッシュ
    return i


def load_cmu(path):
    d = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.split("#")[0].strip()
            if not line:
                continue
            parts = line.split()
            w = parts[0]
            if "(" in w:
                continue  # alternate pronunciation; keep the first
            d[w] = parts[1:]
    return d


def load_overrides(path):
    d = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            w, k = line.split("\t")
            d[w.lower()] = k
    return d


def main():
    cmu = load_cmu(os.path.join(HERE, "cmudict.dict"))
    ov = load_overrides(os.path.join(HERE, "overrides.tsv"))
    if len(sys.argv) > 1:
        for w in sys.argv[1:]:
            w = w.lower()
            rule = convert(w, cmu[w]) if w in cmu else "-"
            print(f"{w:15} {ov.get(w, ''):12} {rule:15} {' '.join(cmu.get(w, []))}")
        return
    result = {}
    for w, phones in cmu.items():
        if not re.fullmatch(r"[a-z]+(?:'[a-z]+)?", w):
            continue
        try:
            result[w] = convert(w, phones)
        except Exception as e:  # pragma: no cover
            print("skip", w, e, file=sys.stderr)
    # looking -> ルック+イング, getting -> ゲット+イング
    for w in list(result):
        if w.endswith("ing") and len(w) > 5:
            b = w[:-3]
            cands = (b, b + "e") if b.endswith("ng") else (b + "e", b)
            cands += (b[:-1] if len(b) > 2 and b[-1] == b[-2] else None,)
            for stem in cands:
                if stem and stem in cmu and len(stem) > 1 and cmu[stem][-1] != "AH0":
                    k = ov.get(stem) or convert(stem, cmu[stem])
                    if k and k[-1] in ING_JOIN:
                        result[w] = k[:-1] + ING_JOIN[k[-1]] + "ング"
                    else:
                        result[w] = k + "イング"
                    break
    # played -> プレイド, watched -> ウォッチト, added -> アデッド
    for w in list(result):
        if w.endswith("ed") and len(w) > 4 and w in cmu:
            b = w[:-2]
            for stem in (b + "e", b, b[:-1] if len(b) > 2 and b[-1] == b[-2] else None,
                         b[:-1] + "y" if b.endswith("i") else None):
                if stem and stem in cmu and len(stem) > 1 and cmu[stem][-1] != "AH0" and stem != w:
                    k = ov.get(stem) or convert(stem, cmu[stem])
                    last = cmu[stem][-1]
                    if last in ("T", "D") and k[-1] in "トド":
                        result[w] = k[:-1] + ("テッド" if last == "T" else "デッド")
                    elif last in ("P", "K", "F", "S", "SH", "CH", "TH"):
                        result[w] = k + "ト"
                    else:
                        result[w] = k + "ド"
                    break
    result.update(ov)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        for w in sorted(result):
            f.write(f"{w}\t{result[w]}\n")
    print(f"wrote {len(result)} words ({len(ov)} overrides) to {OUT}")


if __name__ == "__main__":
    main()
