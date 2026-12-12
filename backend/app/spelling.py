"""FR-38 spelling help: code (no AI) spots misspelt, short and Hinglish words, e.g. "webiste → website".

The client's words are NEVER changed: quotes, sentence numbers and Evidence Lock keep using the original text.
The hints are only a reading aid shown beside the message and given to the extractor. To stay safe with names and
brands (a plain spell checker turns "priya" into "oriya" and "zomato" into "tomato"), a misspelling is suggested only
for the usual typing slips: two neighbouring letters swapped, one letter left out, or one letter typed twice; never a
changed letter. Capitalised words inside a sentence (names, brands), words with digits and short words are skipped.
"""

import re
from functools import lru_cache

from .schemas import AidKind, ReadingAid, Sentence

# Short forms people use in chats. Checked in any letter case ("ASAP", "Pls").
SHORT_FORMS = {
    "pls": "please",
    "plz": "please",
    "plzz": "please",
    "pl": "please",
    "asap": "as soon as possible",
    "u": "you",
    "ur": "your",
    "thx": "thanks",
    "thnx": "thanks",
    "tnx": "thanks",
    "msg": "message",
    "msgs": "messages",
    "abt": "about",
    "pic": "picture",
    "pics": "pictures",
    "approx": "approximately",
    "govt": "government",
    "appt": "appointment",
    "qty": "quantity",
    "amt": "amount",
    "btw": "by the way",
    "pvt": "private",
    "reqd": "required",
    "wud": "would",
    "cud": "could",
    "shud": "should",
    "gud": "good",
    "wid": "with",
    "bcoz": "because",
    "bcz": "because",
    "coz": "because",
    "cuz": "because",
    "tmrw": "tomorrow",
    "tmr": "tomorrow",
    "nd": "and",
    "hv": "have",
    "ecom": "e-commerce",
    "ppl": "people",
    "wk": "week",
    "wks": "weeks",
    "yrs": "years",
    "mins": "minutes",
    "hrs": "hours",
    "frnd": "friend",
    "acc": "account",
    "nxt": "next",
}

# Common Hinglish words in client chats, with their meaning. Words that are also English ("log", "din", "banana")
# are left out on purpose.
HINGLISH = {
    "jaldi": "quickly",
    "chahiye": "need / want",
    "chaahiye": "need / want",
    "sasta": "cheap",
    "saste": "cheap",
    "sasti": "cheap",
    "accha": "good / nice",
    "acha": "good / nice",
    "achha": "good / nice",
    "achchha": "good / nice",
    "thoda": "a little",
    "thodi": "a little",
    "abhi": "now",
    "kal": "tomorrow (or yesterday)",
    "nahi": "no / not",
    "nahin": "no / not",
    "mujhe": "I / me",
    "humein": "we / us",
    "hume": "we / us",
    "kitna": "how much",
    "kitne": "how many",
    "paisa": "money",
    "paise": "money",
    "dukaan": "shop",
    "dukan": "shop",
    "kaam": "work",
    "mahina": "month",
    "mahine": "months",
    "hafta": "week",
    "hafte": "weeks",
    "sundar": "beautiful",
    "badiya": "great",
    "badhiya": "great",
    "banwana": "get it made",
    "banwani": "get it made",
    "banwani hai": "get it made",
    "karo": "do",
    "karna": "to do",
    "saath": "with",
    "pehle": "before / first",
    "baad": "after",
    "lekin": "but",
    "zaroor": "definitely",
    "bilkul": "absolutely",
    "chalega": "will do / is fine",
    "jitna": "as much as",
    "sab": "all",
    "aur": "and",
    "bhi": "also",
}

# Well-known misspellings that change a letter (the general rule never guesses those).
MISSPELLINGS = {
    "teh": "the",
    "adn": "and",
    "gallary": "gallery",
    "galary": "gallery",
    "ecomerce": "e-commerce",
    "ecommerse": "e-commerce",
    "definately": "definitely",
    "seperate": "separate",
    "untill": "until",
    "calender": "calendar",
    "begining": "beginning",
    "accomodate": "accommodate",
    "occured": "occurred",
    "wich": "which",
    "lgoin": "login",
    "loign": "login",
    "regestration": "registration",
    "registeration": "registration",
    "payement": "payment",
    "paymant": "payment",
    "delivary": "delivery",
    "adres": "address",
    "conatct": "contact",
    "contect": "contact",
    "buisiness": "business",
    "bussiness": "business",
    "resturant": "restaurant",
    "restaraunt": "restaurant",
    "appoinment": "appointment",
    "apointment": "appointment",
    "notifcation": "notification",
    "notofication": "notification",
    "proffesional": "professional",
    "profesional": "professional",
}

# Words of the trade that a general dictionary doesn't know. Never "corrected".
KNOWN = """
app apps website websites webapp homepage landing signup signin login logout otp upi gpay paytm phonepe razorpay
stripe paypal cashfree instamojo whatsapp insta instagram facebook youtube linkedin google gmail shopify woocommerce
wordpress wix figma canva photoshop chatbot admin dashboard ecommerce cms seo ui ux api apis pdf faq faqs crm erp
emi cod gst kyc qr android ios iphone ipad playstore appstore saas b2b b2c backend frontend frontend fullstack
devops hosting domain subdomain godaddy hostinger aws vercel netlify firebase mongodb mysql postgres react nextjs
flutter kotlin swift javascript typescript python django laravel php html css bootstrap tailwind ecom startup
startups swiggy zomato zepto blinkit flipkart amazon myntra meesho nykaa ola uber rapido jio airtel
wishlist checkout dropdown popup popups chatbox inbox online offline emoji emojis selfie reels hashtag hashtags
tech techfest fest hackathon edtech fintech webinar webinars ecommerce workflow workflows timeline timelines
""".split()

# British spellings, the usual ones in India: never "corrected" to American ("centre" is right).
BRITISH = """
centre centres theatre theatres metre metres litre litres fibre programme programmes catalogue catalogues colour
colours colourful favourite favourites organise organised organisation organisations realise realised customise
customised licence cheque cheques jewellery enrol enrolment travelling cancelled cancelling labelled modelling
behaviour neighbour neighbourhood honour labour analyse analysed apologise optimise optimised prioritise
recognise summarise visualise authorise categorise personalise personalised minimise maximise utilise defence
grey tyre tyres storey aluminium mould judgement ageing practise counselling counsellor fulfil fulfilment
""".split()

WORD = re.compile(r"[A-Za-z][A-Za-z']*[A-Za-z]|[A-Za-z]")
MASK = re.compile(r"\[(?:phone|email)\]")
MIN_FREQUENCY = 1e-6  # the suggestion must be a common word


@lru_cache(maxsize=1)
def _checker():
    from spellchecker import SpellChecker  # loaded once, only when first needed

    checker = SpellChecker(distance=1)
    checker.word_frequency.load_words(KNOWN)
    checker.word_frequency.load_words(BRITISH)
    checker.word_frequency.load_words(HINGLISH)
    return checker


def typing_slip(written: str, word: str) -> bool:
    """True when `written` is `word` with two neighbouring letters swapped, one letter left out,
    or one letter typed twice. A changed letter (how names turn into other words) is never a slip."""
    if len(written) == len(word):
        diff = [i for i, (a, b) in enumerate(zip(written, word, strict=True)) if a != b]
        return (
            len(diff) == 2
            and diff[1] == diff[0] + 1
            and written[diff[0]] == word[diff[1]]
            and written[diff[1]] == word[diff[0]]
        )
    if len(written) + 1 == len(word):  # one letter left out
        return any(word[:i] + word[i + 1 :] == written for i in range(len(word)))
    if len(written) == len(word) + 1:  # one letter typed twice
        return any(
            written[:i] + written[i + 1 :] == word and i > 0 and written[i] == written[i - 1]
            for i in range(len(written))
        )
    return False


def _spelling(word: str) -> str | None:
    if len(word) < 4 or word in KNOWN or word in BRITISH:
        return None
    checker = _checker()
    if word in checker:
        return None
    options = [c for c in checker.candidates(word) or () if c != word and typing_slip(word, c)]
    options = [c for c in options if c in KNOWN or checker.word_usage_frequency(c) >= MIN_FREQUENCY]
    if not options:
        return None
    # a word of the trade first ("logn" is "login", not "long"), then a letter left out over an extra one,
    # then the most common word
    return max(options, key=lambda c: (c in KNOWN, len(c) >= len(word), checker.word_usage_frequency(c)))


def _aid(token: str, first_in_sentence: bool) -> tuple[str, AidKind] | None:
    low = token.lower()
    if token.isupper() and len(token) > 1:  # ALL CAPS: only a short form ("ASAP"); anything else may be a name
        return (SHORT_FORMS[low], "short") if low in SHORT_FORMS else None
    if token != low and not (first_in_sentence and token[1:] == low[1:]):
        return None  # a capital inside a sentence: a name or a brand ("Sundar Sweets"), never "corrected"
    if low in SHORT_FORMS:
        return SHORT_FORMS[low], "short"
    if low in HINGLISH:
        return HINGLISH[low], "hinglish"
    if low in MISSPELLINGS:
        return MISSPELLINGS[low], "spelling"
    fixed = _spelling(low)
    return (fixed, "spelling") if fixed else None


def find_aids(sentences: list[Sentence], off: set[str] | frozenset[str] = frozenset()) -> list[ReadingAid]:
    """Every likely misspelling, short form or Hinglish word, once each, in order of first use.
    `off` = words the user switched off (lower case)."""
    found: dict[str, ReadingAid] = {}
    for s in sentences:
        text = MASK.sub(" ", s.text)
        tokens = [m for m in WORD.finditer(text) if not _touches_digit(text, m)]
        for n, m in enumerate(tokens):
            token = m.group(0).strip("'")
            key = token.lower()
            if key in off:
                continue
            if key in found:
                if s.id not in found[key].sentence_ids:
                    found[key].sentence_ids.append(s.id)
                continue
            aid = _aid(token, n == 0)
            if aid:
                found[key] = ReadingAid(word=token, suggestion=aid[0], kind=aid[1], sentence_ids=[s.id])
    return list(found.values())[:40]


def _touches_digit(text: str, m: re.Match[str]) -> bool:
    """ "20k", "2nd", "b4": words glued to a number are left alone."""
    before = text[m.start() - 1] if m.start() > 0 else ""
    after = text[m.end()] if m.end() < len(text) else ""
    return before.isdigit() or after.isdigit()


def aid_block(aids: list[ReadingAid]) -> str:
    """The reading aid for the extractor, outside the client's text. It never changes what may be quoted."""
    if not aids:
        return ""
    lines = "\n".join(f"- {a.word} → {a.suggestion}" for a in aids)
    return (
        "\n<reading_aid>\nSpelling help written by code, only to help you understand the message above. "
        "Quotes must still copy the client's ORIGINAL words exactly (quote “webiste”, never “website”).\n"
        f"{lines}\n</reading_aid>"
    )
