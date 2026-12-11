# Design-page kit (how the phase artifacts are made)

Every phase starts with a **design page** (a claude.ai artifact) that Dara approves before anything is built. A copy of each
approved page is kept in `docs/artifacts/` (the claude.ai links belong to the account that published them; another account
may not open them, so the copies are the record).

## Two kinds of page

1. **Full-app pages** (phases 1-16): the app's own look (navy + gold, Rudaw + Poppins, rounded cards) drawn by hand in HTML/CSS,
   with a phone mockup and/or a computer mockup, an Arabic / English switch, a "screen" picker, a side note per screen, and three
   short sections under it: *How it works*, *Data* (what is saved, who sees it), *Not now*. Ends with one question:
   *"Is the design right?"* plus any choice Dara must make.
   - `page-template.src.html` — the page frame (head, styles slot, header, screen picker, stage, sections). It came from phase 6.
     Placeholders: `__BASECSS__` (← `base.css`), `__ICONS__` (← `icons.js`), `__RUDAW__` (Rudaw font as base64), `__LOGO__`.
   - `base.css` — the shared artifact styles (phone frame, app header, cards, buttons, chips…).
   - `icons.js` — the icon set (`IC` object of SVG paths).
   - `example-phone-app/` — phase 16 (offline) as a worked example: `p16.css` + `p16.js` (screens, Arabic and English text in a
     `T` object, side notes), `build.py` (fills the template, writes one copy for the repo without the font and one with the
     font to publish), `shot.cjs` (Playwright screenshots at 1300 px and 400 px to check before publishing).
2. **Mini-form pages** (changes to the temporary mini form): `example-mini-form/` — the mockups are drawn **with the mini form's
   own `style.css`** inside shadow roots, so they look exactly like the real app. `page.html` (outer page), `enc.js` (screens,
   text, mount into shadow DOM; laptop mockup scaled with a ResizeObserver), `build.py`, `shot.cjs`.

## How to make one
1. Copy an example folder to a scratch folder; change the paths at the top of `build.py` (they still point at the old scratch
   folder) and the screens/text.
2. `python3 build.py` → `node shot.cjs` → look at the screenshots (computer and phone, Arabic and English), fix once.
3. Publish the built HTML as an artifact (title in sentence case, one-word icon), give Dara the link, wait for his OK.
4. Save the approved copy as `docs/artifacts/phase-NN-name.html` (without the embedded font) and link it in `PLAN.md`.

Rules that bit us: give new CSS classes unique names (they clash with `base.css`: `.side`, `.sec`, `.bar`, `.me`); scope button
styles (`.app .primary`); sample names and numbers are made up and the page says so; no prices, no durations.
