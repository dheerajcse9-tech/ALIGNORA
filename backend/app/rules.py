"""Rules that cross-check the AI with plain code (deck slide 21).

1. A vague word (of the same category) inside a Confirmed quote makes the item Unclear, with tick-box options (FR-14).
2. Unclear items get Meaning Picker options from the vague-word list when they have none.
3. A vague word in the text whose category has no item at all becomes an Unclear item
   (catches what the model missed; in a partial result this is the main source of items).
"""

from .categories import LABEL
from .schemas import Item, Sentence
from .vague_words import find_vague


def apply_vague_rules(items: list[Item], sentences: list[Sentence], next_id) -> list[Item]:
    out: list[Item] = []
    for item in items:
        if item.quote and item.label in ("confirmed", "unclear"):
            # Only a vague word of the item's OWN category counts: "modern" makes style unclear,
            # not the deliverable in "a modern website for my café".
            hits = [h for h in find_vague(item.quote) if h.vague.category == item.category]
            if hits:
                hit = hits[0]
                if item.label == "confirmed":
                    item = item.model_copy(
                        update={
                            "label": "unclear",
                            "title": f"{LABEL[item.category]}: “{hit.text}”",
                            "note": f"“{hit.text}” is vague, so this needs the client's confirmation.",
                        }
                    )
                if not item.options and hit.vague.options:
                    item = item.model_copy(update={"options": list(hit.vague.options)})
        out.append(item)

    covered = {i.category for i in out if i.label != "missing"}
    for s in sentences:
        for hit in find_vague(s.text):
            cat = hit.vague.category
            if cat in covered:
                continue
            covered.add(cat)
            out.append(
                Item(
                    id=next_id(),
                    label="unclear",
                    category=cat,
                    title=f"{LABEL[cat]}: “{hit.text}”",
                    quote=hit.text,
                    sentence_ids=[s.id],
                    options=list(hit.vague.options),
                    note="Flagged by the vague-word check.",
                )
            )
    return out
