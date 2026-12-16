"""Homographs said differently by part of speech (stage 10b): a twin entry with the key word#pos."""
import pytest

from steps import build, ids
from steps.common import entry_key, key_pos, read_homographs, spelling, twin_key
from steps.sample import with_twins
from steps.validate import apply_overrides, assign_batches, check_entry, normalize, validate

RECORD = {
    "word": "record", "pos": "verb", "level": "A2", "ipa": "/rɪˈkɔːd/",
    "translation": "записувати", "translation_alt": "",
    "example_en": "We recorded a new song.", "example_uk": "Ми записали нову пісню.",
}
TWIN = {**RECORD, "key": "record#noun", "pos": "noun", "ipa": "/ˈrekɔːd/", "translation": "запис",
        "example_en": "She keeps a record of every trip.", "example_uk": "Вона веде запис кожної поїздки."}


def forms(word):
    return {word, word + "s", word + "ed"}


def test_keys():
    assert twin_key("record", "noun") == "record#noun"
    assert (spelling("record#noun"), key_pos("record#noun")) == ("record", "noun")
    assert (spelling("record"), key_pos("record")) == ("record", None)
    assert entry_key(RECORD) == "record" and entry_key(TWIN) == "record#noun"


def test_read_homographs(tmp_path):
    path = tmp_path / "homographs.csv"
    path.write_text("word,pos,note\nrecord,noun,\nlive,adjective,/laɪv/\n", encoding="utf-8")
    assert read_homographs(path) == {"record": ["record#noun"], "live": ["live#adjective"]}
    path.write_text("word,pos,note\nrecord,thing,\n", encoding="utf-8")
    with pytest.raises(ValueError, match="pos"):
        read_homographs(path)
    path.write_text("word,pos,note\nrecord,noun,\nrecord,noun,\n", encoding="utf-8")
    with pytest.raises(ValueError, match="twice"):
        read_homographs(path)


def test_twin_passes_and_its_key_must_match():
    assert check_entry(normalize(TWIN), forms) == []
    assert any("but pos" in e for e in check_entry(normalize({**TWIN, "pos": "verb"}), forms))
    assert any("is not the key" in e for e in check_entry(normalize({**TWIN, "key": "lead#noun"}), forms))


def test_validate_tells_entries_apart_by_key():
    main, twin = {**normalize(RECORD), "batch": "batch_21"}, {**normalize(TWIN), "batch": "batch_21"}
    errors, missing = validate([main, twin], ["record", "record#noun", "live"], forms)
    assert errors == [] and missing == ["live"]
    errors, _ = validate([main, {**twin, "key": "record#verb", "pos": "verb"}], ["record", "record#verb"], forms)
    assert any("a second 'record' with pos 'verb'" in e for e in errors)
    errors, _ = validate([main, twin], ["record"], forms)
    assert "record#noun: not in sample" in errors


def test_overrides_address_a_twin_by_its_key():
    main, twin = normalize(RECORD), normalize(TWIN)
    apply_overrides([main, twin], [{"word": "record#noun", "field": "translation", "value": "рекорд"}])
    assert (main["translation"], twin["translation"]) == ("записувати", "рекорд")
    with pytest.raises(ValueError, match="part of speech"):
        apply_overrides([main, twin], [{"word": "record#noun", "field": "pos", "value": "verb"}])


def test_twins_follow_their_main_word_and_keep_ids_append_only(tmp_path):
    rows = [{"freq_rank": "9", "word": "live", "level": "A1"}, {"freq_rank": "5", "word": "record", "level": "A2"}]
    twins = {"record": ["record#noun"]}
    assert [r["word"] for r in with_twins(rows, twins)] == ["record", "record#noun", "live"]
    assert with_twins(rows, twins)[1]["freq_rank"] == "5"
    # A twin that already has an id comes in once, in its place.
    assert [r["word"] for r in with_twins(rows + [{**rows[1], "word": "record#noun"}], twins)] == [
        "record", "record#noun", "live"]
    with pytest.raises(ValueError, match="not in homographs"):
        with_twins(rows + [{**rows[1], "word": "record#noun"}], {})
    with pytest.raises(ValueError, match="without their main word"):
        with_twins([{**rows[1], "word": "lead#noun"}], {})
    assert ids.assign({"record": 5}, ["record", "record#noun"]) == {"record": 5, "record#noun": 6}


def test_stable_ids_allow_one_spelling_with_several_ids():
    build.check_stable_ids({5: "record"}, {5: "record", 1001: "record"})
    with pytest.raises(ValueError, match="ids.csv"):
        build.check_stable_ids({5: "record"}, {6: "record", 1001: "record"})


def test_a_homograph_id_keeps_its_part_of_speech():
    build.check_twin_pos({5: ("record", "verb")}, {5: ("record", "verb"), 1001: ("record", "noun")})
    build.check_twin_pos({5: ("kid", "noun")}, {5: ("kid", "verb")})  # one entry: a plain fix
    with pytest.raises(ValueError, match="part of speech"):
        build.check_twin_pos({5: ("record", "verb")}, {5: ("record", "noun"), 1001: ("record", "verb")})


def test_content_version_ignores_pipeline_fields():
    row = {"id": 1, "word": "kid", "ipa": "/kɪd/", "pos": "noun", "level": "A1", "translation": "дитина",
           "translation_alt": "", "register": "colloq", "example_en": "x", "example_uk": "х", "freq_rank": 1}
    plain = build.content_version([row])
    assert plain == build.content_version([{**row, "batch": "batch_09", "key": "kid", "confidence": "low"}])
    assert plain != build.content_version([{**row, "pos": "verb"}])


def test_to_generate_keeps_a_twin_in_the_batch_of_its_main_word():
    # record would be the 4th of 4 and record#noun the 5th: both move to the next batch.
    keys = ["a", "b", "c", "record", "record#noun", "d", "tear", "tear#noun", "tear#verb"]
    assert assign_batches(keys, 22, size=4) == [
        "batch_22", "batch_22", "batch_22", "batch_23", "batch_23", "batch_23",
        "batch_24", "batch_24", "batch_24"]
    # Without twins: plain slices of `size`.
    assert assign_batches(list("abcde"), 1, size=2) == ["batch_01"] * 2 + ["batch_02"] * 2 + ["batch_03"]
