"""Compares the IPA of words.db with the American dictionary of Kokoro (misaki): every entry but
homographs. Lists the entries whose sounds or main stress differ, the farthest first."""
import collections
import sqlite3
import sys

from misaki import en

from make_clips import ROOT
from phonemes import SYMBOL_SET, differences, stress, to_kokoro

sys.stdout.reconfigure(encoding="utf8")
db = sqlite3.connect(f"file:{(ROOT / 'assets/db/words.db').as_posix()}?mode=ro", uri=True)
rows = db.execute("SELECT word, ipa FROM words ORDER BY freq_rank, id").fetchall()
spellings = collections.Counter(word.lower() for word, _ in rows)
rows = [row for row in rows if spellings[row[0].lower()] == 1]
lexicon = en.Lexicon(british=False)
unknown, odd, found = [], [], []
for word, ipa in rows:
    ours = to_kokoro(ipa)
    if set(ours) - SYMBOL_SET:
        odd.append(word)
    theirs = lexicon.golds.get(word) or lexicon.silvers.get(word)
    if isinstance(theirs, dict):
        theirs = theirs.get("DEFAULT")
    if theirs is None:
        unknown.append(word)
        continue
    apart = differences(ours, theirs)
    moved = "ˈ" in theirs and stress(ours) != stress(theirs)
    found.append((apart, moved, word, ipa, ours, theirs))
print(f"{len(rows)} words; not in the dictionary: {len(unknown)}; symbols the model lacks: {odd}")
print("sounds apart -> words:", sorted(collections.Counter(item[0] for item in found).items()))
print("another main stress:", sum(item[1] for item in found))
limit = int(sys.argv[1]) if len(sys.argv) > 1 else 40
for apart, moved, word, ipa, ours, theirs in sorted(found, key=lambda x: (-(x[0] + x[1]) / len(x[4]), x[2]))[:limit]:
    print(f"{word}\t{ipa}\t{ours}\t{theirs}\t{apart}{' stress' if moved else ''}")
