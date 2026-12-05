from app.preprocess import preprocess
from app.referee import check_quote, find_span

S = preprocess("Hi! Need a modern website for my café.\nI’ll  send the LOGO soon.")


def test_accepts_exact_quote():
    check = check_quote("website for my café", "S2", S)
    assert check and check.sentence_id == "S2" and check.exact == "website for my café" and not check.moved


def test_ignores_case_spaces_curly_quotes_and_edge_punctuation():
    check = check_quote('"I\'ll send the logo"', "S3", S)
    assert check and check.exact == "I’ll send the LOGO"


def test_corrects_wrong_sentence_id():
    check = check_quote("send the logo", "S1", S)
    assert check and check.sentence_id == "S3" and check.moved


def test_rejects_invented_quote():
    assert check_quote("5 pages", "S2", S) is None
    assert check_quote("website for my restaurant", "S2", S) is None


def test_matches_whole_words_only():
    assert find_span("We are so happy", "app") is None
    assert find_span("We need an app.", "app") == (11, 14)


def test_rejects_empty_or_one_letter_quotes():
    assert check_quote(" ", "S1", S) is None
    assert check_quote("a", "S2", S) is None
