// FR-11: one-click sample requests, so a judge can try the product instantly.
import type { ProjectType } from '../types'

export interface Sample {
  id: string
  title: string
  hint: string
  text: string
}

export const SAMPLES: Sample[] = [
  {
    id: 'cafe',
    title: 'Café website',
    hint: 'WhatsApp · very vague',
    text: "Hi! Need a modern website for my café\nquickly pls, opening soon\nI'll send the logo\nCall me on 98765 43210",
  },
  {
    id: 'fest',
    title: 'Tech fest app',
    hint: 'College club · payments',
    text:
      'Hey, we need an app for our tech fest registrations. It should look professional and students pay online. ' +
      'Need it before the fest. Our team will give the event list.',
  },
  {
    id: 'store',
    title: 'Saree store (Hinglish)',
    hint: 'Hinglish · e-commerce',
    text:
      'Bhai ek simple sa online store chahiye mere saree business ke liye, jaldi. Payment UPI se hona chahiye. ' +
      'Budget 20k tak hai. Photos main bhej dunga. Mail me at priya.sarees@example.com',
  },
]

// FR-34: requests used by the Hackathon Demo Guide (/guide). Not listed on /new, but /new?sample=<id> fills the box
// with them, so a "Try it" button in the guide starts the same review an evaluator would paste.
export const GUIDE_SAMPLES: Sample[] = [
  {
    id: 'guide-store',
    title: 'Clothing store',
    hint: 'Vague e-commerce request',
    text:
      'I need an online store for my clothing business. Customers should be able to browse products, add items to ' +
      'their cart, and place orders. I want a modern design and I need the website ready soon. It should be easy ' +
      'for me to manage.',
  },
  {
    id: 'guide-change',
    title: 'Clothing store, client changes their mind',
    hint: 'Changing decision',
    text:
      'I need an online store for my clothing business. Customers should be able to browse products, add items to ' +
      'their cart, and place orders. They should pay online. I want a modern design and I need the website ready ' +
      "soon. It should be easy for me to manage. Actually, I don't want online payments. Customers should pay cash " +
      'on delivery.',
  },
  {
    id: 'guide-vague',
    title: 'Restaurant website',
    hint: 'Very vague',
    text: 'Hi, I need a website for my restaurant. Make it look premium and finish it quickly. Not too expensive please.',
  },
  {
    id: 'guide-detailed',
    title: 'Yoga studio website',
    hint: 'Detailed request',
    text:
      'I need a 4-page website for my yoga studio in Pune: Home, Classes, Pricing and Contact. It must work well on ' +
      'phones. Budget is ₹25,000 and it must be live by 20 January 2027. I will send all the text and photos by ' +
      '5 January. Use our brand colours, green and white, with a clean look like our Instagram page. Only a contact ' +
      'form, no online payments. I will approve the final design myself. I already own the domain and need you to ' +
      'set up hosting.',
  },
  {
    id: 'guide-logo',
    title: 'Tea brand logo',
    hint: 'Design project',
    text: 'Need a logo for my tea brand Chai Kahani, something classic. I need it in 10 days.',
  },
  {
    id: 'guide-gym',
    title: 'Gym app and dashboard',
    hint: 'App + dashboard',
    text:
      'We need a mobile app and an admin dashboard for our gym. Members should log in, book classes and get ' +
      'reminders. The owner wants to see daily sales and attendance. Budget around 2 lakh.',
  },
]

// ---------------------------------------------------------------------------------------------------------------
// FR-11: the Sample Library on /new. Realistic client messages in five categories, from very vague to nearly
// complete, so an evaluator can see how the review changes with the request. The labels below describe the
// REQUEST (how much the client wrote) and what it is good for testing; they never say what the review will find.
// The original three samples are kept with exactly the same text (the demo data and tests rely on it).

export type DetailLevel = 'low' | 'medium' | 'high'
export type SampleCategory = 'web' | 'apps' | 'college' | 'business' | 'language'

export interface LibrarySample extends Sample {
  category: SampleCategory
  projectType: ProjectType // must be a type the backend accepts
  detail: DetailLevel // how much the client actually decided in the message
  summary: string // one line: what the client wants
  tests: string // "What this sample tests": the capability, not the expected answer
  original?: boolean // one of the first three samples
}

export const SAMPLE_CATEGORIES: { id: SampleCategory; label: string }[] = [
  { id: 'web', label: 'Websites & e-commerce' },
  { id: 'apps', label: 'Apps & SaaS' },
  { id: 'college', label: 'College & events' },
  { id: 'business', label: 'Business & services' },
  { id: 'language', label: 'Languages & edge cases' },
]

export const DETAIL_LABEL: Record<DetailLevel, string> = { low: 'Low detail', medium: 'Medium detail', high: 'High detail' }

const TESTS = {
  high: 'The client has already decided most things. Tests whether ALIGNORA confirms them with quotes and avoids asking about what is already answered.',
  medium: 'Some decisions are made, some are not. Tests whether ALIGNORA finds the open ones without repeating what the client already said.',
  low: 'The client gives very little. Tests whether ALIGNORA asks foundational questions instead of filling the gaps with assumptions.',
}

const byId = (id: string): Sample => SAMPLES.find((s) => s.id === id)!

export const LIBRARY: LibrarySample[] = [
  // A · Websites and e-commerce
  {
    id: 'lib-clothing',
    title: 'Clothing brand online store',
    hint: 'E-commerce · detailed brief',
    category: 'web',
    projectType: 'website',
    detail: 'high',
    summary: 'A full online store: catalogue, Razorpay checkout, Shiprocket shipping, stock, returns and an admin panel.',
    tests: `${TESTS.high} Also covers payment, shipping and stock decisions that a store depends on.`,
    text:
      'Hi, I run a women’s ethnic wear label called Rangrez in Jaipur and I want our own online store, separate from ' +
      'Instagram.\n\n' +
      'Pages: Home, Shop (with filters for size, colour and price), Product page, Cart, Checkout, About us, ' +
      'Contact, and Returns policy. We have around 120 products, each in sizes S to XXL. I will upload products ' +
      'myself, so I need an admin panel where I can add products, change prices and update stock. When stock is 0 ' +
      'the product should show “Sold out”.\n\n' +
      'Payments through Razorpay (UPI, cards and net banking). No cash on delivery. Shipping all over India through ' +
      'Shiprocket, free above ₹1,499, otherwise ₹99. Customers can return within 7 days for a refund to the original ' +
      'payment method. Customers should be able to check out as a guest or create an account to see their orders.\n\n' +
      'Design: our brand colours are maroon and cream, and our logo and product photos are ready. I will write all ' +
      'the text. It must work well on phones because most of our buyers come from Instagram.\n\n' +
      'Budget is ₹85,000, paid 40% at the start and 60% at launch. We want to launch on 15 February 2027. We will ' +
      'call it done when we can place a real test order, it reaches Shiprocket, and I can update stock from the ' +
      'admin panel myself.',
  },
  {
    id: 'lib-restaurant',
    title: 'Restaurant website',
    hint: 'Menu, reservations, online orders',
    category: 'web',
    projectType: 'website',
    detail: 'medium',
    summary: 'Menu, table reservations and online ordering, with some important decisions still open.',
    tests: TESTS.medium,
    text:
      'Hello! We have a family restaurant in Kochi, “Spice Route”, about 60 seats. We want a website where people can ' +
      'see our menu with photos, book a table, and order food online for pickup. Delivery we may add later.\n\n' +
      'The menu changes every season, so my manager should be able to update it. For table booking, customers ' +
      'should pick a date, time and number of people. We are open 12 to 3 and 7 to 11, closed on Mondays.\n\n' +
      'We want it to feel warm and homely, like our restaurant. I have some photos but they are old, we may need ' +
      'new ones. Hoping to launch before Onam. Please tell me what it will cost.',
  },
  {
    id: 'cafe',
    title: byId('cafe').title,
    hint: byId('cafe').hint,
    text: byId('cafe').text,
    category: 'web',
    projectType: 'website',
    detail: 'low',
    summary: 'A short WhatsApp message with vague words and a phone number.',
    tests: `${TESTS.low} The phone number also shows privacy masking before any AI reads the text.`,
    original: true,
  },
  {
    id: 'lib-portfolio',
    title: 'Personal portfolio website',
    hint: 'Very little detail',
    category: 'web',
    projectType: 'website',
    detail: 'low',
    summary: 'A professional portfolio, with no pages, content, style or features specified.',
    tests: TESTS.low,
    text:
      'Hey, I’m a UI/UX designer, around 3 years of experience. I need a portfolio website that looks professional ' +
      'and helps me get freelance clients. Something that stands out. Can you make it? How much would it cost?',
  },
  // B · Applications and SaaS
  {
    id: 'lib-student-app',
    title: 'Student task manager app',
    hint: 'Mobile app · student project',
    category: 'apps',
    projectType: 'app',
    detail: 'medium',
    summary: 'Assignments, deadlines, reminders and progress for students, with key technical decisions unknown.',
    tests: `${TESTS.medium} Also looks for technical dependencies, like accounts and notifications.`,
    text:
      'Hi, I’m in 2nd year B.Tech and I want an app for students like me to manage assignments. You add a subject, ' +
      'add assignments with a due date, and the app reminds you a day before. There should be a calendar view of ' +
      'all deadlines and a progress bar showing how many assignments are done this week.\n\n' +
      'Later maybe teachers can post assignments directly, but not now. I want it on Android first because most ' +
      'of my friends use Android. Data should not be lost if someone changes their phone. I don’t have a big ' +
      'budget, it’s for a startup competition in March.',
  },
  {
    id: 'lib-saas',
    title: 'SaaS analytics dashboard',
    hint: 'Web dashboard · detailed brief',
    category: 'apps',
    projectType: 'website',
    detail: 'high',
    summary: 'Login, charts, reports, filters, role-based access and CSV export for a sales team.',
    tests: `${TESTS.high} Also covers roles, data source and export decisions.`,
    text:
      'Hi team, we are a D2C skincare company and we need an internal sales dashboard as a web app (desktop ' +
      'browsers only, no mobile app).\n\n' +
      'Data: our orders are in a PostgreSQL database; we will give you read-only access. Users log in with their ' +
      'company Google account. There are 3 roles: Admin (manages users), Manager (sees all regions) and Sales rep ' +
      '(sees only their own region). About 25 users in total.\n\n' +
      'Screens: an overview with total revenue, orders and average order value for the selected dates; a revenue ' +
      'line chart by day; a bar chart of the top 10 products; and a table of orders. Filters for date range, region ' +
      'and product category. Every table can be exported to CSV. A weekly PDF summary should be emailed to managers ' +
      'every Monday at 9 am.\n\n' +
      'Our designer will share the Figma file. Budget ₹2,40,000. We need it in production by 31 March 2027. Done ' +
      'means the numbers match our finance report for January and each role sees only what it should.',
  },
  {
    id: 'lib-food-app',
    title: 'Food delivery app',
    hint: '“Like Swiggy” · very vague',
    category: 'apps',
    projectType: 'app',
    detail: 'low',
    summary: 'An app “like a food delivery platform”, with almost nothing about restaurants, riders, payments or users.',
    tests: `${TESTS.low} “Like another app” hides many decisions; none of them should be assumed.`,
    text:
      'Bro I want to make a food delivery app like Swiggy for my town. Restaurants, delivery, everything. ' +
      'Can you build it? What will be the cost and how much time?',
  },
  // C · College and events
  {
    id: 'lib-hackathon',
    title: 'College hackathon platform',
    hint: 'Registrations, teams, submissions',
    category: 'college',
    projectType: 'website',
    detail: 'medium',
    summary: 'Registrations, team formation, schedule, submissions and admin, with several rules not finalised.',
    tests: TESTS.medium,
    text:
      'Hi, I’m from the coding club of our college. We are hosting a 24-hour hackathon on 14–15 March and we need a ' +
      'website for it.\n\n' +
      'Students register with their name, college, year and email. They can make a team or join one with a team ' +
      'code. We still haven’t decided the team size, probably 2 to 4. The site should show the schedule and ' +
      'announcements. Teams submit their GitHub link and a demo video link before the deadline, and after that ' +
      'submissions should lock.\n\n' +
      'The organisers need an admin page to see all teams and download the registrations. There might be a ' +
      'registration fee, the faculty will confirm next week. Judges will score projects, but we are still deciding ' +
      'whether that happens on the website or on paper.',
  },
  {
    id: 'lib-club',
    title: 'College club portal',
    hint: 'Members, events, attendance, fees',
    category: 'college',
    projectType: 'website',
    detail: 'high',
    summary: 'Membership, event announcements, attendance and fee payments for one club, mostly decided.',
    tests: TESTS.high,
    text:
      'Hello, I’m the secretary of the Photography Club at our college. We want a portal for the club.\n\n' +
      '1. Students sign up with their college email (only @ourcollege.edu.in addresses).\n' +
      '2. Membership fee is ₹300 per year, paid by UPI through Razorpay. After payment they become members.\n' +
      '3. Core team members (5 people) can post events with a title, date, venue and poster.\n' +
      '4. Members register for an event with one click. At the venue, the core team marks attendance from a list ' +
      'on their phone.\n' +
      '5. Members can see their own attendance and payment history.\n' +
      '6. The faculty coordinator can download the members list and attendance as Excel.\n\n' +
      'About 250 members. Pages: Home, Events, Gallery, Join, My profile, Admin. We will give the logo, gallery ' +
      'photos and text. Our club colours are black and yellow. It has to work on phones. Budget is ₹30,000 from ' +
      'the club fund, and it must be live by 1 July 2027, before the new batch joins. It is done when a new student ' +
      'can join, pay, register for an event and see their attendance.',
  },
  {
    id: 'fest',
    title: byId('fest').title,
    hint: byId('fest').hint,
    text: byId('fest').text,
    category: 'college',
    projectType: 'app',
    detail: 'low',
    summary: 'A fest registration app with online payments and a vague deadline.',
    tests: `${TESTS.low} Online payments bring their own follow-up decisions.`,
    original: true,
  },
  // D · Business and professional services
  {
    id: 'lib-coaching',
    title: 'Online coaching platform',
    hint: 'Courses, videos, payments',
    category: 'business',
    projectType: 'website',
    detail: 'medium',
    summary: 'Courses, video lessons, student accounts, progress and payments, with the learning flow undecided.',
    tests: `${TESTS.medium} Also looks for content questions, like who records the videos.`,
    text:
      'Namaste, I run a coaching centre for bank exams in Lucknow. We want to start online classes. Students ' +
      'should buy a course, watch recorded video lessons, and see how much of the course they have finished. We ' +
      'have 3 courses ready: IBPS PO, SBI Clerk and RRB.\n\n' +
      'Payment by UPI or card. Each course is valid for 1 year. I don’t want students sharing their login with ' +
      'friends, that is a big problem in our field.\n\n' +
      'We also want mock tests, but I’m not sure if they should be inside the course or separate. Live classes ' +
      'also maybe, later. Our teachers can record videos, but we have not recorded anything yet.',
  },
  {
    id: 'lib-logo',
    title: 'Logo and brand identity',
    hint: 'Design · very vague',
    category: 'business',
    projectType: 'design',
    detail: 'low',
    summary: 'A modern logo and brand identity with no audience, style, colours, references or deliverables given.',
    tests: `${TESTS.low} A design job needs design questions (where it is used, how many versions), not pages.`,
    text:
      'Hi, I’m starting an organic skincare brand and need a logo and full branding. Should look modern and ' +
      'premium. Need it soon because we are launching on Instagram.',
  },
  // E · Languages and edge cases
  {
    id: 'lib-telugu',
    title: 'Tiffin centre (Telugu + Hinglish)',
    hint: 'Telugu · Hinglish · informal',
    category: 'language',
    projectType: 'website',
    detail: 'low',
    summary: 'An informal message mixing Telugu, Hindi and English from a small local business.',
    tests:
      'Mixed-language, informal writing. Tests whether ALIGNORA keeps the client’s exact words, understands the ' +
      'meaning and finds what is missing without inventing details.',
    text:
      'Hi anna, maa tiffin centre ki oka website kavali. Simple ga undali kaani professional ga kanipinchali. ' +
      'Morning 6 to 11 open untadi, Sunday holiday. Menu lo idli, dosa, vada, pongal untayi, prices nenu ' +
      'pampistha. Customers WhatsApp lo order chestaru, so website lo WhatsApp button kavali. Jaldi chahiye ' +
      'bhai, next month opening hai.',
  },
  {
    id: 'store',
    title: byId('store').title,
    hint: byId('store').hint,
    text: byId('store').text,
    category: 'language',
    projectType: 'website',
    detail: 'medium',
    summary: 'A Hinglish store request with a budget, UPI payments and an email address.',
    tests:
      'Hinglish with a real budget and payment method. Tests that stated facts are confirmed, vague Hinglish ' +
      'words are questioned, and the email is masked.',
    original: true,
  },
  {
    id: 'lib-change',
    title: 'Client changes their mind',
    hint: 'Online payment → cash on delivery',
    category: 'language',
    projectType: 'website',
    detail: 'medium',
    summary: 'A bakery first asks for online payments, then switches to cash on delivery only.',
    tests:
      'Changing requirements. Tests conflict detection: both statements stay visible with their sentence numbers, ' +
      'and nothing silently picks a winner.',
    text:
      'Hi! I have a home bakery in Hyderabad and I want a website where people can order cakes and cookies. They ' +
      'should choose the cake, the size and the delivery date, and pay online while ordering. We deliver only ' +
      'within 10 km.\n\n' +
      'I will send the photos and prices of around 30 items. Orders should come to me on WhatsApp as well.\n\n' +
      'One more thing, I spoke to my husband and we don’t want online payment after all, the fees are too much. ' +
      'Only cash on delivery.',
  },
]

export function findSample(id: string | null | undefined): LibrarySample | undefined {
  return LIBRARY.find((s) => s.id === id)
}

/** Words in a request, for the counter under the box. */
export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

/** The text for /new?sample=<id>: a library sample or a guide sample; '' when unknown. */
export function sampleText(id: string | null): string {
  return [...LIBRARY, ...GUIDE_SAMPLES].find((s) => s.id === id)?.text ?? ''
}
