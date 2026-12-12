"""Step 1 of the pipeline (FR-2, NFR-4): mask contacts, then split into numbered sentences.

Only the masked text ever reaches an AI model.
"""

import re

from .schemas import Sentence

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
# Indian and international phone numbers: optional +country code, 10+ digits with spaces/dashes.
PHONE = re.compile(r"(?<![\w])(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,11}\d(?![\w])")
URL = re.compile(r"https?://\S+")

# A sentence ends at . ! ? (or several), followed by whitespace. "2.5" and "e.g.x" stay together.
SENTENCE_END = re.compile(r"(?<=[.!?…])\s+")
HAS_WORD = re.compile(r"[^\W_]", re.UNICODE)  # at least one letter or digit (drops emoji-only bits)


def mask_contacts(text: str) -> str:
    text = EMAIL.sub("[email]", text)
    # Protect URLs from the phone pattern (long numeric ids inside links).
    urls: list[str] = []

    def keep(m: re.Match[str]) -> str:
        urls.append(m.group(0))
        return f"\x00{len(urls) - 1}\x00"

    text = URL.sub(keep, text)
    text = PHONE.sub("[phone]", text)
    return re.sub(r"\x00(\d+)\x00", lambda m: urls[int(m.group(1))], text)


def split_sentences(text: str) -> list[str]:
    parts: list[str] = []
    for line in text.splitlines():
        for piece in SENTENCE_END.split(line.strip()):
            piece = re.sub(r"\s+", " ", piece).strip()
            if piece and HAS_WORD.search(piece):
                parts.append(piece)
    return parts


def preprocess(text: str) -> list[Sentence]:
    return [Sentence(id=f"S{n}", text=s) for n, s in enumerate(split_sentences(mask_contacts(text)), start=1)]


def preprocess_parts(parts: list[tuple[str | None, str]]) -> list[Sentence]:
    """FR-37: each part (typed text, or the text of one image) is masked and split on its own, so a sentence
    never runs across two images; numbering carries on (S1..Sn) and each sentence keeps its image's label."""
    out: list[Sentence] = []
    for label, text in parts:
        for piece in split_sentences(mask_contacts(text)):
            out.append(Sentence(id=f"S{len(out) + 1}", text=piece, origin=label))
    return out


def numbered(sentences: list[Sentence]) -> str:
    """The text the models see: one numbered sentence per line."""
    return "\n".join(f"{s.id}: {s.text}" for s in sentences)
