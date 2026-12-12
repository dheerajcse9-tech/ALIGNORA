// FR-40: shows one document (client Project Scope Document or developer SRS). The same component is used in
// the Documents tab, on the no-login share page (/d/:token) and for printing to PDF.
// Text is rendered as plain text only (NFR-8): React escapes it, nothing is ever injected as HTML.
import { Fragment } from 'react'
import type { DocLine, DocModel, LineStatus } from '../lib/documents'
import { TBC } from '../lib/brief'
import { safeLogo, useBranding } from '../lib/billing'
import { CheckIcon, QuestionIcon, UserIcon } from './icons'

/** Requirement ids (FR-001, NFR-002) read best in a fixed-width font; words don't. */
const ID = /^[A-Z]+-\d+$/

const STATUS_STYLE: Record<LineStatus, { cls: string; Icon: typeof CheckIcon }> = {
  agreed: { cls: 'bg-ok-bg text-ok', Icon: CheckIcon },
  assumption: { cls: 'bg-own-bg text-own', Icon: UserIcon },
  open: { cls: 'bg-warn-bg text-warn', Icon: QuestionIcon },
}

function statusText(status: LineStatus, kind: DocModel['kind']): string {
  if (status === 'agreed') return kind === 'client' ? 'Agreed' : 'Confirmed by client'
  if (status === 'assumption') return kind === 'client' ? 'Our suggestion' : 'Freelancer assumption'
  return TBC
}

/** A status is always a word and an icon, never colour alone (NFR-9). */
export function StatusChip({ status, kind }: { status: LineStatus; kind: DocModel['kind'] }) {
  const { cls, Icon } = STATUS_STYLE[status]
  return (
    <span
      className={`doc-chip inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      <Icon width={11} height={11} strokeWidth={3} />
      {statusText(status, kind)}
    </span>
  )
}

const ASSUMED = 'Freelancer assumption' // already said by the chip

function Line({ line, kind }: { line: DocLine; kind: DocModel['kind'] }) {
  const showChip = line.status && !line.text.includes(TBC)
  return (
    <li className="py-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={line.status === 'open' && line.text.includes(TBC) ? 'text-miss' : ''}>{line.text}</span>
        {showChip && <StatusChip status={line.status!} kind={kind} />}
      </div>
      {line.source && line.source !== ASSUMED && <p className="mt-0.5 text-xs text-muted">Source: {line.source}</p>}
    </li>
  )
}

/** FR-43 (Pro): the freelancer's business name and logo at the top of the document. */
function BrandBar() {
  const branding = useBranding()
  const logo = safeLogo(branding?.logo)
  const name = branding?.name?.trim()
  if (!logo && !name) return null
  return (
    <div className="mb-4 flex items-center gap-3 border-b border-line pb-4" data-testid="doc-branding">
      {logo && (
        <img src={logo} alt={name ? `${name} logo` : 'Business logo'} className="h-10 w-auto max-w-40 object-contain" />
      )}
      {name && <p className="font-display text-lg font-semibold">{name}</p>}
    </div>
  )
}

export function DocumentView({ doc, id }: { doc: DocModel; id?: string }) {
  return (
    <article
      id={id}
      className="doc rounded-2xl border border-line bg-white p-5 text-[15px] leading-relaxed sm:p-8"
      aria-label={doc.title}
    >
      <BrandBar />
      <header className="border-b border-line pb-4">
        <p className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{doc.title}</p>
        <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{doc.projectName}</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {doc.meta.map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <dt className="text-muted">{k}:</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </header>
      <div className="mt-2">
        {doc.blocks.map((b, n) => {
          if (b.type === 'heading')
            return b.level === 3 ? (
              <h4 key={n} className="mt-4 text-sm font-semibold tracking-wide text-muted uppercase">
                {b.text}
              </h4>
            ) : (
              <h3 key={n} className="doc-h mt-7 font-display text-lg font-bold">
                {b.text}
              </h3>
            )
          if (b.type === 'paragraph')
            return (
              <p key={n} className={`mt-2 ${b.text.startsWith(TBC) ? 'text-miss' : ''}`}>
                {b.text}
              </p>
            )
          if (b.type === 'note')
            return (
              <p
                key={n}
                className="mt-3 rounded-lg border-l-4 border-brand-500 bg-brand-50/60 px-3 py-2 text-sm text-ink"
              >
                {b.text}
              </p>
            )
          if (b.type === 'list')
            return (
              <ul key={n} className="mt-1 list-disc space-y-0 pl-5 marker:text-muted">
                {b.lines.map((l, i) => (
                  <Line key={i} line={l} kind={doc.kind} />
                ))}
              </ul>
            )
          return (
            <Fragment key={n}>
              {/* phone: one small card per row, so no column (like the price) hides off-screen */}
              <div className="mt-3 space-y-2 sm:hidden print:hidden">
                {b.rows.map((r, i) => (
                  <dl key={i} className="rounded-lg border border-line bg-white px-3 py-2 text-[13px]">
                    {r.map((c, j) => (
                      <div key={j} className={j === 0 ? 'font-semibold' : 'mt-1 flex gap-2'}>
                        {j > 0 && <dt className="w-24 shrink-0 text-muted">{b.head[j]}</dt>}
                        <dd className={ID.test(c) ? 'font-mono' : ''}>{c}</dd>
                      </div>
                    ))}
                  </dl>
                ))}
              </div>
              <div className="doc-table mt-3 hidden overflow-x-auto rounded-lg border border-line sm:block print:block">
                <table className="w-full min-w-[36rem] border-collapse text-left text-[13px]">
                  <thead className="bg-canvas">
                    <tr>
                      {b.head.map((h) => (
                        <th
                          key={h}
                          scope="col"
                          className="border-b border-line px-3 py-2 font-semibold whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, i) => (
                      <tr key={i} className="align-top odd:bg-white even:bg-canvas/50">
                        {r.map((c, j) => (
                          <td
                            key={j}
                            className={`border-b border-line px-3 py-2 ${j === 0 && ID.test(c) ? 'font-mono whitespace-nowrap' : ''}`}
                          >
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Fragment>
          )
        })}
      </div>
      <p className="mt-8 border-t border-line pt-3 text-xs text-muted">
        Built by ALIGNORA from the client’s own words. Points marked “{statusText('agreed', doc.kind)}” quote the
        client’s message or an answer they gave; everything else still needs the client’s confirmation.
      </p>
    </article>
  )
}
