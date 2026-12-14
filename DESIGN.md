---
type: Design System
title: LastMile BR Design (iFood brand)
description: iFood brand design system for the courier mockup, App and Campaign registers, recorded from the built frontend after the iFood palette pass.
resource: /DESIGN.md
status: built
seededFrom: iFood Entregador app screenshots + iFood × WGSN Foodservice report (2026-09-15)
note: Refreshed from the shipped build after the iFood palette pass (frontend/src/ui/tokens.css and the feature stylesheets). tokens.css is the code source of truth; change it first, then this file. Sidecar at .impeccable/design.json.
timestamp: 2026-12-10T00:00:00Z
name: LastMile BR
colors:
  red-500: "#ea1d2c"
  red-600-text: "#d41927"
  red-700: "#c81724"
  red-50: "#fdecee"
  red-neon: "#e3072a"
  red-neon-glow: "#ff1f45"
  red-neon-press: "#c4001f"
  alert-500: "#f84040"
  money-500: "#18a868"
  money-700: "#0f7a4a"
  money-50: "#e6f6ee"
  ink-900: "#101010"
  ink-600: "#5c5c5c"
  line-200: "#e8e8e8"
  surface-0: "#ffffff"
  surface-50: "#f8f8f8"
  cream-100: "#f8e8d0"
  forest-900: "#003028"
  mint-300: "#90c898"
  orange-500: "#e87028"
  mustard-400: "#f0a838"
  mustard-700: "#945a06"
  pink-300: "#e880b0"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(40px, 13cqw, 54px)"
    fontWeight: 800
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  display-thin:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(40px, 13cqw, 54px)"
    fontWeight: 200
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "36px"
    fontWeight: 800
    lineHeight: 0.95
  title:
    fontFamily: "-apple-system, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "28px"
  value:
    fontFamily: "-apple-system, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: "28px"
    fontFeature: "tnum"
  body:
    fontFamily: "-apple-system, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  body-secondary:
    fontFamily: "-apple-system, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "-apple-system, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "16px"
    letterSpacing: "0.04em"
  mono:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, Liberation Mono, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
rounded:
  button: "12px"
  card: "16px"
  sheet: "24px"
  pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-6: "24px"
  space-8: "32px"
  space-12: "48px"
components:
  button-primary:
    backgroundColor: "{colors.red-500}"
    textColor: "{colors.surface-0}"
    typography: "{typography.body}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "{colors.red-700}"
  button-outline:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.red-600-text}"
    rounded: "{rounded.button}"
    height: "52px"
  button-outline-hover:
    backgroundColor: "{colors.red-50}"
  button-disabled:
    backgroundColor: "{colors.line-200}"
    textColor: "{colors.ink-600}"
  card:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.card}"
    padding: "16px"
  pill-neutral:
    backgroundColor: "{colors.surface-50}"
    textColor: "{colors.ink-600}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  pill-ink:
    backgroundColor: "{colors.ink-900}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  nav-item:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-600}"
    typography: "{typography.label}"
    height: "56px"
  nav-item-active:
    textColor: "{colors.red-600-text}"
  progress-track:
    backgroundColor: "{colors.line-200}"
    rounded: "{rounded.pill}"
    height: "8px"
  progress-fill:
    backgroundColor: "{colors.red-500}"
    rounded: "{rounded.pill}"
  progress-fill-mission-active:
    backgroundColor: "{colors.ink-900}"
  campaign-hero:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    rounded: "0 0 24px 24px"
    padding: "24px 20px 16px"
  mission-card:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.card}"
    padding: "16px"
  mission-card-completed:
    backgroundColor: "{colors.red-neon}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.card}"
    padding: "16px"
  mission-card-claimed:
    backgroundColor: "{colors.surface-50}"
    textColor: "{colors.ink-900}"
  standing-card:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.card}"
    padding: "16px 16px 16px 20px"
  badge-tile:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.card}"
    padding: "12px 4px"
  badge-tile-selected:
    backgroundColor: "{colors.surface-50}"
    textColor: "{colors.ink-900}"
  ranking-row:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    height: "48px"
    padding: "0 16px"
  ranking-row-me:
    backgroundColor: "{colors.red-50}"
    textColor: "{colors.ink-900}"
  ranking-gap:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-600}"
    height: "28px"
  prize-feature:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.card}"
  loyalty-card:
    backgroundColor: "{colors.ink-900}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.card}"
    padding: "20px 16px 16px"
  reward-reveal:
    backgroundColor: "{colors.surface-0}"
    textColor: "{colors.ink-900}"
  reward-cta:
    backgroundColor: "{colors.red-500}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.button}"
    height: "52px"
    width: "100%"
---

# Design System: LastMile BR (iFood brand)

## Overview

**Creative North Star: "The Corre and the Prize"**

An internal concept mockup in iFood branding (see PRODUCT.md, Brand Commitments). The courier reads it at a red light, phone on the handlebar, in midday sun, for two seconds at a time. So the system is light theme only, high contrast, 48px targets, one primary action per screen, pt-BR copy in the app's own voice ("Gerar rota", "Cheguei", "Ver mais", "seu corre").

Two registers live in one product, both on the iFood palette of white, black and red, with green only for money. The **App** register owns every task and copies the iFood Entregador app: white cards on a pale gray field, iFood red as the only action colour, the system font. The **Campaign** register appears only where the courier is rewarded: the same white and ink, plus Barlow Condensed in a thin-plus-heavy pairing, flat authored emblems, one photograph for the grand prize, and the neon red outlier on a mission that is ready to claim.

| Register | Where (as built) | Source of truth | Mode |
|---|---|---|---|
| **App** | Início, Rotas, Rota em andamento, Ganhos, Assistente, Perfil (body) | iFood Entregador app (`docs/research/ifood-entregador/images/`) | Operate: restrained, familiar |
| **Campaign** | Missões (hero, missions, badges, ranking, prize feature, reward reveal); Perfil Fidelidade card; reward tags in Ganhos; mission summary and ranking medal on Início | iFood × WGSN report (`docs/research/ifood-brand/`) | Celebration inside Operate: display type, one neon outlier |

**The Reward-Only Campaign Rule.** The App register owns every task. Display type and red-neon appear only where the courier is rewarded, and never on a step of the delivery flow (Rotas, Rota em andamento).

**Key Characteristics:**
- Light theme only; 430px phone column, shown inside an iPhone frame on desktop.
- iFood palette: white, ink black, iFood red; green only for money.
- Flat cards with 1px hairlines; shadow only on what floats over the map and on the neon outlier.
- Everything calm, one thing loud: a completed mission burns neon red.
- Small text always uses the legible shade of a colour (`-600-text`, `-700`), never the swatch.
- System font for work, Barlow Condensed thin + heavy for celebration.

## Colors

Restrained in both registers: white and gray neutrals, ink black, one iFood red family, one green. Campaign hues (mint, orange, mustard) survive only as small tier and source accents.

### Primary
- **iFood Red** (red-500): primary buttons, the reward CTA, default progress fill, active nav icon fill, availability switch on, active route stop, focus rings, brand mark, hero dashed trail, motorcycle prize icon and "Prêmio atual" value, the red ring on top-tier ranking medals. Fills, icons and text of 20px bold or larger only.
- **Legible Red** (red-600-text): red text at body and label sizes: outlined button label, active nav label, "Ver mais" links, inline errors. 5.3:1 on white.
- **Pressed Red** (red-700): hover and pressed state of every filled red action (Button primary, reward CTA, Início CTA, Assistente send).
- **Red Wash** (red-50): outlined button hover, hero jump-link hover, hero sun disc, the courier's own Top 10 row, Ganhos reward tags, text selection, the 3px halo around the active route stop, emblem grounds.
- **Neon Red** (red-neon): the outlier. Fill of a completed, claimable mission card (Missões and the Início summary) and its checkpoint dot. White text on it is 4.85:1.
- **Neon Glow** (red-neon-glow): the 1px border, 2px ring and coloured glow around red-neon only. Never text, never a fill behind text (white is 3.8:1).
- **Neon Press** (red-neon-press): declared for the pressed neon state; no live use in the build yet.
- **Alert Red** (alert-500): status banner fill (Bloqueio), unsent-message marker, failed-message border.

### Secondary
- **Money Green** (money-500): money values at 20px bold and up (balance, earnings, Início mission reward), green zone pill on the map, money progress fill, promo tag dot.
- **Deep Money** (money-700): money text at small sizes and on chips: mission reward "+R$ 25,00", R$ 1.000 prize, reward reveal value, money chip on the neon card. 5.4:1 on white.
- **Money Wash** (money-50): promo and money pill background.

### Tertiary (accents only)
- **Mustard** (mustard-400): Ouro tier word and tier mark on the ink Fidelidade card (9.6:1 on ink), Ranking tag dot in Ganhos, emblem accents.
- **Mint** (mint-300): Diamante tier word and tier mark on ink (10:1), Fidelidade tag dot in Ganhos.
- **Streak Orange** (orange-500): Missão tag dot in Ganhos; mixed into the Ouro tier ring.
- **Reserved** (cream-100, forest-900, mustard-700, pink-300): declared in tokens.css from the earlier cream campaign; the palette pass retired them from every live surface. Do not reintroduce them without a system change.

### Neutral
- **Ink** (ink-900): primary text, display type, the ink pill and "VOCÊ" tag, Fidelidade card field, active mission progress, claimed checkpoint, selected badge border, Início ranking medal.
- **Graphite** (ink-600): secondary text, inactive nav, captions, "Foto ilustrativa", the ranking "…" gap, claimed progress, "simulado" label outline.
- **Hairline** (line-200): card borders, dividers, progress track, dashed mission path, disabled button, locked emblem ground.
- **Paper** (surface-0): cards, sheets, the Missões hero, the reward reveal, bottom nav.
- **Field** (surface-50): screen background, claimed mission, selected badge, hero jump links, XP and period chips.

**The Green Is Money Rule.** Green marks money and nothing else; red marks action, brand or the claimable outlier, and never a money value. On the neon card money sits in Deep Money on a white chip.

**The One Neon Rule.** red-neon marks a completed mission waiting to be claimed and nothing else. Active progress is ink, claimed is graphite, so the neon card is the only loud surface on the screen.

**The Legible Shade Rule.** red-500, money-500 and mustard-400 on white are fills, icons and 20px-bold-plus values. Any smaller text in those hues uses red-600-text or money-700.

## Typography

**Display Font:** Barlow Condensed (weights 200, 600, 800; loaded with next/font as `--font-campaign`, falling back to Arial Narrow)
**Body Font:** the platform system stack (-apple-system, Segoe UI, Roboto, system-ui), matching the iFood app

**Character:** The system font does the work and disappears; Barlow Condensed, uppercase and tight, arrives only to celebrate, in the WGSN pairing of a whisper-thin word over a heavy word.

### Hierarchy
- **Display** (200 + 800, clamp(40px, 13cqw, 54px), 0.9, uppercase, ink): Missões hero ("MISSÕES" thin / "DA SEMANA" heavy); 64px in the reward reveal; 44px heavy over 32px thin in white on the Fidelidade card.
- **Headline** (800, 36px, 0.95, uppercase): Campaign section titles and the motorcycle prize caption. Ranking position "#12" runs at 72px/0.85; next-tier line at 600, 22/26; Top 10 positions and the "…" gap at 800, 22px.
- **Title** (600, 20px, 28px): App screen and card titles.
- **Value** (700, 24px, 28px, tabular numerals): money and counts ("R$ 97,30").
- **Body** (400, 16px, 24px): default text and button labels (600).
- **Body secondary** (400 or 600, 14px, 20px): addresses, meta lines, pills, section leads.
- **Label** (600, 13px, 16px, 0.04em, uppercase): App screen headers ("ROTAS DISPONÍVEIS") and campaign sub-heads ("PRÊMIOS DO MÊS", "TOP 10"); same size in mixed case for nav labels.

**The Thin and Heavy Rule.** Campaign display titles pair a 200 word with an 800 word; display type never appears in the App register.

**The Tabular Money Rule.** Every money value, count, points total and position uses tabular numerals.

## Layout

A single phone column, max 430px. On narrow viewports it fills the screen at 100dvh; at 600×640 and up it sits inside an iPhone frame SVG, sized by viewport height, with container-query units (cqw) driving the safe area and the display clamp. The screen pads 20px; cards pad 16px and stack 12px apart; Campaign sections stack 32px apart. Spacing runs on a 4px base (4, 8, 12, 16, 20, 24, 32, 48). Touch targets are 48px minimum; primary buttons are 52px tall and full width. The bottom nav is sticky at the foot, five equal columns, 56px tall plus a 1px top hairline. The Missões hero bleeds to the screen edges with negative margins, closes with a bottom hairline and sheet-radius bottom corners; the reward reveal is a fixed full-screen sheet capped at the frame width.

## Elevation & Depth

Flat by default: depth comes from tonal layering (paper cards on the gray field) and 1px hairlines. Shadow appears only on elements floating over the map and as light around the neon outlier.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 2px 8px rgb(0 0 0 / 0.12)`): balance pill and money zone pill over the Início map, and the simulation console's "About the modes" popover.
- **Neon glow** (Missões: `0 12px 28px -10px` red-neon-glow at 75% plus `0 4px 10px -4px` red-neon at 60%; Início: 2px red-neon-glow ring plus `0 6px 20px` glow at 45%): only on a red-neon card; it reads as emitted light, not lift. Ignites over 640ms on the ease-out curve; static under reduced motion.
- **Stop halo** (`box-shadow: 0 0 0 3px var(--red-50)`): ring around the active stop in the route timeline. A ring, not a lift.

**The Flat Card Rule.** Cards are flat with a 1px hairline border; never give a card a shadow. The neon glow on a completed mission is the single exception.

## Shapes

Gently rounded and friendly: buttons 12px, cards 16px, the hero and sheets 24px on the open corners only, and pills, chips, progress bars, jump links and dots fully round. Route stops are small dots joined by a 2px hairline; mission checkpoints are 16px rings on a dashed hairline path, so the mission list reads as a route (ink fill when claimed, neon fill when completed). Badge emblems are authored flat silhouettes (circle, hexagon, shield and others) on a 56px square, with no outlines. Campaign icons are filled shapes on a 24px grid; nav icons are 1.75 stroke outlines that fill when active.

## Components

### Buttons
- **Shape:** gently curved (12px), 52px tall, 20px side padding, 600 body type.
- **Primary:** red fill, white label; hover darkens to Pressed Red over 200ms.
- **Outline:** white fill, 1px red border, Legible Red label; hover fills with Red Wash. On the neon card it is the claim button: white border, 700 label, white focus ring.
- **Disabled:** hairline fill and border, graphite label.
- **Focus:** 2px red outline at 2px offset (ink outline on the neon card and the reveal CTA).

### Chips and Pills
- **Style:** fully round, 4px 12px, 600 14px. Tones: neutral (field fill, hairline border, graphite), money (money wash), red (red wash), ink (black capsule, white text, used for time slots and the "VOCÊ" tag).
- **Campaign chips:** XP and period chips are field gray with a hairline and ink text; on the neon card they turn white with neon text. Ganhos reward tags are Red Wash with ink text and a coloured dot (mint for Fidelidade, orange for Missão, mustard for Ranking).
- **"simulado" label:** lowercase, 13px, graphite outline pill (white outline on the ink Fidelidade card). Every mock ranking and earnings figure carries one.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** paper on the gray field; ink for the Fidelidade card; red-neon for a completed mission.
- **Shadow Strategy:** none, except the neon glow (see Elevation).
- **Border:** 1px hairline; claimed missions drop to the field colour.
- **Internal Padding:** 16px.

### Navigation
- **Bottom nav:** Início · Ganhos · Missões · Assistente · Perfil. Authored 24px icons (house, wallet, pennant, speech bubble with three dots, person) at 1.75 stroke over a 13px 600 label. Inactive is graphite outline; active fills the icon shape in iFood red, flips its interior dots to white, and turns the label Legible Red. Color and fill transition over 200ms. `aria-current="page"` marks the active tab.
- **Missões jump row:** three 48px field-gray pill links with a hairline on the white hero (Missões · Badges · Ranking), each with a filled campaign icon; hover fills Red Wash.

### Progress Bar
8px fully round track in hairline gray; the fill is iFood red by default and money green by tone, and grows over 600ms on first view. On mission cards active progress is ink, claimed is graphite, and on the neon card the fill is white on a 30% white track.

### Mission Card (signature)
A paper card on a route-like spine: a 16px checkpoint ring and a dashed hairline path between cards. Title 18/24 600, reward in Deep Money (or a field-gray XP chip), progress bar with a tabular "4/8" count, meta line with a period chip and the expiry. When complete, the card becomes the neon outlier: red-neon fill, glow border, white type, money on a white chip, and a full-width white "Resgatar recompensa" outline button. The Início mission summary repeats the same neon treatment for a completed mission.

### Badge Grid and Emblems (signature)
Three-column grid of 112px-min paper tiles with a 56px emblem over the name. Each badge has its own authored flat emblem in the iFood palette (ground, figure, accent, detail drawn from red-500, red-50, ink-900, white and a mustard accent): delivery bag with "1", flame on a hexagon, shield with three Score steps, and so on. Hover turns the border ink and lifts the emblem 2px; selection keeps the ink border on a field-gray tile, and the white detail panel below (`aria-live`) shows the date earned or how to earn it.

**The Silhouette Lock Rule.** A locked badge draws the same emblem as a single-tone gray silhouette (hairline and graphite), so the courier sees what they are chasing; never a padlock tile or a blank.

### Ranking Standing and Prize Feature (signature)
The standing card is a white hairline card: the position in 72px heavy display, then points and the current prize as uppercase-labelled facts (prize value red for the moto, Deep Money for R$ 1.000, ink otherwise), then the next-tier line under a hairline. The prize legend opens with the **prize feature**: the Yamaha MT-03 photograph (`/illustrations/moto.webp`, from `moto.png`) shown whole at 4:3, wheels included, inside a white hairline card with card radius, captioned "Moto 0 km" in 36px heavy ink display, the place range, and a graphite "Foto ilustrativa" note. The other prizes follow as rows with a 40px round hairline icon (cash in Deep Money, ink for R$ 100).

**The Name Below the Top Rule.** Top 10 is a white list of 48px rows (position, name, points, prize icon). When the courier ranks below #10, the board continues with a 28px "…" gap row (graphite, heavy display, labelled "posições omitidas" for screen readers) and then the courier's own row with their name and true position (`<ol start>`). The courier's row, in or below the Top 10, is Red Wash with an ink "VOCÊ" tag.

### Fidelidade Card (Perfil)
An ink card: 32px thin over 44px heavy white display, the tier word in its tier colour (mustard for Ouro, mint for Diamante), a 56px tier mark, and a white-outline "simulado" tag.

### Reward Reveal (signature)
A full-screen white sheet after a claim: flat coins illustration, thin-plus-heavy ink display title at 64px, the mission name, the value in 56px Deep Money display (ink for XP), and one full-width red CTA. One orchestrated entrance under 900ms: the sheet rises in 240ms, the art at 80ms, the title at 260ms, the mission at 360ms, the value pops from 0.86 scale at 440ms over 460ms. All on the ease-out curve; reduced motion shows it static.

### Map Overlay (Início)
Map image fills the top; the balance pill (white capsule, red brand mark, money value, hide toggle) and the green zone pill float on it with the Float shadow. The availability switch is a 52×32 track that turns red when online. The ranking medal below is a 56px ink disc with a white position, ringed in red for the moto and R$ 1.000 tiers, neutral field gray when there is no prize.

### Assistant
Chat bubbles in the App register; a three-dot typing indicator pulses on a 1.2s loop and stops under reduced motion. Unsent messages show an Alert Red marker and a retry.

## Simulation Console

A presenter tool around the phone frame, not a courier screen. It sits outside both registers: its mode is **Operate** (scanability and familiar controls first, brand in small details), and it borrows only the tokens in `frontend/src/ui/tokens.css`. The Reward-Only rule still holds: no display type and no red-neon anywhere in the console.

**Layout.** Three columns side by side at every width: the scenario column (min 240px), the phone column (434px at most, shrinking with viewport height), and the request column (min 280px, 1.3fr). Side columns are flat white with 1px hairline dividers and scroll on their own. The page scrolls horizontally only when the viewport is narrower than the three minimum widths together. The phone mounts only when the ready gate is open.

**Mode toggle.** A segmented control on the field fill with a hairline border. The active option is an ink pill (`pill-ink`) and the only loud state in the console. "About the modes" opens an explainer popover: complexity (low for fixture, medium for live), pros and cons for each mode, and one line on why both exist. The popover is the one shadowed surface, using Float.

**Scenario list.** Flat hairline rows, 48px minimum. The selected row takes an ink border on a field fill; a disabled row dims to graphite and names its reason in ink weight 600 (for example "live only"). The guided controls (step count, caption, Next, Reset, Clear) sit above the list so the primary action never scrolls out of view.

**Buttons.** Next is the primary button (red-500, white label). Reset is the outline button. Both reuse `frontend/src/ui/Button`. Reset is disabled while demo data reseeds.

**Ready gate and alerts.** While demo data reseeds, the phone column shows a single graphite status line in place of the frame. A failed reset shows the error in legible red-600-text. The unreachable-API notice and the failed-step notice use an alert-500 band with ink text, matching the app's status banner.

**Request entry.** One summary row per request, in start order. Time, `UI --> Service`, method, path, and status are set in mono (`--font-mono`, 13px/18px) with tabular numerals. The method is an ink pill. A hairline pill tags the source as `step` or `screen`. The outcome label closes the row. Expanding the row shows the request headers (Authorization redacted), the request and response JSON formatted at two spaces, and X-Request-ID when the server reports one.

| Outcome | Label | Fill | Text |
| --- | --- | --- | --- |
| success | Success | money-50 | money-700 |
| client error | Client error · {code} | mustard-400 | ink-900 |
| server error | Server error | alert-500 | ink-900 |
| network error | Network error | alert-500 | ink-900 |
| pending | Pending | surface-0 with line-200 border | ink-600 |

The fill carries the colour. The text stays ink on mustard-400 and alert-500, which keeps it legible where red or amber text would not be. Outcome pills use the 4px 12px pill shape at 14px weight 600.

**Mono rule.** Monospace is only for data: timestamps, paths, methods, status codes, headers, and JSON. Everything else in the console uses the system stack.

**Motion.** State changes run on `--motion-fast` (200ms) with `--ease-out`. Reduced motion sets them to zero.

**Console don'ts.** No display type, no red-neon, no card shadows (the popover is the exception), no eyebrow labels above headings.

## Explainer register

A scoped exception to the light-only rule, and it exists only inside the console stage, behind the **App | RAG** switch. The phone and every courier screen stay light. The explainer is a presenter tool that animates how the route assistant answers one question (Pergunta, Guardrail, Banco de evidências, Seleção, Validação, Resposta). It is drawn in code with Remotion's `Player` at 1280x720, 30 fps; there is no video file.

- **Canvas.** Black `#000` with white text. Secondary text is white at 62% (7.3:1); strokes and idle borders are white at 24% and never carry text. The one accent is red-500: the active pipeline node, the packet, the matched-term underline, the connector, the redaction token, the blocked gate and cross. Red-500 is 4.4:1 on black, so it is for fills, strokes and large type only; small text stays white. No green: nothing here is money.
- **Type.** Chapter titles use Barlow Condensed (`--font-display`) at 800, uppercase, 76px, inside the canvas only. Data (fact ids, field paths, normalized question, redaction tokens, status) uses `--font-mono`. The question and the courier's answer use the system UI stack. Canvas text is never below 20px at 1280 wide, so it stays readable when the player scales to the 880px stage column.
- **Layout.** When the RAG view is active the shell sets `data-view="rag"` and the middle column widens from `minmax(0, 434px)` to `minmax(0, 880px)`; both side columns stay visible. The phone host is `hidden` but mounted, so its screen and state survive the switch.
- **Persistent pipeline.** Six nodes at the top of the canvas. The active node is red-500, passed nodes are white, upcoming nodes are hollow, skipped nodes are struck through. The path behind the active node fills as the chapter plays.
- **Scenes.** Evidence is a table: source fixture rows cross a dashed allowlist into the snapshot, and the private note is struck and dropped. The guardrail is a gate: a clean question opens it and PII morphs to `[REDACTED_*]`; an unsafe one stops at the closed gate and rebounds. Selection shows the normalized question with matched terms underlined and a connector to the chosen fact. Validation draws a tick or cross per id against the snapshot. The answer is the courier's message bubble plus a status chip. Skipped chapters show a dashed cut and the reason.
- **Motion.** `spring` and `interpolate` only, driven by the composition frame; no CSS animation. Entrances use the console's exponential ease-out. Under `prefers-reduced-motion` each chapter draws its settled final frame, and the chapter bar still navigates.
- **Controls around the canvas** are the console's Operate register: white chrome, ink pill for the active switch option, 40-48px targets, ink focus rings on white and white focus rings on the black screen. The black screen holds the canvas, the subtitle, the chapter bar (per-chapter red progress, skipped chapters struck through and marked "pulado") and Pausar, Repetir and narration controls. No scrubber. Narration is the browser's pt-BR speech with subtitles; without a pt voice the control reads "Narração indisponível" and subtitles continue.
- **Live check.** "Conferir na API" appears only in Ao vivo mode and asks the real route assistant the same question through the API client, so the request shows in the dataflow panel.

## Do's and Don'ts

### Do:
- **Do** take values from `frontend/src/ui/tokens.css`; add a token there before using a new colour twice.
- **Do** use red-600-text or money-700 for any text below 20px bold in red or green.
- **Do** keep money in tabular numerals and green; label mock figures "simulado".
- **Do** keep motion on `--ease-out` (cubic-bezier(0.16, 1, 0.3, 1)): 200ms for state, 600ms for progress, 640ms for the neon ignite, under 900ms for the reveal, and zero under `prefers-reduced-motion`.
- **Do** draw icons as authored inline SVG: outline-to-fill in the nav, flat filled shapes in the Campaign register.

### Don't:
- **Don't** put display type or red-neon on any delivery-flow step (Rotas, Rota em andamento).
- **Don't** use red for money; green means money, red means action, brand or the claimable outlier.
- **Don't** use dark mode (the Explainer register inside the console stage is the one exception), CSS gradients, glassmorphism, or generic icon tiles.
- **Don't** present mock numbers (ranking, earnings) as real; label them "simulado" in the UI and keep the values in fixtures.
- **Don't** add shadows to cards (the neon glow on a completed mission is the one exception).
- **Don't** add kicker or eyebrow labels above titles.
