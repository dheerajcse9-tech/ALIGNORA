"""FR-18 Hinglish mode: Hinglish words are understood by code, and the questions can go to the client in Hinglish,
Hindi or Telugu (form and "Copy questions"), translated by the AI and checked by code like the Clarify Chat."""

from app import chat
from app.followups import find_triggers
from app.schemas import Sentence
from app.vague_words import find_vague
from tests.test_chat import HINDI, QUESTIONS, ai_calls, client, fake, setup, translator  # noqa: F401 (fixtures)


def vague(text):
    return [(h.text, h.vague.category) for h in find_vague(text)]


def triggers(text):
    return [f.trigger.name for f in find_triggers([Sentence(id="S1", text=text)])]


def test_hinglish_vague_words_are_caught_longest_first():
    assert vague("Website ekdum mast aur jaldi se jaldi chahiye") == [
        ("ekdum mast", "style"),
        ("jaldi se jaldi", "deadline"),
    ]
    assert vague("kam paise me, sasta sa") == [("kam paise", "budget"), ("sasta sa", "budget")]
    assert vague("kuch pages, sab kuch wagaira") == [
        ("kuch pages", "pages"),
        ("sab kuch", "features"),
        ("wagaira", "features"),
    ]
    assert vague("bahut saare log use karenge") == [("bahut saare log", "users")]


def test_clear_hinglish_words_are_not_vague():
    for text in [
        "Kal tak chahiye",
        "2 din me de do",
        "Budget 20,000 hai",
        "Logo main bhejunga",
        "Menu page",
    ]:
        assert vague(text) == [], text


def test_hinglish_feature_words_bring_follow_up_decisions():
    assert triggers("Customers ko payment online lena hai UPI se") == ["online payments"]
    assert triggers("Customer pay kar sake website pe") == ["online payments"]
    assert triggers("Ghar tak delivery karni hai") == ["order delivery"]
    assert triggers("Products online bechna hai") == ["an online store"]
    assert triggers("Members ka account banana hai") == ["login"]
    assert triggers("Member ko reminder ka message aaye") == ["notifications"]


def test_hinglish_no_after_the_feature_rules_it_out():
    assert triggers("Online payment nahi chahiye, cash hi lenge") == []
    assert triggers("Login nahi rakhna") == []
    assert triggers("Login mat rakho") == []
    # a "nahi" about something else later in the sentence does not rule the feature out
    assert triggers("Payment online lena hai, cash nahi") == ["online payments"]


def test_client_form_in_hindi_is_translated_once_checked_and_keeps_english(client, fake):  # noqa: F811
    table = dict(HINDI)
    table["q-pages"] = ("आपको कौन-से पेज चाहिए?", ["होम"])  # an option went missing: stays English
    fake.script["translator"] = translator(table)
    _, link = setup(client)
    client.cookies.clear()  # the client has no account
    r = client.post(f"/api/c/{link['token']}/translate", json={"language": "hi"})
    assert r.status_code == 200, r.text
    q1, q2, q3 = r.json()["questions"]
    assert q1["translated"] and q1["text"] == HINDI["q-deadline"][0] and q1["original"] == QUESTIONS[0]["text"]
    assert q1["options"] == HINDI["q-deadline"][1]
    assert not q2["translated"] and q2["text"] == "Which pages do you need?" and q2["options"] == ["Home", "Menu"]
    sent = ai_calls(fake, "translator")[0]["input"]
    assert "98765" not in sent and "[phone]" in sent
    # the chat in the same language reuses it: no second AI call
    client.post(f"/api/c/{link['token']}/chat/start", json={"language": "hi"})
    client.post(f"/api/c/{link['token']}/translate", json={"language": "hi"})
    assert len(ai_calls(fake, "translator")) == 1
    assert client.post(f"/api/c/{link['token']}/translate", json={"language": "en"}).status_code == 422
    assert client.post("/api/c/not-a-token/translate", json={"language": "hi"}).status_code == 404


def test_client_form_translation_down_gives_a_clear_503(client, fake):  # noqa: F811
    def broken(model, user_input):
        raise chat.LLMError("down")

    fake.script["translator"] = broken
    _, link = setup(client)
    r = client.post(f"/api/c/{link['token']}/translate", json={"language": "te"})
    assert r.status_code == 503 and "English" in r.json()["detail"]


def test_copy_questions_in_hinglish_needs_no_login_and_is_cached(client, fake):  # noqa: F811
    table = {
        "a": ("Aapko website kab tak chahiye? Aapne “jaldi” likha tha.", ["1 hafte me", "2–3 hafte"]),
        "b": ("Kaun se pages chahiye?", []),
    }
    fake.script["translator"] = translator(table)
    qs = [
        {"id": "a", "text": "When do you need it? You wrote “jaldi”.", "options": ["Within 1 week", "2–3 weeks"]},
        {"id": "b", "text": "Which pages do you need? Mail me at a@b.co", "options": []},
    ]
    r = client.post("/api/translate/questions", json={"language": "hinglish", "questions": qs})
    assert r.status_code == 200, r.text
    out = r.json()["questions"]
    assert [q["translated"] for q in out] == [True, True] and out[0]["options"] == ["1 hafte me", "2–3 hafte"]
    assert "a@b.co" not in ai_calls(fake, "translator")[0]["input"]  # masked before the AI
    client.post("/api/translate/questions", json={"language": "hinglish", "questions": qs})
    assert len(ai_calls(fake, "translator")) == 1  # the same questions cost no second call
    # a translation that loses the client's quoted word is not used
    table["a"] = ("Aapko website kab tak chahiye?", ["1 hafte me", "2–3 hafte"])
    qs[0]["text"] += " "  # different questions, so a new translation
    out = client.post("/api/translate/questions", json={"language": "hinglish", "questions": qs}).json()["questions"]
    assert out[0]["translated"] is False and out[0]["text"] == qs[0]["text"]
    assert client.post("/api/translate/questions", json={"language": "hinglish", "questions": []}).status_code == 422
