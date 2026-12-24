# IGO Agri Estate — Interactive Land & ROI Configurator

React + Vite + TypeScript + Tailwind, three.js (@react-three/fiber, drei), Framer Motion, Recharts, jsPDF.

```powershell
npm install
npm run dev      # http://localhost:5183
npm run build    # type-check + production build into dist/
```

## How it works
- **Data** — `src/data/cropProfiles.ts` turns rows of the *IGO ROI - 2026 → ROI DASHBOARD* tab into projects.
  The sheet has no land area, so each crop has a profile (footprint, 3D model, CapEx %). Per-acre crops are
  sold in ⅛-acre modules (5,445 sq.ft.) with cost and return scaled by ⅛. Yearly profit = ROI ÷ period, flat for Years 1–5.
  A snapshot of the sheet ships as seed data; **Sync Google Sheet** pulls the live tab (falls back to the snapshot on any error).
  Hydroponics and Biofloc are not in the sheet yet and are marked *Indicative*.
- **Land** — ₹40 L/acre (0.5 acre = ₹20,00,000), 10%/yr appreciation (override with a plots sheet).
- **Layout engine** — `src/engine/packing.ts`: 3:2 plot, 12% infrastructure strip at the entry (road, arch, borewell/tank/solar/utility),
  5 ft setbacks, 6 ft service aisles, first-fit decreasing-height shelf packing with 90° rotation. "Fits" means the packer can place it.
- **Finance** — `src/engine/finance.ts`: scenario multiplier (0.8 / 1.0 / 1.1), investor share (100 / 80 / 70%),
  monthly-interpolated payback, 5-year wealth = cumulative investor profit + appreciated land.
- **Proposal PDF** — `src/services/proposalPdf.ts` (client-side, includes a snapshot of the current estate view).

Logo: `public/igo-logo.jpeg`.

Landing page film: `public/media/` holds the silent hero loop (`hero.mp4`, `hero-phone.mp4`), the narrated films (`film-en.mp4`, `film-ta.mp4`) and one picture per farm unit. Unit text, figures and film chapter times are in `src/data/filmData.ts`.

3D walkthrough: `public/walkthrough/` is a standalone page with its own copy of three.js, opened in a frame from the landing page.

WhatsApp number for enquiries: `src/data/contact.ts`.
