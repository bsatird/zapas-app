import pytest

import export_full


def entry(word, translation, batch="batch_17"):
    return {"word": word, "pos": "noun", "level": "A1", "ipa": "/x/", "translation": translation,
            "translation_alt": "", "example_en": f"This is a {word} here.", "example_uk": f"Тут {translation}.",
            "batch": batch}


def test_full_rows_sorted_by_id_with_flags():
    entries = [entry("big", "великий"), entry("large", "великий"), entry("cat", "кіт")]
    rows = export_full.full_rows(entries, {"big": 3, "large": 1, "cat": 2}, {"cat": "C1"})
    assert [r["word"] for r in rows] == ["large", "cat", "big"]
    assert list(rows[0]) == export_full.FIELDS
    assert "same translation as big" in rows[0]["flags"]
    assert rows[1]["flags"] == "level C1 -> A1"
    assert rows[1]["batch"] == "batch_17"


def test_full_rows_needs_every_id():
    with pytest.raises(ValueError):
        export_full.full_rows([entry("cat", "кіт")], {}, {})
