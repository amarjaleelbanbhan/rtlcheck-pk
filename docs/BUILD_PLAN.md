# Build plan (as executed, 29 Nov 2026, deadline 30 Nov 2026)

1. **Inspect**: no prior project. Created `rtlcheck-pk/` beside unrelated projects. Node 22, gh authenticated, Vercel CLI present, no Java, no Firebase CLI.
2. **Research**: DNP-G.110 v1.0 PDF, WCAG 2.2, axe-core/WAVE/axe DevTools, Gemini models/terms → `RESEARCH_AND_DIFFERENTIATION.md`.
3. **P0**: report schema + sanitizers → 7 custom rules + registry + unit tests → MV3 extension + real-browser tests → dashboard import/report/finding/export/print.
4. **P1**: Gemini explain route (consent, auth, validation, fallback) → Firebase anonymous/Google auth + Firestore history + rules → Vercel-ready build (`prebuild` packages extension).
5. **QA**: axe on own pages (fixed contrast, target-size, mobile overflow, label naming), XSS, size limits.
6. **Deferred (P2)**: more rules (numerals, Nastaliq line-height, form `dir` on inputs), Markdown/CSV export, Chrome Web Store listing, Firestore emulator tests.
