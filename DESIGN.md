# SYMBIOSE: design system

Direction: **Architectural Industrial**. How it was chosen: [design/concepts/README.md](design/concepts/README.md).
Tokens live in `frontend/app/globals.css`; shared components in `frontend/app/`.

## 1. Identity and principles

The signature is **the core sample** ("la carotte"). A geologist reads the ground from a drilled core; SYMBIOSE reads a building the same way.

1. **Material first.** Large scale: a rendered sample. Small scale: an architectural section hatch. Never a decorative icon in their place.
2. **Rules, not boxes.** Sections are separated by a 1px basalt rule. Limestone fills are for forms, market cards and the QR panel.
3. **Every mark means something.** A layer's width is a weight; a status square's level is a step.
4. **Copper is for action.** Copper marks what to press, what is yours, or how much is done.

**Mark:** two interlocking pieces, like a half-lap joint; the gap draws an S. One colour only. Source: `brand.tsx`, `icon.svg`. Keep one bar-width of clear space; minimum 16px.

## 2. Colour

| Token | Value | Role |
|---|---|---|
| `--basalt` | #202B2B | Text, navigation, section rules |
| `--graphite` | #354343 | Hover on basalt |
| `--copper` | #B66B48 | Progress bars, own steps, link underline |
| `--copper-deep` | #8F4A2C | Primary buttons, focus. Darker than the brief's copper so white text is readable |
| `--clay` / `--clay-light` | #D5A47E / #F0DCC8 | Selection / attention banners and errors |
| `--sage` | #A9B99A | Delivered |
| `--steel` | #718A96 | In transit |
| `--limestone` | #E9E3D6 | Raised surfaces |
| `--off-white` | #F5F3ED | Page |

In components use the role tokens: `background`, `surface`, `foreground`, `muted`, `line`, `line-strong`, `accent`, `warn-soft`.

**Material families** (`material-groups.ts`, shared by charts, swatches and the 3D viewer):
concrete #A9AEB0, brick #A14A26, steel #2B5890, wood #DC9A22, glass #149480, other #3F3633, to check #DC2F63, not counted #C4C0B4.
"To check" is deliberately outside the palette: it asks the user to fix something. Some pairs are close for colour-blind readers, so charts always add a hatch and a written label. The 3D viewer has a legend but no hatch.

## 3. Typography

| Role | Face | Setting |
|---|---|---|
| Display, headings | Space Grotesk 500 | tight tracking |
| Body, labels | Inter 400/500 | |
| Large numbers | Space Grotesk 500 | class `display` |
| Tables, prices | Inter | `tabular-nums` |
| Codes, technical values | IBM Plex Mono | QR codes, waste codes, lot numbers, landing page figures |

Sizes: 14, 15, 16, 18, 20, 24, 30, 36, 48, 72px. Reading width 65–70 characters.
Format numbers with `number()`, `tonnes()` or `dinars()`: the narrow French space is hard to see in large numbers.

## 4. Spacing and grid

4px base. Inside a group 4–12, between items 16–24, between sections 48. Navigation 256px; content up to 1280px, left aligned. Breakpoints: 640, 768, 1024 (side navigation), 1280.

## 5. Radius and elevation

Controls 2px, surfaces 0. No shadows: depth comes from colour and rules.

## 6. Iconography

Lucide, 16–20px, for navigation and actions only. No icon in a coloured tile, none beside a statistic.

## 7. Buttons

`btn` + `btn-primary` or `btn-secondary`; `btn-sm` in rows. Heights 44 and 36px. One primary per group. Secondary inverts to basalt on hover.

## 8. Inputs

`field`: 44px, near-white, 1px strong border, label always above. Errors use `FormError` (clay, `role="alert"`). File drop uses `crop-marks`, the corner marks of a drawing sheet.

## 9. Navigation

The current page is a slab in the page colour that touches the content: at the right edge on desktop, at the bottom edge on mobile.

The QR action is not in the page list. It has its own clay block (`QrLink`): "Scanner un QR code" for the collector, "Mes QR codes" for sellers and buyers, with the number of codes to show. On mobile it stays in the top bar.

## 10. Cards and tables

Only market lots are cards: sample, weight, price, place, action. Everything else is a ruled list (`LotList`) or a table with right-aligned numbers.

## 11. Charts

- `Strata`: what a building is made of. Widest layer first, 2px gaps, hatch + colour, direct labels when a layer exceeds 14%, tooltip on each layer. `vertical` for a site page.
- `Bar`: one share or one ranking, always with its number written beside it.
- No pie, no second axis, no rainbow.

## 12. Status

`StatusBadge`: a square that fills through the eight steps of a lot. Copper = sale, steel = transport, sage with a tick = delivered, diagonal = withdrawn. The label is always written.

## 13. Imagery

- `public/carotte.webp`: login only.
- `public/materiaux/<code>.webp`: one sample per material code, through `MaterialSample`.

These are computer-rendered illustrations of a material *type*, not photos of the lot for sale. A new material needs an image with the same camera, warm light and limestone floor. No stock photos of leaves, hands or globes.

## 14. Motion

150–250ms for states, `--ease`. Two authored moments: layers settle once when a chart appears, and the login core slides to another depth for each space. Both stop with `prefers-reduced-motion`.

## 15. Landing page

Files: `frontend/app/_landing/`, images in `frontend/public/accueil/`. Scroll effects are CSS (`animation-timeline: view()`): without support or with reduced motion, everything is simply visible. The 3D model loads only near its section. Every figure is a real result or has a source. Keep the law quotes word for word, and keep the photo credits in the footer.
