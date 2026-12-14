# 16 — Product roadmap and future development plan (Round 3 submission)

**Who it is for**
- **Freelancers in India:** student developers, solo web and app developers, and designers who get vague requests on WhatsApp and Instagram, often in Hinglish.
- **Small agencies (2–10 people)** who quote fixed prices and lose money on scope creep.
- **Their clients:** shop owners, clinics, coaches and colleges. They are not technical, use their phones, and prefer their own language. They never need an account.

**The rule that never changes:** the AI suggests and code verifies. Nothing is Confirmed without the client's own words.

**Order of work.** Each phase starts from a limit we already state openly, and each has a target we can measure.

## Phase 1 · Jan–Feb 2027 · Prove it with real users
Why first: our biggest honest gaps are no structured tests with outside users, and a gold set where 28 of 40 requests are made up. Nothing after this phase matters if real users can't use it.
- **User tests:** 10 freelancers and 3 small agencies (starting with NIT Andhra Pradesh seniors who freelance, and local agencies) use it on their own client messages. We fix the top 5 problems they hit.
- **Real accuracy set:** 100 real client messages, given with consent and anonymised, each labelled by two people before any run. The results are published on /accuracy next to the current 40.
- **Many users at once:**
  - a paid AI plan with a higher limit than today's 25 calls a minute;
  - a visible "you are 3rd in the queue" message instead of a silent wait;
  - an always-on server (Render's paid plan), so no first visit waits about a minute.
- **What it takes:** about 6 weeks of one developer's time, a consent form and an anonymising step, and roughly ₹3,000–5,000 a month for the server and AI.
- **Done when:**
  - 0 invented facts and labels ≥ 90% on the real messages;
  - 95% of reviews finish in under 20 s with 20 people at once;
  - a first-time user copies a brief with no help.

## Phase 2 · Mar–May 2027 · Fit how freelancers already work
- **Long chats read in parts:** split the message by day, review each part, then merge and de-duplicate the points by code. This removes the 15,000-character limit; today we keep only the newest days that fit.
- **Voice notes and PDFs as input:** voice notes become text through a speech-to-text model (English, Hindi, Telugu). The freelancer checks the text, exactly like images today, so quotes are still checked against text the user saw.
- **WhatsApp Business:** the client answers the questions inside WhatsApp instead of opening a link. Needs Meta business verification and approved message templates.
- **Live payments and invoices:** once registered as a business, Razorpay live mode (needs business KYC), and invoices built by code from the accepted scope and its change requests.
- **What it takes:** a registered business, Meta and Razorpay verification, and about 12 weeks of work. One more developer would help with the WhatsApp side.
- **Done when:** half of all requests start from a chat, screenshot or voice note, and every invoice line traces to the locked scope.

## Phase 3 · Jun–Dec 2027 · Grow
- **Rate hints from the freelancer's own accepted proposals** (for example: "your last 5 shop websites were ₹40,000–60,000"). Never an AI guess at a price.
- **Payment milestones** (advance, design approval, launch) tracked against the locked scope, so a change request also moves the right milestone.
- **More client languages:** Tamil, Kannada, Marathi and Bengali, each proofread by a native speaker, with the same code checks on every translation.
- **An Android app for freelancers** with share-to-ALIGNORA from WhatsApp. The client side stays a no-login link.
- **What it takes:** a team of 2–3, user feedback from Phases 1–2, and Pro income covering the AI and server costs.
- **Done when:** 500 freelancers use it every month, and Pro pays for the AI and servers.

**Business model:** Free keeps the whole review, client links, documents and proposals. Pro (₹499 a month) adds branding, live payments, invoices and rate hints.

**What we will never build:** live co-editing, task assignment, or training our own model on clients' messages.
