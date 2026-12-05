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
