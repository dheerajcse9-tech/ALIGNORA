"""Code Referee (FR-4, NFR-1): the AI suggests, code verifies.

Every quote must be found in the original (masked) sentences. Matching ignores case, extra spaces,
curly vs straight quotes and surrounding punctuation. The quote is then replaced by the EXACT words
from the original, so the Evidence Lock highlight always matches.

- Quote found in its sentence → kept.
- Quote found in a different sentence → kept, sentence id corrected (the words do exist).
- Quote not found anywhere → the item is rejected. Its category later becomes Missing, never a guess.
"""

import re
from dataclasses import dataclass

from .schemas import Sentence

_FANCY = str.maketrans({"’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " "})
_EDGE = " \t\"'.,;:!?()[]{}"


def _squash(text: str) -> tuple[str, list[int]]:
    """Lower-case, normalise quotes, collapse spaces; remember where each character came from."""
    out: list[str] = []
    origin: list[int] = []
    for i, ch in enumerate(text.translate(_FANCY)):
        if ch.isspace():
            if not out or out[-1] == " ":
                continue
            out.append(" ")
        else:
            out.append(ch.lower())
        origin.append(i)
    return "".join(out), origin


def find_span(sentence: str, quote: str) -> tuple[int, int] | None:
    """[start, end) of the quote inside the sentence, or None."""
    needle, _ = _squash(quote.strip().strip(_EDGE))
    needle = needle.strip()
    if len(needle) < 2:
        return None
    hay, origin = _squash(sentence)
    # Whole-word match: "app" must not match inside "happy".
    m = re.search(rf"(?<![\w]){re.escape(needle)}(?![\w])", hay)
    if not m:
        return None
    return origin[m.start()], origin[m.end() - 1] + 1


@dataclass
class QuoteCheck:
    sentence_id: str
    exact: str  # the words exactly as written in the original
    moved: bool  # True if the model named the wrong sentence


def check_quote(quote: str, sentence_id: str, sentences: list[Sentence]) -> QuoteCheck | None:
    by_id = {s.id: s for s in sentences}
    order = ([by_id[sentence_id]] if sentence_id in by_id else []) + [s for s in sentences if s.id != sentence_id]
    for s in order:
        span = find_span(s.text, quote)
        if span:
            return QuoteCheck(s.id, s.text[span[0] : span[1]], moved=s.id != sentence_id)
    return None
