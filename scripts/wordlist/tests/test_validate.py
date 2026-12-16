import pytest

from steps.validate import (
    apply_overrides, check_batch, check_entry, extract_registers, lemminflect_forms, normalize, not_in_example, split_register, validate,
    translation_in_example, warnings,
)

GOOD = {
    "word": "decide", "pos": "verb", "level": "A2", "ipa": "/dɪˈsaɪd/",
    "translation": "вирішувати", "translation_alt": "ухвалювати рішення",
    "example_en": "We decided to stay at home.", "example_uk": "Ми вирішили лишитися вдома.",
}


def forms(word):
    return {word, word + "s", word + "d", word + "ed"}


def errors_for(**changes):
    return check_entry(normalize({**GOOD, **changes}), forms)


def test_good_entry_passes():
    assert errors_for() == []


@pytest.mark.parametrize("field", ["pos", "level", "ipa", "translation", "example_en", "example_uk"])
def test_empty_required_field(field):
    assert any(f"{field}: empty" in e for e in errors_for(**{field: ""}))


def test_translation_alt_is_optional():
    assert errors_for(translation_alt="") == []


@pytest.mark.parametrize("field,value,msg", [
    ("level", "C2", "level: invalid"),
    ("pos", "particle", "pos: invalid"),
    ("ipa", "dɪˈsaɪd", "ipa: invalid"),
    ("ipa", "/dɪˈsaɪd/ /x/", "ipa: invalid"),
    ("translation", "decide", "Latin letters"),
    ("translation", "вирiшувати", "Latin letters"),  # Latin i inside a Cyrillic word
    ("example_uk", "Мы решили остаться дома.", "Russian letters"),
    ("translation", "123", "no Cyrillic"),
    ("translation", "в" * 41, "longer than 40"),
    ("translation_alt", "ухвалювати; ", "bad separator"),
    ("translation_alt", "вирішувати", "repeats a translation"),
    ("example_en", "Ми вирішили.", "Cyrillic letters"),
    ("example_en", "we decided to stay", "not a full sentence"),
    ("example_en", "We chose to stay at home.", "does not contain"),
    ("example_uk", "ми вирішили лишитися вдома", "not a full sentence"),
])
def test_invalid_values(field, value, msg):
    assert any(msg in e for e in errors_for(**{field: value})), errors_for(**{field: value})


def test_several_alternatives():
    assert errors_for(translation_alt="ухвалювати рішення; вибирати") == []


def test_normalize_fixes_ascii_ipa_and_apostrophe():
    e = normalize({**GOOD, "ipa": "/'big/", "translation": "м'ята"})
    assert e["ipa"] == "/ˈbiɡ/"
    assert e["translation"] == "м’ята"


def test_duplicates_missing_and_extra_words():
    a = {**normalize(GOOD), "batch": "batch_01"}
    b = {**normalize(GOOD), "batch": "batch_02"}
    c = {**normalize({**GOOD, "word": "house", "example_en": "This house is old."}), "batch": "batch_02"}
    errors, missing = validate([a, b, c], ["decide", "apple"], forms)
    assert any("duplicate" in e for e in errors)
    assert any("house: not in sample" in e for e in errors)
    assert missing == ["apple"]


def test_overrides_replace_field_and_reject_unknown_word():
    entries = [normalize(GOOD)]
    apply_overrides(entries, [{"word": "decide", "field": "translation", "value": "вирішити"}])
    assert entries[0]["translation"] == "вирішити"
    with pytest.raises(ValueError):
        apply_overrides(entries, [{"word": "nope", "field": "translation", "value": "ні"}])


def strict(**changes):
    return check_entry({**normalize({**GOOD, **changes}), "batch": "batch_07"}, forms)


def test_translation_must_start_lowercase():
    assert any("capital" in m for m in errors_for(translation="Вирішувати"))


def test_example_length_is_an_error_only_in_strict_batches():
    short = "We decided."
    assert not any("words" in m for m in errors_for(example_en=short))
    assert any("5-12 words" in m for m in strict(example_en=short))
    assert strict() == []


def test_check_batch_size_and_prompt_version():
    words = [GOOD] * 51
    assert any("at most" in m for m in check_batch("batch_03", {"meta": {}, "words": words}))
    assert check_batch("batch_03", {"meta": {"prompt_version": 1}, "words": [GOOD]}) == []
    assert any("prompt_version" in m for m in check_batch("batch_07", {"meta": {"prompt_version": 1}, "words": [GOOD]}))
    assert check_batch("batch_07", {"meta": {"prompt_version": 2}, "words": [GOOD]}) == []
    assert check_batch("batch_17", {"meta": {"prompt_version": 3}, "words": [GOOD]}) == []
    assert any("prompt_version" in m for m in check_batch("batch_17", {"meta": {"prompt_version": 6}, "words": [GOOD]}))
    assert check_batch("batch_21", {"meta": {"prompt_version": 4}, "words": [GOOD]}) == []
    assert check_batch("batch_43", {"meta": {"prompt_version": 5}, "words": [GOOD]}) == []


def test_warnings_mark_entries_for_review():
    base = {**normalize(GOOD), "batch": "batch_07"}
    entries = [
        base,
        {**base, "word": "make", "pos": "verb", "translation": "мусити", "level": "A1"},
        {**base, "word": "can", "pos": "verb", "translation": "могти", "example_en": "Yes, I can do it now."},
        {**base, "word": "old", "pos": "adjective", "translation": "вирішувати",
         "example_en": "We decided to stay at home."},
    ]
    found = warnings(entries, {"decide": "A2", "make": "B1", "can": "A1", "old": "A1"})
    assert "level B1 -> A1" in found["make"]
    assert not any("infinitive" in m for m in found.get("can", []))  # -ти is an infinitive
    assert any("same translation" in m for m in found["old"])
    assert any("same example_en" in m for m in found["decide"])
    assert not any("infinitive" in m for m in found.get("make", []))
    odd = {**base, "word": "must", "pos": "verb", "translation": "мусиш"}
    assert "verb translation is not an infinitive" in warnings([odd], {})["must"]
    tagged = {**base, "word": "piss", "pos": "verb", "translation": "сцяти (вульг.)"}
    # a style mark after an infinitive is fine
    assert not any("infinitive" in m for m in warnings([tagged], {}).get("piss", []))
    pilot_long = {**normalize(GOOD), "batch": "batch_01", "example_en": "We decided."}
    assert any("5-12 words" in m for m in warnings([pilot_long], {})["decide"])


@pytest.mark.parametrize(("translation", "example_uk"), [
    ("ставлення", "У нього позитивне ставлення до роботи."),
    ("золотий", "У неї гарне золоте волосся."),          # another form of the word
    ("пляшка (розм.)", "Він купив пляшку води."),       # the style mark does not count
    ("вдавати", "Він удавав, що спить."),                # «в» / «у» at the start
    ("п’яний", "Він був надто пяний."),                  # apostrophes do not count
    ("мати", "Моя мати вдома."),                         # a short word
    ("останній (із двох названих)", "В останньому випадку ми все скасуємо."),
    ("щоразу, коли", "Щоразу, коли я це чую, усміхаюся."),
])
def test_translation_in_example_finds_a_form(translation, example_uk):
    assert translation_in_example(translation, example_uk)


@pytest.mark.parametrize(("translation", "example_uk"), [
    ("ставлення", "Він позитивно ставиться до роботи."),  # another part of speech
    ("обід", "Давай завтра пообідаємо разом."),
    ("провина", "Ти не винен, що ми спізнилися."),
    ("друга половина дня", "Ми плаваємо в другій половині."),  # one word of the phrase is missing
])
def test_translation_in_example_misses(translation, example_uk):
    assert not translation_in_example(translation, example_uk)


def test_translation_not_in_the_example_is_a_report_not_a_warning():
    good = {**normalize(GOOD), "batch": "batch_07", "translation": "вирішити"}
    odd = {**good, "word": "lunch", "pos": "noun", "translation": "обід"}
    assert warnings([odd], {}) == {}  # so it neither enters the review sample nor asks for a new example
    assert not_in_example([good, odd]) == [
        {"key": "lunch", "translation": "обід", "example_uk": odd["example_uk"], "batch": "batch_07"},
    ]


def test_display_override_changes_only_the_case():
    e = apply_overrides([normalize({**GOOD, "word": "june"})], [{"word": "june", "field": "display", "value": "June"}])
    assert (e[0]["word"], e[0]["display"]) == ("june", "June")
    with pytest.raises(ValueError):
        apply_overrides([normalize(GOOD)], [{"word": "decide", "field": "display", "value": "Choose"}])


@pytest.mark.parametrize("translation, expected", [
    ("дитина (розм.)", ("дитина", "colloq")),
    ("лайно (груб.)", ("лайно", "rude")),
    ("дупа (вульг.)", ("дупа", "vulgar")),
    ("сука (образл.)", ("сука", "offensive")),
    ("покидьок (зневажл.)", ("покидьок", "offensive")),
    ("крутий (сленг.)", ("крутий", "colloq")),
    ("великий", ("великий", "none")),
    ("запис (вимова інша)", ("запис (вимова інша)", "none")),  # a note, not a style mark
])
def test_split_register_moves_the_style_mark_out_of_the_translation(translation, expected):
    assert split_register(translation) == expected


def test_load_registers_strips_marks_and_keeps_overrides():
    kid = {**normalize({**GOOD, "word": "kid", "translation": "дитина (розм.)"})}
    guy = {**normalize({**GOOD, "word": "guy", "translation": "хлопець (розм.)"})}
    big = normalize({**GOOD, "word": "big", "translation": "великий"})
    entries = apply_overrides([kid, guy, big], [{"word": "guy", "field": "register", "value": "rude"}])
    entries = extract_registers(entries)
    assert [(e["word"], e["translation"], e["register"]) for e in entries] == [
        ("kid", "дитина", "colloq"),
        ("guy", "хлопець", "rude"),  # the override wins over the mark
        ("big", "великий", "none"),
    ]
    assert extract_registers(entries) == entries  # running twice changes nothing


def test_register_override_must_be_a_known_value():
    with pytest.raises(ValueError):
        apply_overrides([normalize(GOOD)], [{"word": "decide", "field": "register", "value": "slang"}])


def test_entry_register_is_checked():
    assert errors_for() == []
    assert any("register: invalid" in e for e in check_entry({**normalize(GOOD), "register": "x"}, forms))
    left = {**normalize({**GOOD, "translation": "вирішувати (розм.)"}), "register": "colloq"}
    assert any("style mark" in e for e in check_entry(left, forms))


def test_forms_of_a_verb_the_dictionary_knows_only_in_its_base_form():
    assert {"dare", "dares", "dared", "daring"} <= lemminflect_forms("dare")
    assert {"decided", "deciding"} <= lemminflect_forms("decide")


def test_a_sentence_may_start_with_a_quoted_word():
    quoted = {"example_en": "“Decide” is a common verb in English.",
              "example_uk": "«Вирішувати» — це поширене дієслово."}
    assert errors_for(**quoted) == []
    for field, value in (("example_en", "“decide” is a common verb in English."),
                         ("example_uk", "«вирішувати» — це поширене дієслово.")):
        assert any("not a full sentence" in e for e in errors_for(**{**quoted, field: value}))


def test_a_sentence_may_end_with_a_quoted_word():
    for en in ('We decided to call him "Bear."', "We decided to call him “Bear.”"):
        assert errors_for(example_en=en) == []
    assert any("not a full sentence" in e for e in errors_for(example_en='We decided to call him "Bear"'))


def test_roman_numerals_are_allowed_in_the_ukrainian_example():
    assert errors_for(example_uk="У XIV столітті вони вирішили лишитися вдома.") == []
    for uk in ("У XIVст. вони вирішили лишитися.", "I ми вирішили лишитися.", "Ми вирішили лишитися в IKEA."):
        assert any("Latin letters" in e for e in errors_for(example_uk=uk))
    assert any("Latin letters" in e for e in errors_for(translation="вирішувати XIV"))
