// FR-11: one-click sample requests, so a judge can try the product instantly.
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

/** The text for /new?sample=<id>: a home-page sample or a guide sample; '' when unknown. */
export function sampleText(id: string | null): string {
  return [...SAMPLES, ...GUIDE_SAMPLES].find((s) => s.id === id)?.text ?? ''
}
