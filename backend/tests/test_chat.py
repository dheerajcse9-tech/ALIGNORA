"""FR-39 Clarify Chat: the client answers in a short chat on the same link, in their language.

AI (fake here) only translates the questions and writes a short summary; code asks, decides on follow-ups, saves
the exact words and checks the AI's output. Nothing becomes Confirmed until the freelancer accepts it."""

import copy
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import chat, main
from app.db import Database
from app.llm.provider import LLMError
from app.vague_words import VAGUE
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider

QUESTIONS = [
    {
        "id": "q-deadline",
        "rank": 1,
        "text": "When do you need it? You wrote “quickly”.",
        "why_it_matters": "x",
        "options": ["Within 1 week", "2–3 weeks", "Within a month"],
    },
    {
        "id": "q-pages",
        "rank": 2,
        "text": "Which pages do you need?",
        "why_it_matters": "x",
        "options": ["Home", "Menu"],
    },
    {"id": "q-call", "rank": 3, "text": "Can we call you on 98765 43210?", "why_it_matters": "x", "options": []},
]
HINDI = {
    "q-deadline": ("आपको यह कब चाहिए? आपने “quickly” लिखा था।", ["1 हफ़्ते में", "2–3 हफ़्ते", "एक महीने में"]),
    "q-pages": ("आपको कौन-से पेज चाहिए?", ["होम", "मेन्यू"]),
    "q-call": ("क्या हम आपको कॉल कर सकते हैं?", []),
}


def translator(table):
    """A fake AI translator that answers from a table, and records what it was sent."""

    def answer(model, user_input):
        sent = json.loads(user_input.split("<questions>")[1].split("</questions>")[0])
        out = [{"id": q["id"], "text": table[q["id"]][0], "options": table[q["id"]][1]} for q in sent["questions"]]
        return {"questions": out}

    return answer


@pytest.fixture
def fake():
    return FakeProvider(
        extractor=copy.deepcopy(CAFE_EXTRACT),
        verifier={"checks": []},
        clarifier={"questions": []},
        translator=translator(HINDI),
        summarizer=lambda model, user_input: {"summaries": []},
    )


@pytest.fixture
def client(fake):
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c
    main.app.dependency_overrides.clear()


def setup(c, questions=QUESTIONS):
    """A freelancer with a saved review and a live client link; returns (project id, link)."""
    c.post("/api/auth/signup", json={"name": "Asha Rao", "email": "asha@example.com", "password": "password123"})
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    pid = c.post("/api/projects", json={"state": state}).json()["id"]
    link = c.post(f"/api/projects/{pid}/links", json={"questions": questions}).json()
    return pid, link


def responses(c, pid):
    return c.get(f"/api/projects/{pid}/links").json()[0]["responses"]


def ai_calls(fake, agent):
    return [x for x in fake.calls if x["agent"] == agent]


def test_english_chat_needs_no_ai_and_asks_the_questions_in_order(client, fake):
    _, link = setup(client)
    client.cookies.clear()  # the client has no account
    r = client.post(f"/api/c/{link['token']}/chat/start", json={"language": "en"})
    assert r.status_code == 200
    body = r.json()
    assert body["freelancer"] == "Asha" and body["translated"] is False and body["version"] == 1
    assert [q["id"] for q in body["questions"]] == ["q-deadline", "q-pages", "q-call"]  # most important first
    assert body["questions"][0]["options"][1] == {"value": "2–3 weeks", "label": "2–3 weeks"}
    assert body["questions"][0]["text"] == body["questions"][0]["original"]
    assert ai_calls(fake, "translator") == []
    assert "[phone]" not in r.text and "logo" not in r.text  # nothing of the request or the brief


def test_a_hindi_chat_is_translated_once_checked_and_masked(client, fake):
    table = dict(HINDI)
    table["q-pages"] = ("आपको कौन-से पेज चाहिए?", ["होम"])  # an option went missing: this question stays English
    fake.script["translator"] = translator(table)
    _, link = setup(client)
    client.cookies.clear()
    body = client.post(f"/api/c/{link['token']}/chat/start", json={"language": "hi"}).json()
    q1, q2, q3 = body["questions"]
    assert body["translated"] is True
    assert q1["text"] == HINDI["q-deadline"][0] and q1["original"] == QUESTIONS[0]["text"]
    assert q1["options"][0] == {"value": "Within 1 week", "label": "1 हफ़्ते में"}  # saved in the freelancer's words
    assert q2["text"] == "Which pages do you need?" and q2["options"][0]["label"] == "Home"
    sent = ai_calls(fake, "translator")[0]["input"]
    assert "98765" not in sent and "[phone]" in sent  # masked before the AI saw it
    # reopening the chat costs no new AI call
    client.post(f"/api/c/{link['token']}/chat/start", json={"language": "hi"})
    assert len(ai_calls(fake, "translator")) == 1


def test_a_translation_that_drops_the_clients_quoted_words_is_not_used(client, fake):
    table = dict(HINDI)
    table["q-deadline"] = ("आपको यह कब चाहिए? आपने जल्दी लिखा था।", HINDI["q-deadline"][1])  # “quickly” lost
    fake.script["translator"] = translator(table)
    _, link = setup(client)
    body = client.post(f"/api/c/{link['token']}/chat/start", json={"language": "hi"}).json()
    assert body["questions"][0]["text"] == QUESTIONS[0]["text"]
    assert body["questions"][1]["text"] == HINDI["q-pages"][0]


def test_when_the_ai_fails_the_client_gets_the_form(client, fake):
    fake.script["translator"] = LLMError("down")
    _, link = setup(client)
    client.cookies.clear()
    r = client.post(f"/api/c/{link['token']}/chat/start", json={"language": "te"})
    assert r.status_code == 503 and "form" in r.json()["detail"]
    assert client.get(f"/api/c/{link['token']}").status_code == 200  # the form still opens
    # English never needs the AI
    assert client.post(f"/api/c/{link['token']}/chat/start", json={"language": "en"}).status_code == 200


def test_a_vague_reply_gets_one_follow_up_and_both_replies_are_kept_word_for_word(client):
    pid, link = setup(client)
    client.cookies.clear()
    url = f"/api/c/{link['token']}/chat/reply"
    r = client.post(
        url, json={"version": 1, "question_id": "q-deadline", "reply": "jaldi chahiye bhai", "language": "hinglish"}
    )
    follow = r.json()["follow_up"]
    assert r.json()["saved"] is True and follow["kind"] == "vague" and follow["word"] == "jaldi"
    assert follow["text"] == "Jab aap “jaldi” bolte ho, toh exactly kya matlab hai?"
    assert {"value": "2–3 weeks", "label": "2–3 hafte"} in follow["options"]
    r = client.post(url, json={"version": 1, "question_id": "q-deadline", "reply": "", "choices": ["2–3 weeks"],
                               "follow_up": True, "language": "hinglish"})  # fmt: skip
    assert r.json() == {"saved": True, "follow_up": None}
    # at most one follow-up: a second one is refused
    again = client.post(url, json={"version": 1, "question_id": "q-deadline", "reply": "asap", "follow_up": True})
    assert again.status_code == 409

    client.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})
    (row,) = responses(client, pid)
    assert row["channel"] == "chat" and row["language"] == "hinglish" and row["status"] == "received"
    assert row["other"] == "jaldi chahiye bhai — 2–3 weeks"  # the client's words first, then the follow-up
    assert [t["reply"] for t in row["turns"]] == ["jaldi chahiye bhai", ""]
    assert row["turns"][0]["asked"] == QUESTIONS[0]["text"] and row["turns"][1]["choices"] == ["2–3 weeks"]
    # nothing is Confirmed until the freelancer accepts it
    saved = client.get(f"/api/projects/{pid}").json()["state"]["review"]["items"]
    assert not any("jaldi" in (i.get("quote") or "") and i["label"] == "confirmed" for i in saved)
    assert client.get(f"/api/projects/{pid}").json()["status"] == "client_answered"


@pytest.mark.parametrize(
    ("reply", "choices", "not_sure", "language", "kind"),
    [
        ("ok", [], False, "en", "empty"),
        ("aap dekh lo", [], False, "hinglish", "empty"),
        ("మీ ఇష్టం", [], False, "te", "empty"),
        ("👍", [], False, "en", "empty"),
        ("जल्दी चाहिए", [], False, "hi", "vague"),
        ("make it modern", [], False, "en", "vague"),
        ("home, menu etc", [], False, "en", "more"),
        ("By 20 January, before the opening", [], False, "en", None),
        ("yes", [], False, "en", None),
        ("", ["2–3 weeks"], False, "en", None),  # a ticked option is a decision
        ("asap", ["2–3 weeks"], False, "en", None),
        ("", [], True, "en", None),  # "Not sure yet" is a fine answer
    ],
)
def test_follow_up_rules(reply, choices, not_sure, language, kind):
    follow = chat.follow_up_for(reply, choices, not_sure, language)
    assert (follow.kind if follow else None) == kind
    if follow:
        assert follow.text == chat.FOLLOW_UP_TEXT[kind][language].format(word=follow.word)


def test_an_empty_reply_offers_the_questions_own_options_again(client):
    _, link = setup(client)
    url = f"/api/c/{link['token']}/chat/reply"
    r = client.post(url, json={"version": 1, "question_id": "q-pages", "reply": "anything is fine"}).json()
    assert r["follow_up"]["kind"] == "empty" and r["follow_up"]["use_question_options"] is True
    r = client.post(url, json={"version": 1, "question_id": "q-pages", "choices": ["Menu"], "follow_up": True})
    assert r.json()["saved"] is True


def test_the_summary_is_only_a_suggestion_masked_and_checked(client, fake):
    pid, link = setup(client)
    client.cookies.clear()
    url = f"/api/c/{link['token']}/chat"
    client.post(
        f"{url}/reply", json={"version": 1, "question_id": "q-pages", "reply": "home aur menu, call 98765 43210"}
    )
    client.post(f"{url}/reply", json={"version": 1, "question_id": "q-call", "reply": "haan, sham ko"})

    def summarise(model, user_input):
        ids = [
            a["id"]
            for a in json.loads(user_input.split("<client_replies>")[1].split("</client_replies>")[0])["answers"]
        ]
        return {"summaries": [{"id": ids[0], "summary": "Wants a home page and a menu page."},
                              {"id": ids[1], "summary": "Yes, call after 6 pm."}]}  # fmt: skip

    fake.script["summarizer"] = summarise
    assert client.post(f"{url}/finish", json={"version": 1}).json() == {"summarized": 1}
    sent = ai_calls(fake, "summarizer")[0]["input"]
    assert "98765" not in sent and "[phone]" in sent
    client.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})
    rows = {r["question_id"]: r for r in responses(client, pid)}
    assert rows["q-pages"]["suggestion"] == "Wants a home page and a menu page."
    assert rows["q-pages"]["other"] == "home aur menu, call 98765 43210"  # the exact words are the answer
    assert rows["q-call"]["suggestion"] is None  # "6 pm" is a number the client never wrote: dropped
    assert all(r["status"] == "received" for r in rows.values())
    # finishing again asks the AI only about answers with no summary yet; when the AI fails nothing is lost
    fake.script["summarizer"] = LLMError("down")
    client.cookies.clear()
    assert client.post(f"{url}/finish", json={"version": 1}).json() == {"summarized": 0}


def test_stale_pages_cancelled_links_and_accepted_answers(client):
    pid, link = setup(client)
    url = f"/api/c/{link['token']}/chat/reply"
    first = client.post(url, json={"version": 1, "question_id": "q-pages", "reply": "home and menu"})
    assert first.json()["saved"] is True
    row = responses(client, pid)[0]
    lid = client.get(f"/api/projects/{pid}/links").json()[0]["id"]
    client.post(f"/api/projects/{pid}/links/{lid}/responses/{row['id']}", json={"action": "accept"})
    # an accepted answer can't be overwritten from the chat
    assert client.post(url, json={"version": 1, "question_id": "q-pages", "reply": "only home"}).json() == {
        "saved": False,
        "follow_up": None,
    }
    assert client.post(url, json={"version": 2, "question_id": "q-call", "reply": "yes"}).status_code == 409
    assert client.post(url, json={"version": 1, "question_id": "nope", "reply": "yes"}).status_code == 404
    started = client.post(f"/api/c/{link['token']}/chat/start", json={"language": "en"}).json()
    assert "q-pages" not in [q["id"] for q in started["questions"]]  # accepted: not asked again
    client.delete(f"/api/projects/{pid}/links/{lid}")
    assert client.post(url, json={"version": 1, "question_id": "q-call", "reply": "yes"}).status_code == 410


def test_ai_calls_are_limited_per_visitor(client):
    _, link = setup(client)
    for language in ["hi", "te", "hinglish", "hi", "te", "hinglish"]:
        chat._TRANSLATIONS.clear()
        assert client.post(f"/api/c/{link['token']}/chat/start", json={"language": language}).status_code == 200
    chat._TRANSLATIONS.clear()
    assert client.post(f"/api/c/{link['token']}/chat/start", json={"language": "hi"}).status_code == 429


def test_every_fixed_text_exists_in_every_language():
    for kind, texts in chat.FOLLOW_UP_TEXT.items():
        assert set(texts) == {"en", "hi", "te", "hinglish"}, kind
    for v in VAGUE:
        for option in v.options:
            assert set(chat.OPTION_TEXT[option]) == {"hi", "te", "hinglish"}, option


def test_old_database_gets_the_chat_columns(tmp_path):
    db = Database(f"sqlite:///{tmp_path / 'old.db'}")
    db.create_tables()
    with db.engine.begin() as conn:
        conn.execute(text("DROP TABLE client_responses"))
        conn.execute(text("CREATE TABLE client_responses (id VARCHAR(32) PRIMARY KEY, link_id VARCHAR(32), "
                          "question_id VARCHAR(80), version INTEGER, choices JSON, other VARCHAR(1000), "
                          "not_sure BOOLEAN, submitted_at DATETIME, status VARCHAR(30), reason VARCHAR(300), "
                          "events JSON)"))  # fmt: skip
        conn.execute(text("INSERT INTO client_responses VALUES ('r1', 'l1', 'q1', 1, '[]', 'soon', 0, "
                          "'2026-12-01', 'received', NULL, '[]')"))  # fmt: skip
    db.create_tables()
    db.create_tables()  # running twice is safe
    with db.engine.connect() as conn:
        row = conn.execute(text("SELECT id, other, channel, language, turns, suggestion FROM client_responses")).one()
    assert tuple(row) == ("r1", "soon", "form", None, None, None)
