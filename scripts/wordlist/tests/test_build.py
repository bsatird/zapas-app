import json
import sqlite3

import pytest

from steps import build

META = {"built_at": "2026-12-13", "source_attribution": "x"}


def row(word_id, word, translation="t"):
    return {"id": word_id, "word": word, "ipa": "/a/", "pos": "noun", "level": "A1",
            "translation": translation, "translation_alt": "", "register": "none", "example_en": word,
            "example_uk": "п", "freq_rank": word_id}


def read_words(directory):
    con = sqlite3.connect(directory / "words.db")
    words = con.execute("SELECT id, word FROM words ORDER BY id").fetchall()
    version = con.execute("SELECT value FROM meta WHERE key = 'content_version'").fetchone()[0]
    con.close()
    return words, version


def test_content_version_follows_content():
    a = build.content_version([row(1, "house")])
    assert a.startswith(build.CONTENT_VERSION + "+")
    assert a == build.content_version([row(1, "house")])
    assert a != build.content_version([row(1, "house", "інший")])


def test_write_assets_writes_db_and_matching_manifest(tmp_path):
    build.write_assets([row(1, "house"), row(2, "cat")], META, tmp_path)
    words, version = read_words(tmp_path)
    assert words == [(1, "house"), (2, "cat")]
    manifest = json.loads((tmp_path / "words.manifest.json").read_text(encoding="utf-8"))
    assert manifest == {"content_version": version, "word_count": 2}


@pytest.mark.parametrize("rows", [
    [row(2, "house"), row(1, "cat")],   # ids swapped: registry regenerated
    [row(7, "house"), row(2, "cat")],   # a surviving word moved to another id
    [row(1, "dog"), row(3, "house")],   # id reused while its old word still exists
])
def test_write_assets_refuses_to_move_ids(tmp_path, rows):
    build.write_assets([row(1, "house"), row(2, "cat")], META, tmp_path)
    before = (tmp_path / "words.db").read_bytes()
    with pytest.raises(ValueError, match="ids.csv"):
        build.write_assets(rows, META, tmp_path)
    assert (tmp_path / "words.db").read_bytes() == before


def test_write_assets_allows_removal_rename_and_new_words(tmp_path):
    build.write_assets([row(1, "house"), row(2, "cat")], META, tmp_path)
    build.write_assets([row(1, "home"), row(3, "dog")], META, tmp_path)
    assert read_words(tmp_path)[0] == [(1, "home"), (3, "dog")]


def test_check_frozen_requires_every_pilot_pair():
    build.check_frozen({1: "house", 2: "cat"}, {1: "house", 2: "cat", 3: "dog"})
    for current in ({1: "house"}, {1: "home", 2: "cat"}, {1: "cat", 2: "house"}):
        with pytest.raises(ValueError, match="frozen"):
            build.check_frozen({1: "house", 2: "cat"}, current)


def test_bundled_database_keeps_every_frozen_pilot_id():
    # Real files: the pilot snapshot (300 pairs) must be in the bundled words.db unchanged.
    frozen = build.read_frozen()
    assert len(frozen) == 300
    bundled = build.read_ids(build.ASSETS_DB / "words.db")
    assert {i: bundled.get(i, "").casefold() for i in frozen} == frozen  # June is shown capitalised


def test_id_checks_ignore_case():
    build.check_stable_ids({30: "june"}, {30: "June"})
    build.check_frozen({30: "june"}, {30: "June"})
    with pytest.raises(ValueError):
        build.check_stable_ids({30: "june"}, {31: "June"})


def test_schema_has_register_with_allowed_values(tmp_path):
    rows = [{**row(1, "kid", "дитина"), "register": "colloq"}, row(2, "cat")]
    build.write_assets(rows, META, tmp_path)
    con = sqlite3.connect(tmp_path / "words.db")
    assert con.execute("SELECT id, translation, register FROM words ORDER BY id").fetchall() == [
        (1, "дитина", "colloq"), (2, "t", "none"),
    ]
    with pytest.raises(sqlite3.IntegrityError):
        con.execute("INSERT INTO words (id, word, ipa, pos, level, translation, example_en, example_uk, "
                    "freq_rank, register) VALUES (3, 'x', '/x/', 'noun', 'A1', 'т', 'X.', 'Х.', 3, 'slang')")
    con.close()


def test_content_version_is_stage_10b_and_follows_register():
    assert build.CONTENT_VERSION.startswith("0.5.0")
    plain = build.content_version([row(1, "kid", "дитина")])
    assert plain != build.content_version([{**row(1, "kid", "дитина"), "register": "colloq"}])
