// FR-34: content and progress logic for the Hackathon Demo Guide (/guide).
// Every label quoted here is the real text on screen (checked against the components and a live run on 8 Dec).
// AI wording varies from run to run, so the guide says what to look for, never the exact output.

export type GuideStatus = 'available' | 'partial' | 'later'

export interface GuideStep {
  id: string // also the URL hash: /guide#step-3
  n: number
  title: string
  short: string // the nav label
  minutes: number
  account: boolean // needs a free ALIGNORA account (only the client-link steps)
  goal: string
  sample?: string // a GUIDE_SAMPLES / SAMPLES id to paste
  doThis: string[]
  lookFor: string[]
  why: string
  notes?: string[]
  tryIt: { label: string; to: string }[]
}

export const STEPS: GuideStep[] = [
  {
    id: 'step-1',
    n: 1,
    title: 'Understand the problem ALIGNORA solves',
    short: 'The problem',
    minutes: 2,
    account: false,
    goal: 'See why a vague client message is risky and what ALIGNORA does with it.',
    doThis: [
      'Read the sample client message above. It sounds clear, but try to price it.',
      'Follow the workflow diagram from left to right.',
    ],
    lookFor: [
      'Words that sound like requirements but can’t be built or priced: “modern”, “soon”, “easy for me to manage”.',
      'Decisions the client never mentions: budget, pages, payments, delivery.',
      'Where the AI works and where code has the final word (the blue and green boxes in the diagram).',
    ],
    why:
      'Freelancers guess what the client meant, quote the wrong price and redo work. ALIGNORA shows what is clear, ' +
      'what is vague and what is missing, quoting the client’s own words, and writes the questions to ask first.',
    sample: 'guide-store',
    tryIt: [{ label: 'Open the home page', to: '/' }],
  },
  {
    id: 'step-2',
    n: 2,
    title: 'Open the app and start a review',
    short: 'Start a review',
    minutes: 1,
    account: false,
    goal: 'Run your first review with no account.',
    sample: 'guide-store',
    doThis: [
      'Click “Open with this sample” below (or “New review” in the top bar and paste the text).',
      'Leave “Project type” on “Auto-detect”.',
      'Click “Review request”.',
    ],
    lookFor: [
      'The live steps as they finish: Privacy shield, Extractor AI, Code referee, Gap checker, Checker AI, Question AI, Brief builder. Each shows a real result.',
      'A review usually takes about 10 seconds.',
    ],
    why: 'The core review works without signing in, so anyone can try it straight away.',
    notes: [
      'Best input: a real message with a few facts and a few vague words. Up to 15,000 characters (about 2,500 words).',
      'The free server sleeps when nobody uses it. If you see “Waking up the server…”, the first review can take up to a minute.',
      'Phone numbers and emails are hidden before any AI reads the message.',
    ],
    tryIt: [
      { label: 'Open with this sample', to: '/new?sample=guide-store' },
      { label: 'Start an empty review', to: '/new' },
    ],
  },
  {
    id: 'step-3',
    n: 3,
    title: 'See how requirements are extracted',
    short: 'Extraction',
    minutes: 3,
    account: false,
    goal: 'Check that every point comes from the client’s exact words.',
    sample: 'guide-store',
    doThis: [
      'Stay on the “Review” tab.',
      'Click a quote, or an underlined part of “Client’s message” on the left. The matching words light up on the other side.',
      'Turn on “Show evidence” to see sentence numbers (S1, S2…) and a “How we know” line under each point.',
      'Open “Change label ▾” on any point and try another label.',
    ],
    lookFor: [
      'Three groups: Confirmed (“Clearly said”), Unclear (“Too vague”) and Missing (“Not mentioned”).',
      'One point per feature: a sentence that lists several features is usually split into separate points (for example browsing products, the cart and placing orders).',
      'Each Confirmed or Unclear point has a quote and a sentence number; Confirmed points the second AI agreed with show “Verified by 2 models”.',
      'Each point has a category, such as Deliverable, Features, Style or Deadline.',
      'A label you change gets a “Freelancer assumption” tag: it is never shown as what the client said.',
    ],
    why:
      'A point is Confirmed only when code finds the client’s exact words in the message and a second AI, from a ' +
      'different company, agrees. A quote that can’t be found is dropped, with a warning.',
    tryIt: [{ label: 'Open with the store sample', to: '/new?sample=guide-store' }],
  },
  {
    id: 'step-4',
    n: 4,
    title: 'Read the clarity assessment',
    short: 'Clarity',
    minutes: 2,
    account: false,
    goal: 'See how ready the request is to quote, and why.',
    sample: 'guide-store',
    doThis: [
      'Look at the summary card at the top of the “Review” tab.',
      'In the “Unclear” group, open a vague point and tick one of its options.',
    ],
    lookFor: [
      'A percentage such as “30% ready” with “Don’t quote yet”.',
      'The must-know decisions that are still missing, named one by one (deadline, pages, features, platform and budget are the must-knows).',
      '“The client has settled N of 10 key decisions”.',
      'Vague words (“modern”, “soon”, “easy for me to manage”) are Unclear, with tick options; they are never Confirmed.',
    ],
    why:
      'The percentage is a count, not an AI opinion: key decisions the client settled in their own words, out of 10. ' +
      'Your own edits and picks are marked as your assumption and never raise it.',
    tryIt: [{ label: 'Open with the store sample', to: '/new?sample=guide-store' }],
  },
  {
    id: 'step-5',
    n: 5,
    title: 'See how client questions are generated',
    short: 'Questions',
    minutes: 4,
    account: false,
    goal: 'Check that every question has a reason and the most important come first.',
    sample: 'guide-store',
    doThis: [
      'Open the “Questions” tab.',
      'Read “Ask these first” (the 8 that matter most), then open “Other decisions to clarify”.',
      'Back on the “Review” tab, scroll to “Follow-up decisions”.',
      'Then run the detailed yoga sample (Explore, scenario B) and compare how many questions it gets.',
    ],
    lookFor: [
      'Each question shows a priority (Essential, Important or Refinement) and a kind: Functional clarification, Technical dependency, Content & resources or Project planning.',
      '“Why I’m asking:” with the client’s own words where there are any, and “Blocks:” with the decision it settles.',
      'Deadline, scope, platform and budget come first.',
      'Because the client wants customers to place orders, store decisions appear as follow-ups (for example payment methods, shipping or returns). The exact list depends on the run.',
      'A detailed request gets far fewer questions: ALIGNORA doesn’t ask what the client already answered.',
    ],
    why:
      'Code decides which questions exist, their order and their reason. The AI may only reword questions about the ' +
      'client’s own vague words, and code rejects wording that adds tools the client never mentioned or repeats a question.',
    notes: [
      'Nothing is dropped: every open decision has a question. Use “Move to the shortlist”, edit any text, or “Add your own question”.',
      '“Copy 8 questions” copies the shortlist, ready to paste into a chat.',
    ],
    tryIt: [
      { label: 'Open with the store sample', to: '/new?sample=guide-store' },
      { label: 'Compare: detailed request', to: '/new?sample=guide-detailed' },
    ],
  },
  {
    id: 'step-6',
    n: 6,
    title: 'Catch a client who changes their mind',
    short: 'Conflicts',
    minutes: 3,
    account: false,
    goal: 'See a conflict kept as a record, with both quotes, instead of a silent guess.',
    sample: 'guide-change',
    doThis: [
      'Run this sample: the client first asks for online payment, then says “Actually, I don’t want online payments”.',
      'On the “Review” tab, find “Conflicting statements”.',
      'Open the “Questions” tab: the conflict question is usually first.',
      'Back on the card, try “I’ve decided…” or “Not a conflict”, then “Reopen”.',
    ],
    lookFor: [
      'The type (here “Change of plan”), the status “Not settled” and “Proven by the client’s own words” (found by code). A clash the AI only suggests is shown as “Possible clash the AI noticed”, and only if both quotes really exist.',
      'Both quotes side by side (“… vs …”), a plain explanation and an “Ask:” question.',
      'The payment points stay Unclear: ALIGNORA never picks a winner.',
      'Your own decision is saved as a freelancer assumption, and the history shows who decided what.',
    ],
    why:
      'Choosing one statement silently could put the wrong feature in the quote. Only the client’s accepted answer ' +
      'settles a conflict as the client’s decision.',
    tryIt: [{ label: 'Open with the change-of-mind sample', to: '/new?sample=guide-change' }],
  },
  {
    id: 'step-7',
    n: 7,
    title: 'Start from a screenshot or a WhatsApp chat',
    short: 'Images & WhatsApp',
    minutes: 3,
    account: false,
    goal: 'See that a request can come in the form clients really send it: a screenshot, a photo or a chat export.',
    doThis: [
      'Open “New review”. Under the screenshots box, click “Demo chat screenshot” (a made-up bakery chat), or use “Add images” with your own.',
      'Check the text the AI read from it, correct anything, then click “Review request”.',
      'Start a new review, click “Demo website to copy” and type “Make my clothing store like this” in the message box, then review it.',
      'Start a new review and click “Try a made-up WhatsApp chat” (or “Import WhatsApp chat” with your own export); check the client under “Who is the client?”.',
      'More pictures: under “Or try a picture sample”, or in the library’s “Screenshots & photos”, pick a low, medium or high detail one (a vague chat, a detailed email, a photo of Hinglish notes, two screenshots of one chat).',
    ],
    lookFor: [
      'The text read from each image is shown before anything is reviewed, and you can correct it.',
      'In the client’s message, sentences carry their source, such as “Image 1 · S2”, and every quote is still checked by code against that text.',
      'A website screenshot is described as a design example (what it is, its sections, its look). It is never quoted as the client’s words, “like this” stays Unclear, and a question asks which parts the client wants.',
      'From a WhatsApp export only the client’s messages are used, one per line, and sender names never leave your browser.',
    ],
    why:
      'Clients send screenshots and chats, not tidy emails. ALIGNORA reads them, but the same rule holds: only the ' +
      'client’s own words can be Confirmed.',
    notes: [
      'The AI sees the whole image (the page says so before you add one). It does not store it; phones and emails in the text are hidden before the review.',
      'If the AI is busy, the image is read on your own device instead, and the card says why.',
    ],
    tryIt: [
      { label: 'Open New review', to: '/new' },
      { label: 'Open with two chat screenshots', to: '/new?sample=pic-restaurant' },
    ],
  },
  {
    id: 'step-8',
    n: 8,
    title: 'Build, edit and copy the brief',
    short: 'Brief',
    minutes: 3,
    account: false,
    goal: 'Get a brief that only states what the client confirmed.',
    sample: 'guide-store',
    doThis: [
      'Open the “Brief” tab and click any field to edit it.',
      'Open the “Checklist” tab: tick a deliverable, or “Add a deliverable”.',
      'Click “Copy brief” in the top bar and paste it into Notes, an email or a chat.',
    ],
    lookFor: [
      'Sections: Scope, Features, Content and responsibilities, Platform and hosting, Users, Style, Timeline, Budget and payment, Constraints, Definition of done.',
      'Confirmed values carry their quote and sentence number; everything else reads “To be confirmed”, never a guess.',
      'Your edits are tagged as your assumption, never as client-confirmed.',
      'The copied Markdown also lists what is still to confirm, open follow-up decisions and conflicting statements.',
    ],
    why: 'The brief is a view of the points, built by code. The AI never writes it, so it can’t invent a fact.',
    notes: ['“Copy brief” copies Markdown. For a client-ready PDF, use the “Documents” tab (next step).'],
    tryIt: [{ label: 'Open with the store sample', to: '/new?sample=guide-store' }],
  },
  {
    id: 'step-9',
    n: 9,
    title: 'Hand over two documents: one for the client, one for the developer',
    short: 'Documents',
    minutes: 3,
    account: false,
    goal: 'Turn the review into a Project Scope Document for the client and an SRS for the developer.',
    sample: 'guide-store',
    doThis: [
      'On a finished review, open the “Documents” tab.',
      'Read the “Project Scope Document”, then switch to “SRS”.',
      'Click “Copy as Markdown” or “Download PDF” (your browser’s Save as PDF).',
      'Optional, with an account: “Save as v1”, then share one document on a no-login link.',
    ],
    lookFor: [
      'Only the client’s own words are written as “Agreed”, each with its quote and sentence. Everything else says “To be confirmed”.',
      'Your edits and relabels appear as your suggestion (client document) or “Freelancer assumption” (SRS), never as agreed.',
      'The SRS numbers its requirements FR-001, FR-002… with priority, source, acceptance criteria and status, then open issues and a traceability table.',
      'Both documents come from the same records, so they can never contradict each other.',
    ],
    why:
      'The client and the developer need different documents, but neither may say more than the client agreed. ' +
      'Code builds both from the review; the AI never writes them.',
    notes: ['A saved version never changes; a new save is v2. A share link shows one document of one version, lasts 30 days and can be cancelled.'],
    tryIt: [{ label: 'Open with the store sample', to: '/new?sample=guide-store' }],
  },
  {
    id: 'step-10',
    n: 10,
    title: 'Price the agreed scope in one click',
    short: 'Proposal',
    minutes: 3,
    account: false,
    goal: 'Get a priced proposal where every line quotes what the client asked for.',
    sample: 'guide-store',
    doThis: [
      'Open the “Proposal” tab and click “Use example rates” (or type your own rate card).',
      'Read the lines, then change a price, remove a line or add one.',
      'Click “Copy as Markdown” or “Download PDF”.',
    ],
    lookFor: [
      'One line per agreed page or feature, each with the client’s quote; connections to outside services are priced as integrations.',
      'Unclear and missing points are listed as “Priced once decided”: never guessed, never added to the total.',
      'Shop rules and payment options are “Set up with the work above, at no extra cost”, so nothing is charged twice.',
      'Lines you change are marked as yours.',
    ],
    why: 'Code does the maths from your rate card. The AI never sets a price, so the client can see where every rupee comes from.',
    notes: ['Sending it to the client to accept needs a free account: see step 13.'],
    tryIt: [{ label: 'Open with the store sample', to: '/new?sample=guide-store' }],
  },
  {
    id: 'step-11',
    n: 11,
    title: 'Plan the work',
    short: 'Plan',
    minutes: 2,
    account: false,
    goal: 'See a suggested way of working and an editable delivery plan, chosen from the review’s own numbers.',
    sample: 'guide-store',
    doThis: [
      'Open the “Plan” tab and read “Way of working” and its “Why”.',
      'Change a phase’s days, move a phase up or down, or remove a task.',
      'Optional: tick “Add this plan to the SRS”, then look at the SRS on the “Documents” tab.',
    ],
    lookFor: [
      'The reason quotes real numbers from the review, such as how many decisions are still open.',
      'Open decisions are settled first, in the Clarify phase.',
      'A clear client deadline sets the dates; otherwise every duration is marked as an estimate.',
      'It is marked “ALIGNORA suggestion” and never changes the review’s labels or percentage.',
    ],
    why: 'After “what to build” comes “how to deliver it”. Code rules pick the method, so every choice is explained.',
    tryIt: [{ label: 'Open with the store sample', to: '/new?sample=guide-store' }],
  },
  {
    id: 'step-12',
    n: 12,
    title: 'Let the client answer in a form or a chat, then accept or push back',
    short: 'Client answers',
    minutes: 6,
    account: true,
    goal: 'Send the questions to the client as a simple form or a short chat in their language, and bring the answers into the brief.',
    sample: 'guide-change',
    doThis: [
      'On a finished review, click “Save to my work” and create a free account (Google, or any email and a password of 8+ characters). Skip the welcome questions if you like.',
      'In the saved project, open “Questions” and click “Create a link for N questions”, then “Copy link”.',
      'Open the link in a private window or another browser, as the client would. No account is needed there.',
      'Or set “Opens as:” to “Chat” first: the client picks English, Hindi, Telugu or Hinglish and answers one question at a time.',
      'As the client: “Start”, tick an answer (or “Not sure yet”), “Next”, then “Send my answers”.',
      'Back in your project, the answers appear under their questions (the page checks every 30 seconds and when you come back to it).',
      'Try “Accept into the brief” on one answer, “Reject” on another, and “Ask for clarification” or “Ask again”, then “Send to the client”.',
      'Go back to the client window that was already open and send again.',
    ],
    lookFor: [
      'In the chat, a vague reply such as “jaldi chahiye” gets one follow-up question; every reply is saved word for word, and any AI summary is only a suggestion.',
      'Each answer has a status: Answer received, Accepted, Rejected, Clarification requested, Superseded.',
      'An accepted answer becomes a Confirmed point with the evidence “Client answer, <date>”, and the question moves to “Answered”.',
      'A rejection reason is private: the client never sees it.',
      'The older client window shows “Your freelancer changed the questions” with “Reload the questions”, so an answer can’t land on a question that changed.',
      'Earlier answers are kept, and the client sees their own earlier answer above a follow-up question.',
    ],
    why:
      'The freelancer checks every answer before it counts, and nothing the client says is lost. The client sees only ' +
      'the open questions, the project name and the freelancer’s first name: never the message, the brief or your notes.',
    notes: [
      'This step needs an account because the link belongs to a saved project.',
      'Links expire after 14 days and can be cancelled with “Cancel link”.',
      'Accepting an answer can bring new follow-up decisions; they appear in the Questions tab and are not pushed into the live link by themselves.',
    ],
    tryIt: [
      { label: 'Run a sample to save', to: '/new?sample=guide-change' },
      { label: 'Log in or create an account', to: '/login' },
    ],
  },
  {
    id: 'step-13',
    n: 13,
    title: 'Lock the scope, then price a change',
    short: 'Scope Lock',
    minutes: 5,
    account: true,
    goal: 'Have the client accept the proposal, then turn a later “can you also add…?” into a priced change request.',
    sample: 'guide-store',
    doThis: [
      'In a saved project, open the “Proposal” tab, set your rates and click “Send for acceptance”; the link is copied.',
      'Open the link in a private window, as the client. Type a name and click “I accept this scope”.',
      'Back in your project, paste a new client message, for example “Can you also add a blog page?”, and click “Check against the accepted scope”.',
      'Send the change request and accept it as the client.',
    ],
    lookFor: [
      'The accepted version shows “Scope locked:” with the client’s name and time, and can never be edited.',
      'Each point of the new message is shown as already included, a change or a conflict, with the client’s words.',
      'A change is priced from your rate card (for example “+₹2,500, +1 day”) and becomes v2 when the client accepts it. v1 stays readable.',
    ],
    why: 'Scope fights start with “I thought that was included”. A locked version and priced changes end the argument with the client’s own words.',
    notes: ['The client never needs an account. The scope check runs the new message through the same review pipeline.'],
    tryIt: [
      { label: 'Run a sample to save', to: '/new?sample=guide-store' },
      { label: 'Log in or create an account', to: '/login' },
    ],
  },
  {
    id: 'step-14',
    n: 14,
    title: 'Put it together: one project from message to locked scope',
    short: 'End to end',
    minutes: 8,
    account: true,
    goal: 'Follow one request through the whole flow.',
    sample: 'guide-change',
    doThis: [
      'Run the change-of-mind sample and read the summary card (step 4), the conflict and the first question (steps 6 and 5).',
      'Save it, send a chat link and answer the conflict question as the client, for example “Yes, the later one” (step 12).',
      'Accept that answer, then open “Documents” and “Proposal” (steps 9 and 10).',
      'Send the proposal and accept it as the client (step 13).',
    ],
    lookFor: [
      'After you accept the answer, the conflict is settled by the client and the history shows it.',
      'The documents and the proposal change only as far as the answer settles something.',
      'Without an account you can still do everything except the client links: steps 1–11.',
    ],
    why: 'This is the job ALIGNORA is for: from a vague message to a scope both sides agreed, with nothing guessed.',
    tryIt: [{ label: 'Start with the change-of-mind sample', to: '/new?sample=guide-change' }],
  },
]

/** The 5-minute path: the steps worth seeing if there is no time for the rest. */
export const QUICK_DEMO: { step: string; text: string; minutes: number }[] = [
  { step: 'step-2', text: 'Run the clothing-store sample (no account).', minutes: 1 },
  { step: 'step-3', text: 'Click a quote and watch the client’s words light up.', minutes: 1 },
  { step: 'step-5', text: 'Open “Questions”: read one “Why I’m asking” line.', minutes: 1 },
  { step: 'step-9', text: 'Open “Documents”: the client’s document and the developer’s SRS.', minutes: 1 },
  { step: 'step-10', text: 'Open “Proposal”, click “Use example rates”: a priced, quoted scope.', minutes: 1 },
]

/** The workflow drawn in step 1. `later` marks what is not built yet. */
export const WORKFLOW: { label: string; by: 'code' | 'ai' | 'person'; later?: boolean }[] = [
  { label: 'Client message', by: 'person' },
  { label: 'Privacy shield hides phones and emails', by: 'code' },
  { label: 'Points with the client’s quotes', by: 'ai' },
  { label: 'Code checks every quote', by: 'code' },
  { label: 'A second AI double-checks', by: 'ai' },
  { label: 'Gaps, follow-ups and conflicts', by: 'code' },
  { label: 'Ranked questions with reasons', by: 'code' },
  { label: 'Client answers on a phone', by: 'person' },
  { label: 'Editable brief to copy', by: 'code' },
  { label: 'Client document + SRS, priced proposal', by: 'code' },
  { label: 'Client accepts a priced scope, which locks', by: 'person' },
]

export interface Scenario {
  id: string
  letter: string
  title: string
  capability: string
  minutes: number
  account: boolean
  sample?: string
  doThis: string[]
  observe: string[]
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'vague',
    letter: 'A',
    title: 'A very vague request',
    capability: 'Finding vague words and missing decisions',
    minutes: 2,
    account: false,
    sample: 'guide-vague',
    doThis: ['Run the sample.', 'Read the summary card and the “Unclear” and “Missing” groups.'],
    observe: [
      'Very little is Confirmed: usually just the website itself.',
      '“premium”, “quickly” and “not too expensive” are Unclear, with a question each, not guessed values.',
      'A low percentage and most must-know decisions named as missing.',
    ],
  },
  {
    id: 'detailed',
    letter: 'B',
    title: 'A detailed request',
    capability: 'Not asking what the client already said',
    minutes: 2,
    account: false,
    sample: 'guide-detailed',
    doThis: ['Run the sample.', 'Open “Questions” and count them; compare with the clothing store.'],
    observe: [
      'Pages, budget, date and colours are Confirmed with their quotes.',
      '“Not included: online payments”, and no payment or shipping questions.',
      'Only a handful of questions (about 4 when we tested), about what is really still open.',
      'The date the client sends content (5 January) is not mistaken for a second deadline.',
    ],
  },
  {
    id: 'change',
    letter: 'C',
    title: 'A client who changes their mind',
    capability: 'Conflict records',
    minutes: 2,
    account: false,
    sample: 'guide-change',
    doThis: ['Run the sample.', 'Find “Conflicting statements” and open “Questions”.'],
    observe: [
      'A “Change of plan” record with both quotes, proven by code.',
      'The conflict question comes first; the payment points stay Unclear until someone decides.',
    ],
  },
  {
    id: 'clarify',
    letter: 'D',
    title: 'Client clarification',
    capability: 'Client form, answer review, versioned questions',
    minutes: 6,
    account: true,
    doThis: [
      'Save any review to My work (free account), create a client link (set “Opens as:” to “Chat” to try the chat) and answer it in a private window.',
      'Accept one answer, reject one, and ask again on a third.',
    ],
    observe: [
      'Statuses and history on every answer; the rejection reason stays private.',
      'An older client window must reload before it can send.',
    ],
  },
  {
    id: 'types',
    letter: 'E',
    title: 'Different kinds of projects',
    capability: 'Project type (website, app, design, other) shapes the checklist',
    minutes: 4,
    account: false,
    sample: 'guide-logo',
    doThis: [
      'Run the logo sample, then the gym app sample.',
      'Optional: the “Saree store (Hinglish)” sample on the New review page.',
    ],
    observe: [
      'The logo gets design questions (where it will be used, how many versions, file formats), not pages or app stores.',
      'The gym app gets app and dashboard decisions (for example how members log in, reminders, app stores, where the dashboard’s numbers come from).',
      'Hinglish vague words such as “jaldi se jaldi” or “ekdum mast” stay Unclear, and “payment online lena hai” brings its own payment decisions. On a saved project, pick Hinglish under “Client’s language” on the Questions tab to copy the questions in Hinglish.',
    ],
  },
]

export interface Feature {
  name: string
  status: GuideStatus
  note?: string
}

export const FEATURE_GROUPS: { title: string; features: Feature[] }[] = [
  {
    title: 'Requirement intelligence',
    features: [
      { name: 'One point per feature, with the client’s exact words', status: 'available' },
      { name: 'Sentence numbers and Evidence Lock (click to highlight)', status: 'available' },
      { name: 'Code referee: quotes not found in the message are dropped', status: 'available' },
      { name: 'Second AI from a different company double-checks Confirmed points', status: 'available' },
      { name: 'Privacy shield: phone numbers and emails hidden before any AI', status: 'available' },
      { name: 'Orders to the AI inside a message are flagged; nothing in it can be Confirmed', status: 'available' },
      { name: 'Spelling help by code (“webiste → website”, “jaldi → quickly”) as a reading aid; the client’s words never change', status: 'available', note: 'Shown on New review; tap one to switch it off' },
    ],
  },
  {
    title: 'Clarity and ambiguity',
    features: [
      { name: 'Confirmed / Unclear / Missing labels on every point', status: 'available' },
      { name: 'Vague words with tick-box options', status: 'available' },
      { name: 'Readiness percentage with the missing must-know decisions', status: 'available' },
      { name: 'Hinglish mode: Hinglish words understood; questions, client form and chat in Hinglish, Hindi or Telugu', status: 'available', note: '“Client’s language” on the Questions tab' },
      { name: 'Date reader: a clear client deadline shows its calendar date, with a warning if it has passed or the content comes too close', status: 'available', note: 'On the deadline point; “before Diwali” or “ASAP” is never turned into a date' },
      { name: 'Project types', status: 'partial', note: 'Website, app, design and other; auto-detected, can be changed' },
    ],
  },
  {
    title: 'Question generation',
    features: [
      { name: 'Shortlist of 8, with every other open decision kept', status: 'available' },
      { name: 'Priority, kind and “Why I’m asking” on every question', status: 'available' },
      { name: 'Follow-up decisions for requested features (payments, store, login, delivery…)', status: 'available' },
      { name: 'Edit, reorder, move and add questions', status: 'available' },
    ],
  },
  {
    title: 'Conflict detection',
    features: [
      { name: 'Conflict records with both quotes, explanation and question', status: 'available' },
      { name: 'Proven by code vs possible (AI-suggested, both quotes checked)', status: 'available' },
      { name: 'Status and history: settle, dismiss, reopen', status: 'available' },
      { name: 'Contradictions across a WhatsApp chat export', status: 'available', note: '“Import WhatsApp chat” on New review: only the client’s messages, in order' },
    ],
  },
  {
    title: 'Client collaboration',
    features: [
      { name: 'Client form on a no-login link, made for phones', status: 'available', note: 'The freelancer needs a free account' },
      { name: 'Accept, reject, ask for clarification, ask again', status: 'available' },
      { name: 'Versioned questions: an old page must reload before it can send', status: 'available' },
      { name: 'Links expire after 14 days and can be cancelled', status: 'available' },
      { name: 'Emails: confirm your address, reset a password, team invites and “your client answered” alerts', status: 'available', note: 'Sent once the site’s email key is set; without it, invites are links' },
      { name: 'Client accepts the proposal on a no-login link by typing their name; that version is locked', status: 'available', note: 'Proposal tab; the freelancer needs a free account' },
      { name: 'A later client message checked against the locked scope: included, change or conflict; priced change requests (v2, v3…)', status: 'available', note: 'Proposal tab' },
      { name: 'Client answers in a short chat, in English, Hindi, Telugu or Hinglish; one follow-up for a vague reply', status: 'available', note: 'Same client link: “Answer in a chat instead”, or “Opens as: Chat”' },
    ],
  },
  {
    title: 'Brief generation',
    features: [
      { name: 'Brief built by code from Confirmed points; the rest “To be confirmed”', status: 'available' },
      { name: 'Edit any field, marked as a freelancer assumption', status: 'available' },
      { name: 'Copy brief and copy questions as Markdown', status: 'available' },
      { name: 'Deliverables checklist', status: 'available' },
      { name: 'Client Project Scope Document and developer SRS, built by code; copy or save as PDF', status: 'available', note: 'Documents tab' },
      { name: 'Saved document versions (v1, v2…) and a no-login share link', status: 'available', note: 'The freelancer needs a free account' },
      { name: 'Priced proposal from your rate card, built by code; open points “priced once decided”', status: 'available', note: 'Proposal tab' },
      { name: 'Suggested way of working and an editable delivery plan, chosen by code from the review’s numbers', status: 'available', note: 'Plan tab; can be added to the SRS' },
    ],
  },
  {
    title: 'Projects and supporting features',
    features: [
      { name: 'Live view of each pipeline step with its real result', status: 'available' },
      { name: 'Email + password accounts, My work dashboard, autosave, delete', status: 'available' },
      { name: 'Project status: Draft, Questions sent, Client answered, Ready to quote', status: 'available' },
      { name: 'Welcome questions that shape the dashboard', status: 'available' },
      { name: 'Teams and shared projects: invite link + matching email, “Edited by”, a teammate’s newer save never overwritten', status: 'available', note: 'My work → Teams; share a project from its “Shared with” menu' },
      { name: 'Google sign-in, and “Did you mean …@gmail.com?” at sign-up', status: 'available', note: 'The Google button shows once the site’s Google keys are set' },
      { name: 'Screenshots and photos of client chats as input (up to 5), read and understood by the AI; you check the text first', status: 'available', note: 'On New review; read on your device if the AI is busy' },
      { name: 'A screenshot of a website or app the client wants theirs “like”: the AI describes it, and the client is asked which parts they want', status: 'available', note: 'On New review: add the screenshot, then “Understand with AI”. Never counted as the client’s words' },
      { name: 'Free and Pro plans; Pro bought with Razorpay in test mode adds your business name and logo on documents and proposals', status: 'available', note: 'Plans page: no real money, test payment details shown; every feature stays on Free' },
      { name: 'Accuracy scorecard on 40 requests, public at /accuracy', status: 'available', note: 'Latest run: 0 invented facts, labels 98%; 6 of 7 targets met, the missed one shown plainly' },
    ],
  },
]

export const STATUS_TEXT: Record<GuideStatus, string> = {
  available: 'Available',
  partial: 'Partially available',
  later: 'Coming later',
}

/** The real stack and pipeline, for the collapsible "How it is built" section. */
export const STACK: { part: string; tech: string }[] = [
  { part: 'Website', tech: 'React 19, Vite, TypeScript, Tailwind CSS · hosted on Vercel' },
  { part: 'API', tech: 'Python, FastAPI, Pydantic · hosted on Render; Vercel forwards /api to it' },
  { part: 'AI', tech: 'Adaption API: Gemma (Google) extracts and writes, DeepSeek checks, GLM (Zhipu) is the backup checker' },
  { part: 'Database', tech: 'SQLAlchemy on Neon Postgres (SQLite on a laptop)' },
  { part: 'Tests', tech: 'pytest with a fake AI, Vitest, browser checks, a 40-request gold set (public at /accuracy)' },
]

export const PIPELINE: { label: string; by: 'code' | 'ai' }[] = [
  { label: 'Privacy shield', by: 'code' },
  { label: 'Extractor AI', by: 'ai' },
  { label: 'Code referee', by: 'code' },
  { label: 'Split features · vague words · conflicts', by: 'code' },
  { label: 'Gap checker + follow-ups', by: 'code' },
  { label: 'Checker AI ‖ Question AI', by: 'ai' },
  { label: 'Brief builder', by: 'code' },
]

// ---- progress (kept in this browser only) ----

export const PROGRESS_KEY = 'alignora:guide:v1'

export interface GuideProgress {
  steps: string[]
  scenarios: string[]
}

export const EMPTY_PROGRESS: GuideProgress = { steps: [], scenarios: [] }

const STEP_IDS = new Set(STEPS.map((s) => s.id))
const SCENARIO_IDS = new Set(SCENARIOS.map((s) => s.id))

/** Reads saved progress; anything broken or unknown is ignored, so an old or edited value can't crash the page. */
export function parseProgress(raw: string | null): GuideProgress {
  if (!raw) return EMPTY_PROGRESS
  try {
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== 'object') return EMPTY_PROGRESS
    const pick = (value: unknown, known: Set<string>) =>
      Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && known.has(v)))] : []
    const d = data as Record<string, unknown>
    return { steps: pick(d.steps, STEP_IDS), scenarios: pick(d.scenarios, SCENARIO_IDS) }
  } catch {
    return EMPTY_PROGRESS
  }
}

export function toggleDone(p: GuideProgress, kind: keyof GuideProgress, id: string): GuideProgress {
  const list = p[kind]
  return { ...p, [kind]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] }
}

export function stepsPercent(p: GuideProgress): number {
  return Math.round((p.steps.length / STEPS.length) * 100)
}

export function totalMinutes(): number {
  return STEPS.reduce((sum, s) => sum + s.minutes, 0)
}

/** The guide's views, chosen by the URL hash. */
export const VIEWS = ['start', ...STEPS.map((s) => s.id), 'explore', 'features', 'tech', 'done'] as const

export function viewFromHash(hash: string): string {
  const id = hash.replace(/^#/, '')
  return (VIEWS as readonly string[]).includes(id) ? id : 'start'
}
