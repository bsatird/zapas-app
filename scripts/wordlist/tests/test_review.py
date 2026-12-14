import review_batch


def entries(n):
    return [{"word": f"w{i}", "batch": "batch_07"} for i in range(n)]


def test_pick_is_deterministic_and_adds_flagged_words():
    flagged = {"w3": ["level B1 -> A1"], "other": ["x"]}
    a = review_batch.pick(entries(100), flagged, seed=7)
    assert a == review_batch.pick(entries(100), flagged, seed=7)
    assert sum(1 for r in a if r["why"].startswith("random")) == 20
    assert any(r["word"] == "w3" and "level B1 -> A1" in r["why"] for r in a)
    assert all(r["word"] != "other" for r in a)  # not in the reviewed batches
