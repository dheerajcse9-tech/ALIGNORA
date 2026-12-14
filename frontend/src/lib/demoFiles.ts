// Made-up demo files for judges and first-time users (served from /public/demo): a client's chat screenshot, a
// website screenshot the client wants theirs "like", and a WhatsApp export. They let anyone try Smart Intake and the
// WhatsApp import without a real client's files. Nothing in them is a real person's data.

export type DemoKey = 'chat' | 'website' | 'whatsapp'

export const DEMO_FILES: Record<DemoKey, { path: string; name: string; type: string; label: string }> = {
  chat: { path: '/demo/demo-chat-screenshot.png', name: 'demo-chat-screenshot.png', type: 'image/png', label: 'Chat screenshot' },
  website: { path: '/demo/demo-website-example.png', name: 'demo-website-example.png', type: 'image/png', label: 'Website to copy' },
  whatsapp: { path: '/demo/demo-whatsapp-chat.txt', name: 'demo-whatsapp-chat.txt', type: 'text/plain', label: 'WhatsApp export' },
}

/** Fetches a demo file from this site and returns it as a File, as if the user had picked it. */
export async function demoFile(key: DemoKey): Promise<File> {
  return fetchFile(DEMO_FILES[key])
}

/** Fetches a file served by this site (a demo file or a picture sample) as a File. */
export async function fetchFile(f: { path: string; name: string; type: string }): Promise<File> {
  const res = await fetch(f.path)
  if (!res.ok) throw new Error('The demo file could not be loaded. Please try again.')
  return new File([await res.blob()], f.name, { type: f.type })
}
