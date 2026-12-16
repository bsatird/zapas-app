import json

import pytest

from steps import ids, normalize, sample
from steps.common import STAGE_DEFERS, read_deferred, read_screen
from steps.filter import select

FREQ = {"be": 0.004, "was": 0.006, "child": 0.0003, "children": 0.0003, "data": 0.0002,
        "datum": 0.000001, "run": 0.0002, "running": 0.0001}
LEMMAS = {"was": {"VERB": ("be",)}, "children": {"NOUN": ("child",)},
          "data": {"NOUN": ("data", "datum")}, "running": {"VERB": ("run",)},
          "datum": {"NOUN": ("datum",)}}


def lemma_fn(w):
    return LEMMAS.get(w, {})


def freq_fn(w):
    return FREQ.get(w, 0.0)


# --- normalize ---------------------------------------------------------------

@pytest.mark.parametrize("token,ok", [
    ("house", True), ("i", False), ("a", False), ("2020", False), ("don't", False),
    ("e-mail", False), ("didn", False), ("ll", False), ("Paris", False),
])
def test_candidate_token(token, ok):
    assert normalize.is_candidate_token(token) is ok


def test_forms_merge_into_lemma():
    assert normalize.choose_lemma("was", 0.006, lemma_fn, freq_fn) == "be"
    assert normalize.choose_lemma("children", 0.0003, lemma_fn, freq_fn) == "child"


def test_word_that_is_its_own_lemma_is_kept():
    assert normalize.choose_lemma("data", 0.0002, lemma_fn, freq_fn) == "data"


def test_rare_lemma_does_not_absorb_common_form():
    assert normalize.choose_lemma("running", 0.0001, lambda w: {"VERB": ("datum",)}, freq_fn) == "running"


def test_merge_sums_frequencies_and_ranks():
    rows = normalize.merge(
        [("was", 0.006), ("be", 0.004), ("running", 0.0001), ("run", 0.0002), ("2020", 0.01)],
        lemma_fn, freq_fn)
    assert [r["word"] for r in rows] == ["be", "run"]
    assert [r["freq_rank"] for r in rows] == [1, 2]
    assert float(rows[0]["freq"]) == pytest.approx(0.01)
    assert rows[0]["forms"] == "was be"


# --- filter ------------------------------------------------------------------

def lemmas(*words):
    return [{"freq_rank": str(i), "word": w} for i, w in enumerate(words, start=1)]


def test_filter_applies_stop_list_and_screen_flags():
    sel = select(lemmas("the", "house", "manager", "london", "decide"), {"the"},
                 {"house": "A1", "manager": "cognate", "london": "proper", "decide": "A2"}, target=10)
    assert [r["word"] for r in sel.kept] == ["house", "decide"]
    assert {r["word"]: r["reason"] for r in sel.excluded} == {
        "the": "too_basic_list", "manager": "cognate", "london": "proper"}
    assert sel.kept[1]["level"] == "A2"
    assert not sel.unscreened


def test_filter_stops_at_target():
    sel = select(lemmas("a1", "b1", "c1"), set(), {"a1": "A1", "b1": "B1", "c1": "C1"}, target=2)
    assert len(sel.kept) == 2


def test_filter_reports_next_unscreened_chunk():
    sel = select(lemmas("house", "x", "y", "z"), set(), {"house": "A1"}, target=10, chunk=2)
    assert [r["word"] for r in sel.unscreened] == ["x", "y"]


def test_filter_rejects_out_of_order_screening():
    with pytest.raises(ValueError):
        select(lemmas("house", "x", "y"), set(), {"house": "A1", "y": "B1"}, target=10)


def test_read_screen_rejects_bad_values_and_redefinitions(tmp_path):
    (tmp_path / "01.json").write_text(
        json.dumps({"groups": {"A1": "house cat", "cognate": "manager"}}), encoding="utf-8")
    assert read_screen(tmp_path) == {"house": "A1", "cat": "A1", "manager": "cognate"}
    (tmp_path / "02.json").write_text(json.dumps({"groups": {"B1": "house"}}), encoding="utf-8")
    with pytest.raises(ValueError):
        read_screen(tmp_path)
    (tmp_path / "02.json").write_text(json.dumps({"groups": {"Z9": "dog"}}), encoding="utf-8")
    with pytest.raises(ValueError):
        read_screen(tmp_path)


def test_variant_flag_excludes_a_spelling_variant(tmp_path):
    # `towards` next to `toward`: the American form stays, the variant is screened out.
    (tmp_path / "01.json").write_text(
        json.dumps({"groups": {"B1": "toward", "variant": "towards"}}), encoding="utf-8")
    sel = select(lemmas("towards", "toward"), set(), read_screen(tmp_path), target=10)
    assert [r["word"] for r in sel.kept] == ["toward"]
    assert [(r["word"], r["reason"]) for r in sel.excluded] == [("towards", "variant")]


# --- sample ------------------------------------------------------------------

def test_quotas_are_proportional_and_sum_to_n():
    q = sample.quotas({"A1": 800, "A2": 1100, "B1": 1300, "B2": 1100, "C1": 700}, 300)
    assert q == {"A1": 48, "A2": 66, "B1": 78, "B2": 66, "C1": 42}
    q = sample.quotas({"A1": 1, "A2": 1, "B1": 1}, 2)
    assert sum(q.values()) == 2 and q == {"A1": 1, "A2": 1, "B1": 0}


def test_stratified_sample_is_deterministic_and_spread():
    levels = ["A1"] * 100 + ["B1"] * 300 + ["C1"] * 100
    kept = [{"freq_rank": str(i), "word": f"w{i}", "level": l} for i, l in enumerate(levels, 1)]
    a = sample.stratified(kept, 50)
    assert a == sample.stratified(list(reversed(kept)), 50)
    counts = {l: sum(1 for r in a if r["level"] == l) for l in ("A1", "B1", "C1")}
    assert counts == {"A1": 10, "B1": 30, "C1": 10}
    a1_ranks = [int(r["freq_rank"]) for r in a if r["level"] == "A1"]
    assert a1_ranks[0] <= 10 and a1_ranks[-1] >= 90


def test_sample_fails_when_too_few_words():
    with pytest.raises(ValueError):
        sample.quotas({"A1": 3}, 5)


# --- ids ---------------------------------------------------------------------

def test_ids_are_stable_and_append_only(tmp_path):
    first = ids.assign({}, ["house", "decide"])
    assert first == {"house": 1, "decide": 2}
    path = tmp_path / "ids.csv"
    ids.save(first, path)
    second = ids.assign(ids.load(path), ["apple", "decide", "house"])
    assert second == {"house": 1, "decide": 2, "apple": 3}


def test_ids_never_refill_a_removed_id(tmp_path):
    # `towards` (id 1110) left the base: its id stays a gap, new words get max + 1.
    path = tmp_path / "ids.csv"
    ids.save({"whose": 1109, "below": 1111}, path)
    assert ids.assign(ids.load(path), ["towards", "newword"]) == {
        "whose": 1109, "below": 1111, "towards": 1112, "newword": 1113}
    assert 1110 not in ids.assign(ids.load(path), ["a", "b", "c"]).values()


# --- stage sample ------------------------------------------------------------

def kept_rows(levels):
    return [{"freq_rank": str(i), "word": f"w{i}", "level": l} for i, l in enumerate(levels, 1)]


def test_stage_sample_keeps_fixed_words_and_fills_shares_by_rank():
    kept = kept_rows(["A1"] * 100 + ["B1"] * 300 + ["C1"] * 100)
    # Fixed words: one is no longer in kept (rescreened away), its level is the final one.
    fixed = [{"freq_rank": "3", "word": "w3", "level": "A1"},
             {"freq_rank": "9999", "word": "gone", "level": "B1"}]
    s = sample.stage_sample(kept, fixed, 50)
    words = [r["word"] for r in s]
    assert len(s) == 50 and len(set(words)) == 50
    assert "w3" in words and "gone" in words
    counts = {l: sum(1 for r in s if r["level"] == l) for l in ("A1", "B1", "C1")}
    assert counts == {"A1": 10, "B1": 30, "C1": 10}
    # New words are the most frequent free ones of their level.
    assert [r["word"] for r in s if r["level"] == "A1"] == [f"w{i}" for i in range(1, 11)]
    assert [int(r["freq_rank"]) for r in s] == sorted(int(r["freq_rank"]) for r in s)


def test_stage_sample_is_stable_once_all_words_are_fixed():
    kept = kept_rows(["A1"] * 50 + ["B1"] * 50)
    first = sample.stage_sample(kept, [], 20)
    # Rescreening moves words between levels; the fixed stage does not change.
    rescreened = [{**r, "level": "B1" if r["level"] == "A1" else "A1"} for r in kept]
    assert sample.stage_sample(rescreened, first, 20) == first


def test_stage_quotas_skip_levels_with_too_many_fixed_words():
    kept = kept_rows(["A1"] * 50 + ["B1"] * 50)
    fixed = [{"freq_rank": str(1000 + i), "word": f"f{i}", "level": "A1"} for i in range(8)]
    assert sample.new_quotas(kept, fixed, 10) == {"A1": 0, "A2": 0, "B1": 2, "B2": 0, "C1": 0}


def test_stage_sample_rejects_overflow_and_repeats():
    kept = kept_rows(["A1"] * 10)
    with pytest.raises(ValueError):
        sample.stage_sample(kept, [{"freq_rank": "1", "word": "w1", "level": "A1"}] * 2, 5)
    with pytest.raises(ValueError):
        sample.stage_sample(kept, kept_rows(["A1"] * 6), 5)


def test_stage_sample_skips_deferred_words_but_keeps_their_share():
    kept = kept_rows(["A1"] * 20 + ["B1"] * 20)
    fixed = [{"freq_rank": "2", "word": "w2", "level": "A1"}]
    s = sample.stage_sample(kept, fixed, 10, skip=frozenset({"w1", "w2", "w3", "w21"}))
    words = [r["word"] for r in s]
    assert "w2" in words  # fixed beats deferred
    assert not {"w1", "w3", "w21"} & set(words)
    assert [r["word"] for r in s if r["level"] == "A1"] == ["w2", "w4", "w5", "w6", "w7"]
    assert [r["word"] for r in s if r["level"] == "B1"] == ["w22", "w23", "w24", "w25", "w26"]


def test_stage_10b_takes_function_words_and_self():
    deferred = {"about": "closed_class", "self": "later", "will": "closed_class"}
    assert STAGE_DEFERS == ()  # decision 108: deferred.csv is only a record now
    assert sample.skip_set(deferred) == frozenset()
    assert sample.skip_set(deferred, ("closed_class",)) == {"about", "will"}  # as 10a did
    assert sample.skip_set(deferred, ("closed_class", "later")) == {"about", "self", "will"}


def test_read_deferred_checks_reasons_and_repeats(tmp_path):
    path = tmp_path / "deferred.csv"
    path.write_text("word,reason\nabout,closed_class\nself,later\n", encoding="utf-8")
    assert read_deferred(path) == {"about": "closed_class", "self": "later"}
    for body in ("word,reason\nabout,boring\n", "word,reason\nmurder,sensitive\n",
                 "word,reason\nabout,closed_class\nabout,later\n"):
        path.write_text(body, encoding="utf-8")
        with pytest.raises(ValueError):
            read_deferred(path)


def test_stage_sample_by_rank_ignores_levels():
    kept = kept_rows(["C1"] * 5 + ["A1"] * 20)
    fixed = [{"freq_rank": "7", "word": "w7", "level": "A1"}]
    s = sample.stage_sample(kept, fixed, 6, skip=frozenset({"w2"}), by_level=False)
    assert [r["word"] for r in s] == ["w1", "w3", "w4", "w5", "w6", "w7"]
    with pytest.raises(ValueError):
        sample.stage_sample(kept, fixed, 30, by_level=False)
