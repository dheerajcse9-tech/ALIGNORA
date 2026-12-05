from app.preprocess import mask_contacts, numbered, preprocess, split_sentences


def test_masks_indian_phone_numbers_and_emails():
    text = "Call 98765 43210, +91 98765-43210 or 9876543210. Mail priya.s@example.co.in"
    assert mask_contacts(text) == "Call [phone], [phone] or [phone]. Mail [email]"


def test_keeps_prices_years_and_links():
    text = "Budget ₹20000 by 2026. See https://example.com/p/12345678901234"
    assert mask_contacts(text) == text


def test_splits_lines_and_sentences_in_order():
    assert split_sentences("Hi! Need a site.\nquickly pls") == ["Hi!", "Need a site.", "quickly pls"]


def test_keeps_decimals_together_and_drops_emoji_only_parts():
    assert split_sentences("Budget is 2.5k max 🙏\n🙏🙏") == ["Budget is 2.5k max 🙏"]


def test_hinglish_and_extra_spaces():
    assert split_sentences("Bhai   ek simple sa website chahiye,  jaldi.") == [
        "Bhai ek simple sa website chahiye, jaldi."
    ]


def test_numbered_sentences_are_masked():
    sentences = preprocess("Need app. Call 9876543210")
    assert [s.id for s in sentences] == ["S1", "S2"]
    assert numbered(sentences) == "S1: Need app.\nS2: Call [phone]"
