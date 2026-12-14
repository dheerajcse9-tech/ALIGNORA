// FR-18: import a chat exported from WhatsApp. The file is read in this page only (never uploaded or stored);
// the user picks who the client is, and only that person's messages become part of the request. Sender names
// never leave the page. A long chat keeps its newest days that fit the limit; the user can choose the first day.
import { useRef, useState } from 'react'
import { demoFile } from '../lib/demoFiles'
import {
  chatFromFile,
  dayLabel,
  fitFrom,
  MAX_CHAT_BYTES,
  parseChat,
  senderDays,
  senderText,
  type ParsedChat,
} from '../lib/whatsapp'
import { AlertIcon, ChatIcon, TrashIcon } from './icons'

export interface ImportedChat {
  text: string // the client's messages, one per line (the user may correct it)
  count: number
}

interface Props {
  value: ImportedChat | null
  onChange: (chat: ImportedChat | null) => void
  room: number // characters left for the chat (the limit minus the rest of the request)
}

export function WhatsAppImport({ value, onChange, room }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [chat, setChat] = useState<ParsedChat | null>(null)
  const [fileName, setFileName] = useState('')
  const [sender, setSender] = useState('')
  const [from, setFrom] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const choose = (parsed: ParsedChat, who: string, first: string) => {
    setSender(who)
    setFrom(first)
    const msgs = parsed.messages.filter((m) => m.sender === who && (!first || m.day >= first))
    onChange({ text: senderText(parsed.messages, who, first), count: msgs.length })
  }

  const open = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    if (file.size > MAX_CHAT_BYTES) return setError(`“${file.name}” is larger than 5 MB. Export the chat “Without media”.`)
    setBusy(true)
    try {
      const parsed = parseChat(await chatFromFile(file))
      if (!parsed.messages.length) {
        setError('This doesn’t look like a WhatsApp chat export. In WhatsApp: open the chat → ⋮ or the name → Export chat → Without media.')
        return
      }
      setChat(parsed)
      setFileName(file.name)
      const who = parsed.senders[0].name
      choose(parsed, who, fitFrom(parsed.messages, who, room))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be opened.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const remove = () => {
    setChat(null)
    setFileName('')
    onChange(null)
  }

  const days = chat && sender ? senderDays(chat.messages, sender) : []
  const allLength = chat && sender ? senderText(chat.messages, sender).length : 0

  return (
    <section aria-labelledby="chat-import-heading" className="mt-5">
      {!chat || !value ? (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-line bg-canvas/40 p-4 sm:flex-row sm:items-center">
          <ChatIcon width={22} height={22} className="hidden shrink-0 text-muted sm:block" />
          <div className="min-w-0 flex-1">
            <h3 id="chat-import-heading" className="text-sm font-semibold">
              Or import a WhatsApp chat
            </h3>
            <p className="text-xs text-muted">
              In WhatsApp: open the chat → Export chat → Without media. The file is read on this device only, and only
              the client’s messages are used. Names are never sent.
            </p>
            <p className="mt-1.5 text-xs">
              <span className="text-muted">No export to hand? </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void demoFile('whatsapp').then(open, (e: unknown) => setError(e instanceof Error ? e.message : 'The demo file could not be loaded.'))}
                className="font-semibold text-brand-600 hover:underline disabled:opacity-50"
              >
                Try a made-up WhatsApp chat
              </button>
            </p>
          </div>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="shrink-0 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-brand-500 disabled:opacity-60"
          >
            {busy ? 'Opening…' : 'Import WhatsApp chat'}
          </button>
          <input
            ref={input}
            type="file"
            accept=".txt,.zip,text/plain,application/zip"
            className="sr-only"
            aria-label="WhatsApp chat file"
            onChange={(e) => void open(e.target.files?.[0])}
          />
        </div>
      ) : (
        <div role="group" aria-labelledby="chat-import-heading" className="rounded-xl border border-line bg-white p-4">
          <div className="flex items-start gap-3">
            <ChatIcon width={20} height={20} className="mt-0.5 shrink-0 text-brand-600" />
            <div className="min-w-0 flex-1">
              <h3 id="chat-import-heading" className="text-sm font-semibold">
                WhatsApp chat · {value.count} {value.count === 1 ? 'message' : 'messages'} from the client
              </h3>
              <p className="text-xs break-all text-muted">{fileName} · read on this device only</p>
            </div>
            <button
              type="button"
              onClick={remove}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:text-miss"
            >
              <TrashIcon width={14} height={14} /> Remove chat
            </button>
          </div>

          <fieldset className="mt-3">
            <legend className="text-xs font-semibold text-ink">Who is the client?</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {chat.senders.map((s) => (
                <label
                  key={s.name}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${
                    s.name === sender ? 'border-brand-500 bg-brand-50' : 'border-line'
                  }`}
                >
                  <input
                    type="radio"
                    name="chat-client"
                    checked={s.name === sender}
                    onChange={() => choose(chat, s.name, fitFrom(chat.messages, s.name, room))}
                  />
                  {s.name} <span className="text-xs text-muted">({s.count})</span>
                </label>
              ))}
            </div>
          </fieldset>

          {days.length > 1 && (
            <label className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              Use messages from
              <select
                value={from}
                onChange={(e) => choose(chat, sender, e.target.value)}
                className="rounded-lg border border-line bg-white px-2 py-1 text-sm text-ink"
              >
                {days.map((d) => (
                  <option key={d} value={d}>
                    {dayLabel(d)}
                  </option>
                ))}
              </select>
              onwards
            </label>
          )}
          {allLength > room && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-warn" role="status">
              <AlertIcon width={14} height={14} className="mt-px shrink-0" />
              The whole chat is longer than the limit, so only the newest days that fit are used. Pick an earlier day
              to include more, and shorten the text below.
            </p>
          )}

          <label htmlFor="chat-text" className="mt-3 block text-xs font-semibold">
            The client’s messages (check or correct them)
          </label>
          <textarea
            id="chat-text"
            value={value.text}
            onChange={(e) => onChange({ ...value, text: e.target.value })}
            rows={6}
            className="mt-1 w-full resize-y rounded-lg border border-line bg-canvas/50 p-2.5 text-sm leading-relaxed outline-none focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100"
          />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-miss">
          <AlertIcon width={14} height={14} className="mt-px shrink-0" /> {error}
        </p>
      )}
    </section>
  )
}
