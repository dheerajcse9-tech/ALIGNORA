"""Follow-up decisions (FR-28): a feature the client asks for brings its own open decisions.

Example: "customers pay online" → which payment methods? which payment provider? what about refunds?
These are NOT things the client said. They are decisions the freelancer still needs, shown as Missing
"follow-up" points with the client's words that made them relevant (`because`). Never Confirmed.

Plain code, no AI: free, fast, testable, and it works in a partial result too.
- A trigger only counts in a sentence that doesn't rule the feature out ("no online payment")
  and isn't a maybe ("might need an app in the future").
- A decision the message already answers is skipped ("UPI" answers "payment methods").
- A decision outside what the client agreed is skipped (FR-33): "cash on delivery only" needs no payment provider,
  "pickup from the shop only" needs no shipping.
- When two decisions overlap, only the broader one is asked ("where and how do you ship?" covers "who delivers?").
- Sentences that give orders to the AI (NFR-8) never trigger anything.
"""

import re
from dataclasses import dataclass
from typing import Literal

from .schemas import Because, Category, Item, Sentence

Priority = Literal["essential", "important", "refinement"]
Kind = Literal["functional", "technical", "content", "planning"]  # FR-33


@dataclass(frozen=True)
class Decision:
    id: str  # stable, e.g. "payment-methods"; the item id is f"f-{id}"
    title: str  # plain name of the open decision
    category: Category  # where it belongs in the brief
    question: str  # plain question for the client
    why: str  # why the answer matters
    priority: Priority
    answered_by: str | None = None  # regex: if the message matches, the client already answered it
    options: tuple[str, ...] = ()
    kind: Kind = "functional"  # FR-33
    ruled_out: str | None = None  # regex: the message puts this outside the agreed scope, so it isn't asked
    covers: tuple[str, ...] = ()  # narrower decisions this one already asks about


@dataclass(frozen=True)
class Trigger:
    name: str  # what the client asked for, in plain words
    pattern: str  # regex over one sentence
    decisions: tuple[Decision, ...]


# The client pays only in person: no online payment set-up is needed (FR-33).
OFFLINE_ONLY = (
    r"\b(cash on delivery only|only cash on delivery|cod only|only cod|no online payments?|"
    r"pay(ment)? (only )?(on|at) (delivery|pick ?up|the (shop|store|counter))|pay(ment)? in person)\b"
)
# Nothing is shipped: customers collect, or the products are digital (FR-33).
NO_SHIPPING = (
    r"\b(pick ?up only|only pick ?up|self[- ]pick ?up|no (home )?delivery|we don'?t deliver|"
    r"collect (it |them |orders? )?from (the|our|my) (shop|store)|digital (products?|downloads?)|downloads? only)\b"
)

PAYMENT_METHODS = Decision(
    "payment-methods",
    "Payment methods",
    "features",
    "Which ways should customers be able to pay?",
    "Each payment method changes the setup work and the fees",
    "essential",
    r"\b(upi|cards?|credit card|debit card|net ?banking|cod|cash on delivery|wallets?|gpay|google pay)\b",
    ("UPI", "Cards", "Net banking", "Cash on delivery"),
    kind="functional",
)
PAYMENT_PROVIDER = Decision(
    "payment-provider",
    "Payment provider and account",
    "responsibilities",
    "Do you already have a payment provider (like Razorpay or PayU), or should I set one up?",
    "The provider decides fees, set-up time, security checks and whose account receives the money",
    "essential",
    r"\b(razorpay|stripe|payu|paytm|cashfree|phonepe|ccavenue|paypal|instamojo|merchant account)\b",
    ("I have one", "Please set one up", "Not sure yet"),
    kind="technical",
    ruled_out=OFFLINE_ONLY,
)
REFUNDS = Decision(
    "refunds",
    "Failed payments and refunds",
    "features",
    "If a payment fails or someone wants their money back, what should happen?",
    "Refund rules are often forgotten and cause disputes later",
    "refinement",
    r"\brefunds?\b",
    kind="functional",
    ruled_out=OFFLINE_ONLY,
)
LOGIN_METHOD = Decision(
    "login-method",
    "How people log in",
    "features",
    "How should people log in?",
    "Each login method is separate work (OTP needs an SMS service)",
    "important",
    r"\b(otp|google (log ?in|sign ?in)|password)\b",
    ("Phone OTP", "Email and password", "Google account"),
    kind="technical",
)
ROLES = Decision(
    "roles",
    "Who can see and do what",
    "users",
    "Which kinds of users are there, and what can each one see or change?",
    "Every role with different access is extra screens and checks",
    "important",
    r"\b(admin|roles?|permissions?)\b",
    kind="functional",
)
ACCOUNT_RECOVERY = Decision(
    "account-recovery",
    "Forgotten password or lost access",
    "features",
    "If someone forgets their password or loses their phone, how should they get back in?",
    "Without it, every lost login becomes a support request to you",
    "refinement",
    r"\b(forgot|forgotten|reset|recover)\b",
    kind="technical",
)
DELIVERY_PARTNER = Decision(
    "delivery-partner",
    "Who delivers the orders",
    "responsibilities",
    "Who will deliver the orders: your own staff, or a courier service?",
    "A courier service needs its own set-up and changes how tracking works",
    "important",
    r"\b(shiprocket|delhivery|blue ?dart|dtdc|ekart|india post|courier|own (staff|delivery|delivery boys)|"
    r"we (will |'ll |ll )?(do|handle|manage) (the )?(home )?deliver(y|ies))\b",
    ("Own staff", "A courier service", "Not sure yet"),
    kind="technical",
    ruled_out=NO_SHIPPING,
)
TRACKING_DETAIL = Decision(
    "tracking-detail",
    "What order tracking shows",
    "features",
    "When customers track an order, what should they see: just the status, or live location?",
    "Live location is much more work than status updates",
    "refinement",
    r"\b(live (location|tracking)|status updates?)\b",
    ("Status updates", "Live location"),
    kind="functional",
    ruled_out=NO_SHIPPING,
)
CATALOGUE = Decision(
    "catalogue",
    "Products: how many, and sizes or colours",
    "content",
    "Roughly how many products will you sell, and do they come in sizes or colours?",
    "The number of products and their variants sets the size of the store",
    "essential",
    r"\b(\d[\d,]*\s+(products|items|designs|sarees)|sizes?|colou?rs? (options|variants)|variants?)\b",
    ("Under 50", "50–500", "Over 500"),
    kind="content",
)
STOCK = Decision(
    "stock",
    "Who adds products and updates stock",
    "responsibilities",
    "After launch, who will add new products and update the stock: you or me?",
    "Decides whether you need an easy admin panel and training",
    "important",
    r"\b(stock|inventory)\b",
    ("I will", "You (the freelancer)", "Not sure yet"),
    kind="content",
)
NOTIFY_CHANNEL = Decision(
    "notify-channel",
    "How notifications are sent",
    "features",
    "How should people be notified?",
    "Each channel (SMS, WhatsApp, email, app) is separate set-up and may cost per message",
    "important",
    r"\b(sms|whatsapp|e-?mails?|push notifications?)\b",
    ("App notification", "SMS", "WhatsApp", "Email"),
    kind="technical",
)
BOOKING_RULES = Decision(
    "booking-rules",
    "Booking rules",
    "features",
    "What can people book, how far ahead, and can they cancel?",
    "Booking rules decide the screens and the checks needed",
    "important",
    r"\b(cancel|cancellation|in advance|days ahead)\b",
    kind="functional",
)
APP_STORES = Decision(
    "app-stores",
    "Publishing on the app stores",
    "responsibilities",
    "Should the app be published on the Play Store / App Store, and under whose developer account?",
    "Store accounts cost money and take days to approve, so this affects the timeline",
    "important",
    r"\b(play ?store|app ?store|developer account)\b",
    ("Your account", "My account", "Not sure yet"),
    kind="technical",
)
DESIGN_FILES = Decision(
    "design-files",
    "File formats and source files",
    "done",
    "Which file formats do you need, and do you want the editable source files?",
    "Source files and print-ready formats are extra work and part of what you hand over",
    "important",
    r"\b(png|svg|pdf|jpe?g|ai file|psd|figma|source files?|print[- ]ready|vector)\b",
    ("PNG / JPG", "SVG / vector", "Print-ready PDF", "Editable source files"),
    kind="planning",
)
USAGE_RIGHTS = Decision(
    "usage-rights",
    "Who owns the design",
    "done",
    "After payment, should you fully own the design and its rights?",
    "Ownership and usage rights must be agreed before the work is handed over",
    "refinement",
    r"\b(rights|ownership|copyright|own the)\b",
    kind="planning",
)
VIDEO_LENGTH = Decision(
    "video-length",
    "Video length and where it is posted",
    "deliverable",
    "How long should each video be, and where will it be posted (Instagram, YouTube…)?",
    "Length and platform decide the format, the editing time and the price",
    "essential",
    r"\b(\d+\s*(sec|second|min|minute)s?|instagram|youtube|reels?|shorts)\b",
    ("Under 30 seconds", "1–3 minutes", "Longer"),
    kind="functional",
)
FOOTAGE = Decision(
    "footage",
    "Who provides footage and music",
    "responsibilities",
    "Who provides the footage, music and voice-over?",
    "Missing footage or music licences are the usual cause of video delays",
    "important",
    r"\b(footage|stock video|voice ?over|music)\b",
    ("I will", "You (the freelancer)", "Not sure yet"),
    kind="content",
)
SUBTITLES = Decision(
    "subtitles",
    "Subtitles and language",
    "deliverable",
    "Do you need subtitles, and in which languages?",
    "Subtitles in each language are extra work",
    "refinement",
    r"\b(subtitles?|captions?)\b",
    ("No subtitles", "English", "Hindi", "Other"),
    kind="functional",
)
DATA_SOURCE = Decision(
    "data-source",
    "Where the data comes from",
    "content",
    "Where will the numbers come from, and who can give me access to them?",
    "Getting access to the data is often the slowest part of a dashboard",
    "essential",
    r"\b(excel|google sheets?|spreadsheet|database|api|tally)\b",
    ("A file you share", "Software you already use", "Not sure yet"),
    kind="technical",
)
DATA_REFRESH = Decision(
    "data-refresh",
    "How often the numbers update",
    "features",
    "How often should the numbers update?",
    "Live data needs a different set-up than a daily or weekly update",
    "refinement",
    r"\b(real[- ]time|live data|daily|weekly|monthly|every (day|hour|week))\b",
    ("Live", "Daily", "Weekly"),
    kind="technical",
)

SHIPPING = Decision(
    "shipping",
    "Shipping: where, and by whom",
    "features",
    "Where will you deliver (your city or all of India), and through a courier or your own staff?",
    "Delivery areas and the courier decide shipping charges, set-up work and how tracking works",
    "important",
    r"\b(pan[- ]india|all over india|across india|anywhere in india|only in [A-Z]\w+|(in|within) (the|our|my) city|"
    r"shiprocket|delhivery|blue ?dart|dtdc|ekart|india post|free shipping|shipping charges?|delivery charges?)\b",
    ("My city only", "All of India", "A courier service", "Own staff"),
    kind="functional",
    ruled_out=NO_SHIPPING,
    covers=("delivery-partner",),
)
RETURNS = Decision(
    "returns",
    "Cancellations, returns and exchanges",
    "features",
    "Can customers cancel, return or exchange an order? If yes, within how many days?",
    "Return rules change the order flow and cause disputes when they are left unclear",
    "important",
    r"\b(returns?|exchanges?|cancell?(ations?|ed|ing)?|refunds?)\b",
    ("No returns", "Exchange only", "Returns within 7 days"),
    kind="functional",
    covers=("refunds",),
)
CHECKOUT = Decision(
    "checkout",
    "Checkout: account or guest",
    "features",
    "Should customers be able to order without creating an account?",
    "Guest checkout is quicker for buyers; accounts need login screens and password resets",
    "important",
    r"\b(guest checkout|without (an |creating an |making an )?account|(log ?in|sign ?up|account) (to|before) "
    r"(buy|order|check ?out)|(check ?out|order|buy|shop) as (a )?guests?|guest (users?|orders?|mode))\b",
    ("Yes, guest checkout", "Account needed", "Not sure yet"),
    kind="functional",
)

# Patterns are matched case-insensitively against one sentence at a time.
TRIGGERS: tuple[Trigger, ...] = (
    Trigger(
        "online payments",
        r"\b(online|upi|card|net ?banking)\s+payments?\b|\bpayments?\s+(online|gateway|through|via|by|se)\b"
        r"|\bpay\s+online\b|\bcheckout\b|\bupi\b|\baccept(ing)?\s+payments?\b|\bmake\s+(online\s+)?payments?\b"
        r"|\bpayment\s+(gateway|options?)\b"
        r"|\b(students|customers|users|buyers|people|members|clients|parents|guests)\s+"
        r"(can\s+|should\s+|will\s+|must\s+|to\s+)?(pay|paying|make\s+payments?)\b"
        # Hinglish (FR-18): "payment online lena hai", "pay kar sake", "online paise"
        r"|\bpay(ment)?\s+kar\s+(sake|sakein|saken|sakte|paye|payein)\b|\bonline\s+paise\b|\bpayment\s+(lena|le\s+sake)\b",
        (PAYMENT_METHODS, PAYMENT_PROVIDER, REFUNDS),
    ),
    Trigger(
        "login",
        r"\blog ?in\b|\blogins?\b|\bsign ?(in|up)\b|\buser accounts?\b|\bcreate (an |their )?accounts?\b"
        r"|\baccount\s+bana\w*\b",
        (LOGIN_METHOD, ROLES, ACCOUNT_RECOVERY),
    ),
    Trigger(
        "order delivery",
        # "delivery" alone is often the project's delivery date, so only order/food/home delivery counts
        r"\bshipping\b|\b(home|food|order|product|parcel|doorstep|grocery)\s+deliver(y|ies)\b"
        r"|\bdeliver(y|ies)?\s+(to|of)\s+(customers|orders|products|food|groceries)\b"
        r"|\bghar\s+(tak|pe|par)\s+deliver\w*\b",
        (DELIVERY_PARTNER,),
    ),
    Trigger(
        # Only when the client asks for tracking: delivery alone must not suggest they want it.
        "order tracking",
        r"\btrack(ing)?\s+(their\s+|the\s+|my\s+)?(orders?|deliver(y|ies))\b|\b(order|delivery|live)\s+tracking\b",
        (DELIVERY_PARTNER, TRACKING_DETAIL),
    ),
    Trigger(
        "an online store",
        r"\bonline\s+(store|shop|dukaan)\b|\be-?commerce\b|\bsell\s+(my\s+|our\s+)?(products|online|items)\b"
        r"|\bbuy\s+(our\s+|my\s+|the\s+)?products\b|\bproduct catalog(ue)?\b|\badd to cart\b|\bshopping cart\b"
        r"|\b(like|similar to)\s+(myntra|amazon|flipkart|meesho|nykaa|ajio)\b"
        r"|\b(order|buy|shop)\w*\s+(\w+\s+){0,2}online\b"
        r"|\bonline\s+bech\w*\b|\bonline\s+(order|mangwa)\w*\b",
        (CATALOGUE, STOCK, PAYMENT_METHODS, PAYMENT_PROVIDER, SHIPPING, RETURNS, CHECKOUT),
    ),
    Trigger(
        "notifications",
        r"\bnotifications?\b|\bnotify\b|\breminders?\b|\balerts?\b|\b(message|msg|sms)\s+(aaye|aye|jaye|jaaye|bheje?)\b",
        (NOTIFY_CHANNEL,),
    ),
    Trigger(
        "bookings",
        r"\bbookings?\b|\bbook\s+(a|an|their|appointments?|slots?|tables?|rooms?|sessions?)\b|\bappointments?\b"
        r"|\breservations?\b|\bslots?\b",
        (BOOKING_RULES,),
    ),
    Trigger(
        "a mobile app",
        r"\b(mobile|android|ios|iphone)\s+apps?\b|\bplay ?store\b|\bapp ?store\b",
        (APP_STORES,),
    ),
    Trigger(
        "a logo or brand design",
        # A design the client wants MADE ("I'll send the logo" is the client providing one, not a request)
        r"\blogo\s+(design|banana|bana\w*)\b|\bbranding\b|\bbrand identity\b"
        r"|\b(design|create|make|need|want|chahiye|redesign)\w*\s+(a\s+|an\s+|new\s+|my\s+|our\s+|some\s+)*"
        r"(logo|poster|banner|flyer|visiting card|brochure)s?\b",
        (DESIGN_FILES, USAGE_RIGHTS),
    ),
    Trigger(
        "videos",
        r"\bvideos?\b(?!\s+calls?)|\breels?\b|\byoutube shorts\b",
        (VIDEO_LENGTH, FOOTAGE, SUBTITLES),
    ),
    Trigger(
        "a dashboard or reports",
        r"\bdashboards?\b|\banalytics\b|\b(sales|monthly|weekly|daily|business)\s+reports?\b",
        (DATA_SOURCE, DATA_REFRESH),
    ),
)

# A word that rules the feature out, a little before it in the same sentence ("we don't want customers paying").
NEGATION = re.compile(r"\b(no|not|don'?t|do not|doesn'?t|does not|without|never|nahi|nahin|mat)\b[^.]{0,40}$", re.I)
# A maybe ("might also need an app in the future") is not a request yet: ask about it once it is decided.
HEDGE = re.compile(r"\b(might|maybe|perhaps|possibly|in (the )?future|later on|someday|shayad|baad mein)\b", re.I)
PLACEHOLDER = re.compile(r"\[(email|phone)\]", re.I)  # masked contacts must not look like "email" the channel


# Hinglish puts the "no" after the feature: "online payment nahi chahiye", "login nahi rakhna".
NEGATION_AFTER = re.compile(
    r"^\s*(\w+\s+){0,2}(nahi|nahin|nai)\s+(chahiye|chaiye|chahie|karna|rakhna|lena|hona|dena|hai)\b"
    r"|^\s*(\w+\s+){0,2}mat\s+(karo|rakho|dalo|daalo)\b",
    re.I,
)


def _negated(sentence: str, start: int, end: int | None = None) -> bool:
    if NEGATION.search(sentence[:start]):
        return True
    return end is not None and bool(NEGATION_AFTER.search(sentence[end:]))


@dataclass(frozen=True)
class Found:
    trigger: Trigger
    quote: str  # the client's exact words that matched
    sentence_id: str


def find_triggers(sentences: list[Sentence], skip: set[str] | frozenset[str] = frozenset()) -> list[Found]:
    """Each trigger once, at its first non-negated mention, in reading order."""
    found: list[Found] = []
    for t in TRIGGERS:
        rx = re.compile(t.pattern, re.I)
        for s in sentences:
            if s.id in skip or HEDGE.search(s.text):
                continue
            m = next((m for m in rx.finditer(s.text) if not _negated(s.text, m.start(), m.end())), None)
            if m:
                found.append(Found(t, m.group(0), s.id))
                break
    return found


def add_followups(
    items: list[Item], sentences: list[Sentence], skip: set[str] | frozenset[str] = frozenset()
) -> list[Item]:
    """Append one Missing follow-up item per open decision (de-duplicated, already-answered ones skipped)."""
    text = PLACEHOLDER.sub(" ", " ".join(s.text for s in sentences if s.id not in skip))
    have = {i.decision for i in items if i.decision}
    chosen: list[tuple[Found, Decision]] = []
    for f in find_triggers(sentences, skip):
        for d in f.trigger.decisions:
            if d.id in have or (d.answered_by and re.search(d.answered_by, text, re.I)):
                continue
            if d.ruled_out and re.search(d.ruled_out, text, re.I):
                continue  # outside what the client agreed (FR-33)
            have.add(d.id)
            chosen.append((f, d))
    # A broader decision already asks about a narrower one (and one the review already has counts too).
    covered = {c for _, d in chosen for c in d.covers} | {
        c for i in items if i.decision in DECISIONS for c in DECISIONS[i.decision].covers
    }
    out = list(items)
    for f, d in chosen:
        if d.id in covered:
            continue
        out.append(
            Item(
                id=f"f-{d.id}",
                label="missing",
                category=d.category,
                title=d.title,
                note=f"Needed because the client asked for {f.trigger.name}. Not stated in the message.",
                decision=d.id,
                because=Because(quote=f.quote, sentence_ids=[f.sentence_id], feature=f.trigger.name),
            )
        )
    return out


DECISIONS: dict[str, Decision] = {d.id: d for t in TRIGGERS for d in t.decisions}
