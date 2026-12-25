# IGO Agri Estate

The website and plot planner of the IGO Agri Estate by IGO Agri Techfarms. Visitors choose one of seven surveyed
plots, place goat, seabass and mud crab units on it, and see the layout, the cost and the yearly profit at once,
in plan and in 3D. The plan can be taken home as a proposal PDF.

## Run it

```powershell
npm install
npm run dev      # http://localhost:5183
npm run build    # type-check, then the finished site in dist/
```

## What is in it

- **Home page** (`src/components/landing`): a film of the estate, the seven plots in their real shapes, each project with
  its 3D film and a 3D model to turn, and the ownership models.
- **Planner** (`src/App.tsx`): the layout on the left, projects on the right, cost and profit below the layout. Full view
  fills the window and keeps the projects and the costs as pop-ups at the sides.
- **3D views** (`src/components/canvas`): the whole estate and a single plot, drawn with three.js.
- **Estate tour** (`src/components/Presentation.tsx`): a full-screen presentation for investors.
- **Proposal PDF** (`src/services/proposalPdf.ts`): made in the browser, with a picture of the current view.

## Where the figures come from

- **Plots** (`src/data/estatePlan.ts`): the exact outlines from the "Agriestate layout" drawing, 186 cents in all. Land is
  ₹210 per sq.ft. plus 18% GST, as in the Agri Estate quotation, and is taken to appreciate 10% a year.
- **Projects** (`src/data/sheetProjects.ts`): size, cost and profit as in the IGO ROI documents. The goat unit is quoted
  excluding GST, and the site says so next to its price.
- **Fitting units on a plot** (`src/engine/packing.ts`): 12% of every plot is kept for the farm road, borewell line and
  utilities. Units stay 3 ft inside the boundary with 4 ft between them. Units already placed never move when more are added.
- **Returns** (`src/engine/finance.ts`): yield scenarios (−20%, base, +10%), the owner's share (100, 80 or 70%), payback by
  the month, and 5-year wealth, which is the owner's profit plus the value of the land.
- **Google Sheet sync** (optional, in the planner's menu): only livestock and aquaculture rows are read. If the sheet cannot
  be reached, the built-in figures are used. See `.env.example` for the accepted layouts.

## Films, fonts and logo

- `public/media`: the goat and seabass films are cut from IGO's own 3D film of the estate. The estate film is
  made from the 3D models in this app; the farms shown on the plots are examples.
- `public/media/*-spin.mp4`: each unit photographed from 480 sides in IGO's photorealistic 3D estate page. Visitors turn it by
  dragging (`src/components/ProjectSpin.tsx`). The mud crab film comes from the same scene. Its textures: Babylon.js Assets
  (CC BY 4.0), three.js and ez-tree (MIT), cropped and recoloured.
- `src/assets/fonts`: Inter and Playfair Display, both under the SIL Open Font License.
- `public/igo-logo.jpeg`: the IGO Group logo.
- `public/live`: IGO's live photorealistic estate. It opens as its own page, and runs inside the planner's 3D views and the estate
  tour with the visitor's units (`src/components/canvas/LiveEstate.tsx`). If a host blocks it, the built-in 3D is shown.
