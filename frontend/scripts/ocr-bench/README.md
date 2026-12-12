# Image-reading benchmark (FR-37)

Measures the browser reader (`src/lib/ocr.ts` + `src/lib/ocrLayout.ts`) on 11 made-up images whose exact text is
known: WhatsApp light and dark, an Instagram-style chat, a small desktop crop, an email, a notes list, a
WhatsApp-forwarded (compressed) screenshot, and four photos of screens or paper (tilted, soft, uneven light).

```bash
cd frontend && npx vite --port 5173      # in another terminal
cd frontend/scripts/ocr-bench && node make.cjs && node run.cjs
```

Scores per image: **recall** (the message words read correctly, in order), **noise** (words in the output that
are not the client's: times, ticks, status bar, misreads), **whole** (messages that come out on one line, so they
are never cut into broken sentences). Uses the Playwright that is installed globally in the build sandbox.
