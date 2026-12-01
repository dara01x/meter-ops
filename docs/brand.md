# Brand: Nawafith Alemaar (نوافذ الإعمار للمقاولات العامة)

Taken from the company's own website (`nawafithalemar.com`, 1 December 2026). The app must look like it: same logo,
colours and type. Keep this file in step with the website if it changes.

## Logo (files in `public/brand/`)
| File | Use |
|---|---|
| `logo-mark.svg` | Symbol only (buildings, lightning bolt, solar panel, gold brackets) on a **light** background. Favicon, app icon, small spaces. |
| `logo-mark-light.svg` | Symbol on a **dark navy** background (sidebar, header, sign-in panel). |
| `logo-full.svg` | Symbol + Arabic name and line "للتجارة والمقاولات العامة" on **light** backgrounds. |
| `logo-full-light.svg` | Same on **dark navy** backgrounds. |
Never recolour or stretch the logo. Leave clear space around it.

## Colours
| Name | Hex | Use |
|---|---|---|
| Navy 900 | `#03142a` | Deepest background, sign-in panel |
| **Navy** | `#051e39` | Main brand colour: header, sidebar, primary buttons, headings |
| Navy 700 | `#0a2b4c` | Hover, raised dark surfaces |
| Navy 500 | `#16456f` | Links, selected states, chart secondary |
| Navy 200 | `#93a8bd` | Text on dark backgrounds, borders on dark |
| **Gold** | `#d49836` | Accent: key buttons, highlights, focus ring, current tab |
| Gold 700 | `#a9741f` | Gold text on light backgrounds, gold hover (dark) |
| Gold 100 | `#f6ead4` | Soft gold background (notices, selected rows) |
| Paper | `#ffffff` | Cards and page |
| Paper 2 | `#f4f6f9` | Page background |
| Paper 3 | `#e9edf2` | Table headers, quiet fills |
| Line | `#dbe2ea` | Borders and dividers |
| Ink | `#0b1c2e` | Body text |
| Muted | `#57697c` | Secondary text |
Gold hover: `#e2a744`. Focus ring: `0 0 0 3px rgba(212,152,54,.45)`.

**Status colours** (the website has none; ours, chosen to sit well with navy and gold): approved/OK green `#1b7f4b`, warning/outdated
amber `#b26a00` (not the brand gold), problem red `#b3261e`, information blue `#16456f` (Navy 500). Never use gold for "OK" or "error".

## Type (changed 2026-12-01, Dara: "i dont like the arabic font")
- **Arabic: Rudaw** (the font of Dara's Gulsher platform, file `public/fonts/rudaw/rudawregular2.ttf`, one weight; the browser draws bold from it). Declared with `unicode-range` for **Arabic script only**, so Latin letters and Western digits never use it (its digits sit low). `letter-spacing: 0` for Arabic.
- **English and numbers: Poppins** (Google Fonts, 400-700).
- Font stack: `"Poppins", "Rudaw", system-ui, sans-serif`. IBM Plex Sans Arabic (the website's font) is no longer used.

## Style (changed 2026-12-01, Dara: "the design looks old and not modern")
**Modern, like the Gulsher platform:** rounded cards (18-22 px) and controls (10-14 px), pill-shaped chips and switches, a soft colour wash and a coloured icon tile on each card (each page has its own calm colour), soft shadows and a small lift on hover, a navy gradient sidebar with the signed-in person at its foot, a navy hero band with a gold line on home screens, generous spacing. The website's colours stay; its flat sharp style is **not** copied.
Navy and white with gold used sparingly for what matters. Arabic first and right to left; the website also has an English switch.
Photography on the website is real field work (substations, bucket trucks, engineers with plans): no stock illustrations.

## Buttons (from the website)
- Primary: navy background, white text. Key action: gold background, navy text.
- Outline: navy border and text, transparent background. On dark: white 40% border, white text.

## Names
Arabic: نوافذ الإعمار للمقاولات العامة. English as the logo spells it: "Nawafith Al-Emaar" (the contract writes "Nawafith Alemaar").
The company's website describes it as developing and upgrading the electricity distribution network in Diyala with smart solutions:
smart meters, electronic billing and consumption follow-up.
