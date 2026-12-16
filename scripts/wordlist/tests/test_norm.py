"""Stage 10b: American English as the norm, style marks in alternatives, the CMUdict check."""
import pytest

from steps import cmudict, norm
from steps.validate import (
    alt_register, check_entry, extract_registers, infinitive, mark_errors, normalize, warnings,
)

GA = {
    "word": "color", "pos": "noun", "level": "A1", "ipa": "/ˈkʌlɚ/", "translation": "колір",
    "translation_alt": "фарба", "example_en": "Her favorite color is green.",
    "example_uk": "Її улюблений колір — зелений.",
}


def us(**changes):
    return {**normalize({**GA, **changes}), "norm": "US", "batch": "batch_21"}


def errors(**changes):
    return check_entry(us(**changes), lambda w: {w, w + "s"})


def test_batch_norm():
    assert norm.batch_norm({"prompt_version": 3}) == "mixed"
    assert norm.batch_norm({"prompt_version": 4}) == "US"
    assert norm.batch_norm({"prompt_version": 3, "norm": "US"}) == "US"
    with pytest.raises(ValueError):
        norm.batch_norm({"norm": "UK"})


def test_us_entry_passes():
    assert errors() == []


@pytest.mark.parametrize("changes,msg", [
    ({"example_en": "Her favourite colour is green."}, "British spelling 'favourite'"),
    ({"example_en": "They organised a trip to the theatre."}, "British spelling 'organised'"),
    ({"word": "colour", "example_en": "What colour is it now?"}, "British spelling 'colour'"),
    ({"ipa": "/ˈkʌlə/"}, None),  # GA charset allows it; CMUdict flags it (below)
    ({"ipa": "/ˈkɒlə/"}, "British sounds ɒ"),
    ({"ipa": "/ɡəʊ/"}, "British sounds əʊ"),
    ({"ipa": "/ˈhɪə/"}, "British sounds ɪə"),
    ({"ipa": "/ˈkʌlaɪə/"}, None),  # aɪə (proprietary, fire) is GA, not RP ɪə
    ({"ipa": "/ˈkʌlaʊə/"}, None),  # aʊə (power) likewise
])
def test_us_entries_are_checked_strictly(changes, msg):
    found = errors(**changes)
    assert (msg is None and found == []) or any(msg in e for e in found), found


def test_mixed_batches_only_warn_about_british_spelling():
    mixed = {**normalize({**GA, "ipa": "/ˈkʌlə/", "example_en": "Her favourite color is green."}),
             "norm": "mixed", "batch": "batch_20"}
    assert check_entry(mixed, lambda w: {w}) == []
    assert "British spelling 'favourite' in example_en" in warnings([mixed], {})["color"]


def test_british_lexis_is_a_warning_in_us_entries():
    entry = us(example_en="The color of the lorry is red.")
    assert "British word 'lorry' in example_en" in warnings([entry], {})["color"]


def test_variants_add_endings():
    spelling, lexis = norm.variants()
    assert {"colour", "colours", "coloured", "organising", "favourite"} <= set(spelling)
    assert "color" not in spelling and "lorry" in lexis


@pytest.mark.parametrize("alt,expected", [
    ("", "none"), ("біс", "none"), ("чорт (груб.); біс", "rude"),
    ("зануда (розм.); трахати (вульг.)", "vulgar"), ("сука (образл.); зануда (розм.)", "offensive"),
])
def test_alt_register_is_the_strongest_mark(alt, expected):
    assert alt_register(alt) == expected


def test_alt_register_goes_with_the_entry():
    [entry] = extract_registers([normalize({**GA, "word": "screw", "translation": "гвинт",
                                            "translation_alt": "трахати (вульг.)"})])
    assert (entry["register"], entry["alt_register"]) == ("none", "vulgar")


@pytest.mark.parametrize("field,text,ok", [
    ("translation_alt", "клятий (груб.)", True),
    ("translation_alt", "біс; ключ (від замка)", True),
    ("translation_alt", "клятий (груб., брит.)", False),
    ("translation_alt", "клятий (груб.) слово", False),
    ("translation", "клятий (груб., брит.)", False),
])
def test_style_marks_stand_alone_at_the_end(field, text, ok):
    assert (mark_errors(field, text) == []) is ok


@pytest.mark.parametrize("translation,ok", [
    ("вирішувати", True), ("бити ногою", True), ("завдавати болю", True), ("сцяти (вульг.)", True),
    ("мусиш", False), ("ногою", False),
])
def test_infinitive_may_be_a_phrase(translation, ok):
    assert infinitive(translation) is ok


PRON = {"record": [["R", "IH0", "K", "AO1", "R", "D"], ["R", "EH1", "K", "ER0", "D"]],
        "ice": [["AY1", "S"]], "cream": [["K", "R", "IY1", "M"]], "teacher": [["T", "IY1", "CH", "ER0"]]}


@pytest.mark.parametrize("word,ipa,expected", [
    ("record", "/rɪˈkɔːrd/", True), ("record", "/ˈrekɚd/", True), ("record", "/ˈrekərd/", True),
    ("record", "/ˈrekɔːd/", False), ("record", "/rɪˈkɔːd/", False), ("record", "/rɪˈkɔːrdz/", False),
    # Any variant counts: the noun's stress with the verb's vowels passes (the twin's IPA is reviewed).
    ("record", "/ˈrɪkɔːrd/", True),
    ("teacher", "/ˈtiːtʃɚ/", True), ("ice cream", "/ˈaɪs kriːm/", True), ("house", "/haʊs/", None),
])
def test_cmudict_compares_consonants_and_stress(word, ipa, expected):
    assert cmudict.ipa_matches(ipa, word, PRON) is expected


def test_cmudict_ipa_puts_the_stress_mark_before_the_syllable():
    assert cmudict.to_ipa(PRON["record"][0]) == "/rɪˈkɔːrd/"
    assert cmudict.to_ipa(PRON["record"][1]) == "/ˈrekɚd/"
    assert cmudict.to_ipa(["EH0", "K", "S", "T", "R", "AE1", "K", "T"]) == "/ekˈstrækt/"


def test_cmudict_mismatch_is_a_warning_for_us_entries():
    entry = us(word="record", pos="verb", ipa="/rɪˈkɔːd/", translation="записувати", translation_alt="",
               example_en="We record every meeting at work.", example_uk="Треба записувати кожну нараду.")
    found = warnings([entry], {}, PRON)["record"]
    assert any("ipa differs from CMUdict (/rɪˈkɔːrd/, /ˈrekɚd/)" in m for m in found)
    assert "record" not in warnings([{**entry, "ipa": "/rɪˈkɔːrd/"}], {}, PRON)


def test_homograph_candidates_differ_in_stress_vowel_consonants_or_secondary_stress():
    import find_homographs as fh
    assert fh.differences(PRON["record"]) == ["stress", "vowel"]
    assert fh.differences([["Y", "UW1", "S"], ["Y", "UW1", "Z"]]) == ["consonants"]
    assert fh.differences([["L", "AY1", "V"], ["L", "IH1", "V"]]) == ["vowel"]
    separate = [["S", "EH1", "P", "ER0", "EY2", "T"], ["S", "EH1", "P", "R", "AH0", "T"]]
    assert "secondary" in fh.differences(separate)
    kept = [{"freq_rank": "1", "word": "use", "level": "A1"}, {"freq_rank": "2", "word": "ice", "level": "A1"}]
    rows = fh.candidates(kept, {"use": [["Y", "UW1", "S"], ["Y", "UW1", "Z"]], "ice": PRON["ice"]})
    assert [(r["word"], r["variants"]) for r in rows] == [("use", "/ˈjuːs/ /ˈjuːz/")]


@pytest.mark.parametrize("ipa,short", [
    ("/ˈsinɪk/", "i"), ("/jist/", "i"), ("/ˈmjuzɪk/", "u"), ("/kɑr/", "ɑ"), ("/ˈbɝd/", "ɝ"),
    ("/ˈsiːnɪk/", None), ("/jiːst/", None), ("/ˈhæpi/", None), ("/ˈevribɑːdi/", None),
    ("/bɔɪ/", None), ("/ˌedʒuˈkeɪʃən/", None), ("/əˈsoʊsiət/", None), ("/ˈwɔːtɚ/", None),
])
def test_vowel_length_norm(ipa, short):
    found = norm.length_errors(ipa)
    assert (short is None and found == []) or (found and f"{short} without ː" in found[0]), found


def test_vowel_length_is_an_error_in_us_entries():
    found = check_entry(us(word="scenic", ipa="/ˈsinɪk/", example_en="We took the scenic road home."),
                        lambda w: {w})
    assert any("vowel length, i without ː" in e for e in found), found


def test_part_of_speech_in_example_is_a_warning():
    forms = lambda w: {w, w + "s", w + "ed"}  # noqa: E731
    noun_as_verb = us(word="record", pos="noun", ipa="/ˈrekɚd/", example_en="We will record a song today.")
    verb_as_noun = us(word="record", pos="verb", ipa="/rɪˈkɔːrd/", example_en="She broke the record last year.")
    fine = us(word="record", pos="verb", ipa="/rɪˈkɔːrd/", example_en="We recorded a song for Mom.")
    found = warnings([noun_as_verb, verb_as_noun, fine], {}, forms_fn=forms)
    assert "example_en seems to use the word as a verb, pos is noun" in found["record"]
    assert "example_en seems to use the word as a noun, pos is verb" in found["record"]
    assert len([m for m in found["record"] if "seems to use" in m]) == 2


@pytest.mark.parametrize("text,flagged", [
    ("Всі люблять зелений колір.", True),            # start of the sentence
    ("Мій брат всі гроші витратив.", True),           # after a consonant
    ("Колір, всі кажуть, гарний.", True),            # after a punctuation mark
    ("Він відповів на всі запитання.", False),        # after a vowel: euphony wants «в»
    ("Де все це взяти?", False),
    ("Усі люблять цей колір.", False),
])
def test_vsi_is_a_warning_unless_after_a_vowel(text, flagged):
    found = warnings([us(example_uk=text)], {}).get("color", [])
    assert ("«всі/все» → «усі/усе» (PROMPT v4)" in found) == flagged


@pytest.mark.parametrize("ipa,msg", [
    ("/ˈkɑːr/", None), ("/ˌɪntrəˈduːs/", None), ("/ˈwɔːtɚ ˈbɑːtəl/", None),
    ("/kɑːr/", "no ˈ"), ("/ˈwɔːtɚ bɑːtəl/", "no ˈ in 'bɑːtəl'"), ("/ˈɪnˈtuː/", "more than one ˈ"),
])
def test_one_primary_stress_per_word(ipa, msg):
    found = norm.stress_errors(ipa)
    assert (msg is None and found == []) or (found and msg in found[0]), found
