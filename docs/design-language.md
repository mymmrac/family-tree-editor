# Design language

## How to use this design language

**Goal:** Learn this template's design language — then design **anything** (different page type, product UI, campaign, dashboard) with the same rigor.

**This is not a build spec.** You are not required to reproduce this template's section list, copy, layout order, or source stack.

**Design language stack** (read top-down, build bottom-up):

| Layer | Section | Use when building |
| --- | --- | --- |
| 0 | Anti-slop | Universal guardrails — always |
| 1 | Design principles | Taste and system character — internalize first |
| 2 | Design tokens | All colour, type, spacing values |
| — | Motion system | Transferable animation vocabulary |
| — | Imagery direction | Which image media + art styles fit |
| 3 | Primitive components | Atoms for any screen |
| 4 | Reference components | Study source compositions — adapt or omit |
| — | Composition guide | Apply language to the user's brief |

| Do | Don't |
| --- | --- |
| Internalize principles and token *relationships* | Copy every reference component for unrelated briefs |
| Reuse **primitives** in new combinations | Treat **reference components** as mandatory blocks |
| Match spacing, type, and colour *relationships* | Paste hash asset paths or brand names as defaults |
| Pick image **medium** and **style** from Imagery direction | Drop anime, watercolor, or lifestyle photos into a technical dark SaaS language |
| Add npm/CDN libraries when they improve UI/UX — map to tokens and motion | Add colours, fonts, or motion outside **Design tokens** and this language |
| Implement in the **user's** stack when known (React, Vue, Tailwind, etc.) | Force vanilla HTML because the source template used it |
| Port snippets to components, utilities, or design tokens in their stack | Treat **Dependencies (from source)** as a closed allowlist — it is reference only |
| **Implement responsive** — mobile through desktop; preserve token relationships across breakpoints | Ship desktop-only because the source template was cloned desktop-first |

**Responsive (build rule):** Source templates are often extracted **desktop-first** — responsive `@media` rules may be absent or incomplete in reference snippets. That is expected. When you **build** from this design language, you **must** implement responsive layout and type (stack columns, scale display type, touch-friendly targets, readable line lengths). Infer breakpoints from token tiers and layout habits in **Design principles**; do not require per-reference-component responsive specs in this file.

When the user asks for something unlike the source (e.g. SaaS dashboard from a portfolio template), keep principles + tokens + motion + imagery vocabulary; invent new layouts using primitives.

**Anti-slop:** follow **### Anti-slop (builder) — hard rules** below only — do not add colours, fonts, casing, layout, or motion outside **Design tokens**, **Primitive components**, **Reference components**, **Motion system**, and this section.

### Anti-slop (builder) — hard rules

**Language contract:** everything you may use is in **this DESIGN.md** — read **How to use this design language** first. This file teaches craft; **Reference components** are reference studies, not mandatory blocks. Stay inside **Design tokens**, **Primitive components**, **Motion system**, **Imagery direction**, and this section when building. **Dependencies (from source)** is informational — see **Libraries & dependencies**.

Map legacy terms when reading rules below: **FIXED SPEC → Design tokens + Reference components**; **### Tokens → Design tokens**; **Section patterns / Section recipes → Reference components**; **CONTENT SLOTS / MEDIA SLOTS → copy and assets in reference components and snippets**.

Design tokens and documented section exceptions win when composing new pages from this design language. **Every rule below is mandatory.**

#### Casing & uppercase

**Default: sentence case everywhere** unless **Design tokens** or **Reference components** document `text-transform` on that exact element.

- This template may use `text-transform: capitalize` — preserve only where **Typography scale** or primitive/section docs name the selector.
- Do not invent all-caps nav, CTAs, labels, or eyebrows.
- No tag-left / header-right section heads (`01 · TITLE` left column + title right) unless **Reference components** document that layout. Stack eyebrow **above** heading in one column.

```css
/* enforce unless Design tokens or Reference components name an exception */
nav a,
.btn,
button,
label,
h1,
h2,
h3,
h4,
p {
  text-transform: none;
}
```

Use `--text-transform-default` from **Design tokens** when present.

#### Typography & font-mono

**Default: `font-family` tokens from Design tokens only.** No decorative monospace.

- No `font-mono`, `font-family: monospace`, JetBrains Mono, or IBM Plex Mono on nav, eyebrows, section indices, CTAs, labels, stats, quotes, or body unless **Design tokens** or **Primitive components** document mono on **that element**.
- Monospace only for `<code>`, `<pre>`, inline code, terminal/CLI UI, file paths — when documented in this design language.
- Section numbers use the **same face as section titles** — not mono — unless this design language says otherwise.
- No `--font-mono` in tokens unless Design tokens includes it. Use `font-variant-numeric: tabular-nums` on the **existing** face for stats — not a mono swap.

#### Colours

**Closed palette.** Use **only** colours in **Design tokens** (`:root` `--color-*` and any other colour tokens). **If a colour is not in Design tokens, do not use it.**

- Every `color`, `background`, `background-color`, `border-color`, `fill`, `stroke`, `box-shadow`, and gradient stop → `var(--*)` from Design tokens. **No inline hex, `rgb()`, `hsl()`, `oklch()`, or Tailwind arbitrary colours** outside `:root`.
- No invented hover/focus/active colours — only tokens in Design tokens or per-element values in **Primitive components** / **Reference components**.
- No new `--color-*` at build time. No default greys, lighter borders, or purple/blue accents.

```css
/* BAD — not in Design tokens */
.card {
  border-color: #333;
  background: rgba(255, 255, 255, 0.05);
}

/* GOOD */
.card {
  border-color: var(--color-border);
  background: var(--color-surface);
}
```

#### Layout

No purple/blue/pink gradient heroes; aurora blobs; equal 3-col icon grids; card-in-card; glassmorphism on gradients; fake browser/phone/IDE chrome; `width: 100vw`; identical section padding when this design language varies section by section.

**Exceptions only when documented in this design language:** gradient text (`background-clip: text`), glass frames, footer wordmarks — must appear in **Design tokens** and **Reference components** for that element.

Gradients only with stops from Design tokens.

#### Type, icons & motion

- Fonts from Design tokens only — no Inter/Roboto default when this design language names other faces; roman headings unless this design language uses italic.
- One icon library per page; no emoji feature icons like ✨, 🚀, 🎯, ⚡, 🔥, 💡
- Lottie, Three.js, or similar are allowed when they improve UI/UX — map timing and feel to **Motion system** and tokens, not generic bounce/elastic defaults.
- Motion from this design language only — no bounce/elastic, `transition-all`, universal `hover:scale-105`, scroll fade-up on every section unless documented; `:focus-visible` rings instant when added.

#### Libraries & dependencies

- **Dependencies (from source)** records fonts, scripts, and CDNs the template used — **reference only**, not a closed allowlist.
- Agents may add **any npm package or CDN** when it improves UI/UX (animation, icons, scroll, charts, accessibility, etc.) — map behaviour back to this design language's **Design tokens**, **Motion system**, and anti-slop guardrails.
- Prefer the user's stack when known. Libraries must not override closed palette, typography, casing, or documented motion signatures.

#### Content & media

- No invented stats, testimonials, or placeholder brands ("Acme", "Jane Doe") unless user brief overrides.
- **Extraction vs build:** Primitive and reference HTML snippets in this file use **role-based placeholders** (`Brand name`, `Section heading`, …) — not origin template copy and not fake brand names. When **building** a page, replace placeholders with the user's real brief content.
- Hero video: `autoplay muted loop playsinline`; LCP `fetchpriority="high"`, not `loading="lazy"`.
- Copy polish: curly quotes `"…"`; em-dash `—`; nav/CTAs `white-space: nowrap`; z-index from Design tokens — not `9999`.

Avoid generic filler vibes like:

- unleash
- elevate
- revolutionize
- next-gen
- seamless
- transformative platform

Avoid fake brand slop:

- Acme
- Nexus
- Flowbit
- Quantumly
- NovaCore

Avoid fake complexity slop:

- pseudo-enterprise control labels
- decorative system markers
- filler status microcopy
- fake operator / runtime / orchestration jargon unless truly central to the brand

---

## Design principles

### Style

A near-black developer-tool marketing language built on absolute darkness with charcoal elevated surfaces and a single cool periwinkle accent channel that signals precision without neon spectacle. Inter carries the entire voice — medium-weight display lines at tight negative tracking, regular body at comfortable line-height, and restrained 500-weight UI labels — all in sentence case except one documented uppercase plan label. Pill geometry defines navigation, export tags, CTAs, and segmented toggles; dark buttons use diagonal inset-highlight gradients that read as tactile hardware rather than flat fills. Product proof arrives through framed UI screenshots and looping demo videos embedded flush in card bases, while social proof slides horizontally in free-scroll carousels. Section titles pair a bright lead phrase with a same-line muted continuation at half opacity — editorial rhythm without eyebrow pills. Motion is functional: accordion height transitions, swiper momentum, subtle hover lifts on buttons — never decorative bounce. The mood is confident, technical, and builder-first: a polished tool landing for people who ship interfaces.

### Design system overview

**Visual identity & metaphor:** The canvas is a void stage; the product UI is the protagonist. Glow washes and accent-bordered pricing halos suggest energy contained inside disciplined dark frames — power tools, not lifestyle branding.

**Color philosophy:** Pure black is the default field; cards and panels sit one step up on charcoal surfaces with hairline white-alpha borders. Body text uses high-luminance neutral grays; secondary copy steps down one tier. One chromatic accent family (periwinkle blue) colours primary conversion actions, checkmarks, terminal prompts, and pricing glow — always on dark, never as a full-page gradient wash.

**Typography:** Single sans voice (Inter) for display, body, and UI. Display sizes at 48–56px with `-0.025em` tracking and ~1.1 line-height; body at 16px / 1.625; UI chrome at 14px / 500 weight. Monospace is reserved exclusively for terminal mockup content — not nav, labels, or stats. `text-wrap: balance` on hero subcopy.

**Shape & surface:** 16px card radius; 24px on hero screenshot and pricing frames; full-round (`9999px`) pills for nav links, export tags, CTAs, and toggles. Inset highlight box-shadows (`1px 1px inset` + `-1px -1px inset`) on dark buttons and icon wells create subtle bevel depth. Header uses frosted black blur, not opaque bar.

**Layout & spacing:** 1280px max container with 40px desktop gutters stepping to 24px mobile. Section vertical rhythm at 96px mobile / 128px desktop. Two-column feature grids, three-column proof cards, four-column product links — all collapse to single column on narrow viewports. Centered narrow column (~480px) for pricing focus.

**Motion & interaction:** FAQ accordion expands via max-height + opacity; testimonials use horizontal swiper with freeMode momentum; feature cards rely on autoplay video loops; CTA active state scales to 0.98. Hover states favor background shifts and opacity — not page-wide fade-ups.

**Accent & proof:** Periwinkle accent on conversion CTAs, pricing card glow border, feature checkmarks, and terminal `$` prompt. Testimonial carousel + avatar rows for human proof; looping product videos for capability proof.

**What this system rejects:** Light-mode defaults; warm orange or purple multi-gradient heroes; serif editorial display; decorative monospace on marketing labels; equal icon-row feature grids; glassmorphism on colored gradients; bouncy elastic motion; stock lifestyle photography; playful illustration; uppercase nav and CTA labels.

### Key characteristics

- Single cool periwinkle accent channel — CTAs, checks, glow borders, and terminal prompts share one hue family
- Inter-only typography — display through UI at weight 400–600, no secondary display face
- Near-black canvas with charcoal `--color-surface` cards and hairline white-alpha borders
- Inset highlight shadows on dark interactive surfaces — tactile bevel, not flat Material elevation
- Full-round pill geometry for nav links, export tags, CTAs, and segmented toggles
- Section headings: bright lead + inline muted span at 50% opacity — one line, no separate eyebrow
- Product UI screenshots in bordered frames with 24px radius — proof as hero artifact
- Looping autoplay videos flush to card bottom edge — demo motion inside feature cards
- Horizontal free-scroll carousel for quote cards — grab cursor, auto-width slides
- Sticky frosted header — 64px height, backdrop blur, nav hidden below 900px
- FAQ two-column accordion grid collapsing to single column on mobile
- Pricing card with accent gradient border glow — centered narrow focus layout
- Monospace only inside documented terminal mockup blocks — nowhere else
- Uppercase reserved for plan tier label only (`--text-transform-plan-label`)

---

## Design tokens

```css
:root {
  /* Core palette */
  --color-bg: #000000;                              /* page field */
  --color-surface: rgb(16, 16, 16);                 /* cards, screenshot frame fill */
  --color-surface-elevated: oklch(0.21 0 23.7884); /* testimonial cards, team cards */
  --color-text: oklch(0.9 0 23.7884);               /* primary body on dark */
  --color-text-muted: oklch(0.65 0 23.7884);        /* secondary copy, footer links */
  --color-text-dim: oklab(0.9 0 0 / 0.5);           /* CTA helper note */
  --color-text-bright: rgb(255, 255, 255);            /* display titles, card titles */
  --color-text-heading-soft: oklch(0.85 0 23.7884); /* FAQ question default */

  /* Accent family — single periwinkle channel */
  --color-accent: oklch(0.85 0.18 250.132);         /* primary accent, checks, glow */
  --color-accent-bright: oklch(0.9 0.04 250.132);   /* accent CTA hover text */
  --color-accent-surface: oklch(0.25 0.06 250.132); /* filled accent button bg */
  --color-accent-surface-hover: oklch(0.3 0.08 250.132);
  --color-accent-glow-12: oklch(0.85 0.18 250.132 / 0.12);
  --color-accent-glow-06: oklch(0.85 0.18 250.132 / 0.06);
  --color-accent-glow-55: oklch(0.85 0.18 250.132 / 0.55);
  --color-accent-glow-25: oklch(0.85 0.18 250.132 / 0.25);
  --color-accent-inset: oklab(0.92 -0.0169925 -0.047024 / 0.08);

  /* Surfaces & borders */
  --color-border: oklab(0.999994 0.0000455678 0.0000200868 / 0.1);
  --color-border-strong: oklch(0.3 0 23.7884);
  --color-border-glass: oklab(0.999994 0.0000455678 0.0000200868 / 0.15);
  --color-border-hover: oklab(0.999994 0.0000455678 0.0000200868 / 0.2);
  --color-overlay-header: oklab(0 0 0 / 0.8);
  --color-hover-surface: oklab(0.999994 0.0000455678 0.0000200868 / 0.08);
  --color-glass-fill: oklab(0.999994 0.0000455678 0.0000200868 / 0.05);
  --color-footer-surface: oklab(0.254717 0 0);
  --color-footer-surface-border: oklab(0.342 0 0 / 0.5);
  --color-footer-icon: oklab(0.669811 0 0);
  --color-footer-hover: oklab(0.3 0 0);

  /* CTA & inset depth */
  --color-cta-dark-from: oklab(0.233 0 0);
  --color-cta-dark-to: oklab(0.21 0 0);
  --color-cta-dark-hover-from: oklab(0.26 0 0);
  --color-cta-dark-hover-to: oklab(0.22 0 0);
  --color-cta-accent-from: oklab(0.250097 -0.00940364 -0.026023);
  --color-cta-accent-to: oklab(0.23 -0.00917597 -0.0253929);
  --color-inset-highlight: oklab(1 0 0 / 0.08);
  --color-inset-shadow: oklab(1 0 0 / 0.07);
  --color-inset-highlight-strong: oklab(1 0 0 / 0.2);
  --color-toggle-track: oklab(0.21 0 0);
  --color-toggle-active-text: oklch(0.2 0 23.7884);
  --color-toggle-active-from: oklch(0.95 0 23.7884);
  --color-toggle-active-to: oklab(0.95 0 0 / 0.85);

  /* Hero glow */
  --color-glow-radial-inner: rgba(255, 255, 255, 0.1);
  --color-glow-radial-outer: rgba(0, 0, 0, 0);

  /* Terminal mockup (reference component only) */
  --color-terminal-ok: #6ee7a0;
  --color-terminal-dot-red: #ff5f57;
  --color-terminal-dot-yellow: #febc2e;
  --color-terminal-dot-green: #28c840;
  --color-terminal-overlay-from: oklab(0 0 0 / 0.72);
  --color-terminal-overlay-mid: oklab(0 0 0 / 0.88);
  --color-terminal-overlay-to: oklab(0 0 0 / 0.94);
  --color-terminal-text: oklab(1 0 0 / 0.82);
  --color-terminal-user: oklab(1 0 0 / 0.92);
  --color-terminal-agent: oklab(1 0 0 / 0.65);
  --color-terminal-chrome: oklab(1 0 0 / 0.55);
  --color-terminal-dot-idle: oklab(1 0 0 / 0.15);

  /* Typography */
  --font-sans: Inter, system-ui, -apple-system, sans-serif;
  --font-mono-terminal: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  --text-transform-default: none;
  --text-transform-plan-label: uppercase;

  --font-size-display-hero: 56px;
  --font-size-display-section: 48px;
  --font-size-display-section-sm: 36px;
  --font-size-subtitle-lg: 24px;
  --font-size-subtitle: 18px;
  --font-size-body: 16px;
  --font-size-ui: 14px;
  --font-size-caption: 12px;
  --font-size-terminal: 13px;
  --font-size-price: 48px;

  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;

  --line-height-display: 1.1;
  --line-height-body: 1.625;
  --line-height-body-tight: 1.55;
  --line-height-ui: 1.5;
  --letter-spacing-display: -0.025em;
  --letter-spacing-heading: -0.02em;
  --letter-spacing-plan: 0.04em;

  /* Layout */
  --container-max: 1280px;
  --content-max: 1200px;
  --pricing-max: 480px;
  --header-height: 64px;
  --section-spacing: 96px;
  --section-spacing-lg: 128px;
  --gutter-desktop: 40px;
  --gutter-mobile: 24px;
  --scroll-margin: 100px;

  /* Radii */
  --radius-sm: 9px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 20px;
  --radius-frame: 24px;
  --radius-cta: 32px;
  --radius-pill: 9999px;

  /* Z-index */
  --z-header: 40;
  --z-content: 10;

  /* Motion */
  --transition-fast: 0.2s ease;
  --transition-accordion: 0.3s ease;
  --transition-chevron: 0.25s ease;
  --scale-active: 0.98;
  --blur-header: 40px;
  --blur-pill: 16px;
}
```

---

## Light mode

Dark is the default and the only fully specified palette above. Light mode is an opt-in second token block — `:root[data-theme='light']` in `app/assets/css/main.css` — and follows the **Paper** direction:

- **Mechanism:** toggled from the topbar sun/moon button; the choice is persisted in `localStorage` under `family-tree-theme` (same pattern as the locale) and applied before first paint by an inline head script in `nuxt.config.ts`. Dark mode needs no attribute; light sets `<html data-theme="light">`.
- **Field and surfaces:** gray field (`--color-bg: #e9ebf0`) with lighter panels (`--color-surface: #f4f5f8`) — nodes and cards sit light on the darker canvas; elevated elements (context menus, active tabs, selected nodes, avatars) stay white on top. Separation comes from hairline black-alpha borders (~24%), never shadows; pop shadows (`--shadow-pop`) soften for light.
- **Accent:** the single periwinkle channel darkens one step (`#3f58d6`) for contrast on white; accent-surface becomes a light tint with dark accent text.
- **Re-tuned theme tokens:** person chips (`--color-gender-*`), the living-status symbol (`--color-status-living`), relationship edge colors (`--color-edge-<type>`), the modal backdrop (`--color-modal-backdrop`, a black 40% dim in light vs the frosted white topbar wash), and the blocking scrim (`--color-scrim` / `--color-on-scrim`) exist in both palettes — never hardcode these values in components.
- **First visit auto-detection:** when no saved choice exists, the system `prefers-color-scheme` is detected (before first paint by the inline head script) and remembered as the starting theme. After that the saved choice always wins — the system preference is not followed again until storage is cleared.

---

## Dependencies (from source)

| Asset | URL / path | Role |
| --- | --- | --- |
| Inter (variable) | `https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap` | Sole UI and display face |
| Swiper 11 bundle JS | `https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js` | Testimonials horizontal carousel |
| Swiper 11 bundle CSS | `https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css` | Swiper base styles |
| Favicon SVG | `assets/icons/favicon-1e70.svg` | Tab icon |
| Logo SVG | `assets/images/logo-d38e.svg` | Header and footer brand mark |
| Editor screenshot PNG | `assets/images/home-editor-cdde.png` | Hero and team section UI proof |
| Feature demo videos (×6) | `assets/videos/*.mp4` | Autoplay loops in feature cards |
| Testimonial avatars (×6) | `assets/images/*.{jpg,png}` | Circular portrait proof |
| Blog cover images (×3) | `assets/images/cover-*.jpg` | Article thumbnails |
| Product icons (×4) | `assets/images/*.svg` | Team projects grid |
| `index.css` | local | All component styles |
| `index.js` | local module | FAQ accordion + Swiper init |

---

## Suggestions

**Suggestion:** Add `:focus-visible` rings on nav links, CTAs, FAQ triggers, and pricing toggle using `--color-accent` at 2px offset — source omits explicit focus styles.

**Suggestion:** Wire pricing Solo/Team toggle to swap plan content — buttons exist but no JS handler in source.

**Suggestion:** Respect `prefers-reduced-motion` by disabling Swiper freeMode momentum and FAQ max-height animation.

**Suggestion:** Add mobile nav drawer when primary links hide below 900px — currently nav disappears without replacement.

---

## Motion system

| Technique | Timing / trigger | Used in source |
| --- | --- | --- |
| CTA active press | `transform: scale(0.98)` on `:active`, 0.2s | Hero CTAs |
| Accordion expand | max-height + opacity, 0.25–0.3s ease | FAQ |
| Chevron rotate | 180° when `.is-open`, 0.25s ease | FAQ |
| Horizontal free-scroll | Swiper freeMode + momentum | Testimonials |
| Video loop demo | HTML `autoplay loop muted playsinline` | Feature cards |
| Hover surface shift | background/color 0.2s ease | Nav, cards, footer links |
| Card opacity hover | 0.2s ease | Blog cards |

### CTA active press

**Learn:** Use a subtle scale-down on primary buttons instead of bounce — communicates tactile click on dark inset surfaces without elastic overshoot.
**Implementation notes:** `transition: transform 0.2s ease`; `:active { transform: scale(var(--scale-active)); font-variant-numeric: tabular-nums; }`.

### Accordion expand/collapse

**Learn:** Pair max-height transition with opacity for FAQ and settings panels on dark UI — avoids jarring instant show/hide.
**Implementation notes:** Toggle `.is-open` on item; set `aria-expanded` and `hidden` on answer panel; chevron rotates via sibling selector.

### Horizontal free-scroll carousel

**Learn:** For testimonial or logo strips on dark SaaS pages, auto-width slides with grab cursor feel more editorial than dot-pagination carousels.
**Implementation notes:** Swiper with `slidesPerView: "auto"`, `freeMode: { enabled: true, momentum: true }`, `spaceBetween: 24`.

### Autoplay product video loops

**Learn:** Embed silent looping demos flush to card bottom — motion proves capability without a separate lightbox or modal.
**Implementation notes:** `<video autoplay loop muted playsinline>`; negative margin pulls media to card edge; bottom radii on video only.

---

## Imagery direction

### Medium

| ID | Role in this language | Treatment |
| --- | --- | --- |
| ui-screenshot | Primary proof — editor, panels, workflows | Full-width in bordered dark frame; 24px radius; no fake browser chrome except documented terminal mockup |
| photography | Testimonial avatars, blog covers | Small circular crops for people; 2:1 covers for articles; desaturated-friendly on dark |
| vector | Logos, product icons, inline UI icons | Flat SVG on dark; 96px product icons in cards; 32px header logo with small radius |
| iconography | Feature card icons, footer social | 1.5px stroke SVGs; accent fill on checks |

### Style

| ID | Why it fits |
| --- | --- |
| technical | Product UI captures and terminal mockups match dev-tool positioning |
| minimal | Dark frames, no decorative borders — imagery carries content |
| realistic | Photo avatars and UI screenshots feel credible, not illustrated |
| corporate | Restrained palette and professional headshots suit B2B dev products |

### Avoid

| ID | Why it clashes |
| --- | --- |
| anime | Fights serious dev-tool dark aesthetic |
| watercolor | Too soft for near-black technical canvas |
| whimsical-illustration | Undermines product-screenshot proof strategy |
| cartoon | Same — breaks builder credibility |
| cinematic | Full-bleed lifestyle drama conflicts with UI-as-hero framing |

**Learn:** Default to UI screenshots and short looping demos for capability proof; use small desaturated portraits only for human testimonials. Keep images inside dark bordered frames — never float uncropped lifestyle photography on the black canvas. When generating assets, match the cool neutral palette and high contrast; accent colour belongs in UI chrome, not in photo grading.

---

## Primitive components

### Typography — display hero

**Purpose:** Largest marketing headline on immersive entry.
**When to use:** One primary H1 per page or modal hero.
**Avoid:** Stacking multiple display-hero lines without spacing tier.

**Learn:** 56px / 500 weight / `-0.025em` tracking on black — confident but not ultra-bold.

**HTML anatomy:**
```html
<h1 class="display-hero">Display title</h1>
```

**CSS:**
```css
.display-hero {
  margin: 24px 0 0;
  max-width: 896px;
  color: var(--color-text-bright);
  font-family: var(--font-sans);
  font-size: var(--font-size-display-hero);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-display);
  letter-spacing: var(--letter-spacing-display);
}
```

**Tokens:** `--color-text-bright`, `--font-size-display-hero`
**Interaction:** None

---

### Typography — section heading with muted span

**Purpose:** Section titles with inline secondary clause.
**When to use:** Major content bands; one H2 per section.
**Avoid:** Splitting lead and muted parts across columns.

**Learn:** Muted span at 50% opacity on the same line — editorial continuation, not a separate eyebrow.

**HTML anatomy:**
```html
<h2 class="section-heading">
  Section heading
  <span class="section-heading__muted">— supporting clause</span>
</h2>
```

**CSS:**
```css
.section-heading {
  max-width: 896px;
  margin: 0 0 48px;
  font-family: var(--font-sans);
  font-size: var(--font-size-display-section);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-display);
  letter-spacing: var(--letter-spacing-display);
  color: var(--color-text-bright);
}
.section-heading__muted {
  opacity: 0.5;
}
```

**Tokens:** `--font-size-display-section`, `--color-text-bright`
**Interaction:** None

---

### Typography — body

**Purpose:** Paragraph and card description text.
**When to use:** Any multi-line explanatory copy on dark surfaces.
**Avoid:** Body size on display headings.

**Learn:** 16px at 1.625 line-height keeps long feature copy readable on charcoal cards.

**HTML anatomy:**
```html
<p class="body-text">Body text</p>
```

**CSS:**
```css
.body-text {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--font-size-body);
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-body);
  color: var(--color-text-muted);
}
```

**Tokens:** `--font-size-body`, `--color-text-muted`

---

### Typography — UI label

**Purpose:** Nav links, helper notes, meta lines.
**When to use:** 14px labels, CTA notes, footer text.
**Avoid:** UI label size for section titles.

**Learn:** 14px / 500 weight / 20px line-height — compact UI rhythm matching pill nav.

**HTML anatomy:**
```html
<span class="ui-label">Role label</span>
```

**CSS:**
```css
.ui-label {
  font-family: var(--font-sans);
  font-size: var(--font-size-ui);
  font-weight: var(--font-weight-medium);
  line-height: 20px;
  color: var(--color-text);
}
```

**Tokens:** `--font-size-ui`, `--color-text`

---

### Badge — glass export pill

**Purpose:** Non-interactive format or category tags.
**When to use:** Export lists, tech stack chips, read-only labels.
**Avoid:** Using as primary CTA — use Button primitives instead.

**Learn:** Hairline border + 5% white fill + backdrop blur — tag as glass on void background.

**HTML anatomy:**
```html
<span class="badge-pill">Tag label</span>
```

**CSS:**
```css
.badge-pill {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--color-border-glass);
  border-radius: var(--radius-pill);
  background: var(--color-glass-fill);
  backdrop-filter: blur(var(--blur-pill));
  font-size: var(--font-size-ui);
  font-weight: var(--font-weight-regular);
  color: var(--color-text);
}
```

**Tokens:** `--color-border-glass`, `--color-glass-fill`, `--radius-pill`

---

### Button — dark inset pill

**Purpose:** Secondary conversion action on dark canvas.
**When to use:** Demo, learn-more, non-accent primary in a pair.
**Avoid:** More than two pill CTAs side by side without hierarchy.

**Learn:** Diagonal gray gradient + inset highlights — reads as physical dark glass button.

**HTML anatomy:**
```html
<a href="#" class="btn btn--dark">Primary action</a>
```

**CSS:**
```css
.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 160px;
  height: 56px;
  padding: 0 24px;
  border-radius: var(--radius-cta);
  font-size: var(--font-size-body);
  font-weight: var(--font-weight-medium);
  text-decoration: none;
  transition: transform var(--transition-fast), background var(--transition-fast);
}
.btn:active { transform: scale(var(--scale-active)); }
.btn--dark {
  background: linear-gradient(to right bottom, var(--color-cta-dark-from), var(--color-cta-dark-to));
  box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset, var(--color-inset-shadow) -1px -1px 0 0 inset;
  color: var(--color-text);
}
.btn--dark:hover {
  background: linear-gradient(to right bottom, var(--color-cta-dark-hover-from), var(--color-cta-dark-hover-to));
}
```

**Tokens:** `--color-cta-dark-from`, `--radius-cta`, `--scale-active`

---

### Button — accent inset pill

**Purpose:** Primary accent conversion action.
**When to use:** Main purchase or signup CTA paired with dark secondary.
**Avoid:** Multiple accent pills competing in one row.

**Learn:** Accent tint on dark gradient fill with accent-color-matched shadow — text in `--color-accent`, brightens on hover.

**HTML anatomy:**
```html
<a href="#" class="btn btn--accent">Primary action</a>
```

**CSS:**
```css
.btn--accent {
  background: linear-gradient(to right bottom, var(--color-cta-accent-from), var(--color-cta-accent-to));
  box-shadow: var(--color-accent-inset) 1px 1px 0 0 inset, oklab(0.92 -0.0169925 -0.047024 / 0.07) -1px -1px 0 0 inset;
  color: var(--color-accent);
}
.btn--accent:hover { color: var(--color-accent-bright); }
```

**Tokens:** `--color-accent`, `--color-accent-bright`

---

### Button — accent filled (pricing)

**Purpose:** Full-width conversion inside pricing card.
**When to use:** Single CTA at card bottom.
**Avoid:** Pairing with dark inset pill in same card.

**Learn:** Solid accent-tinted fill at pill radius — simpler than hero inset pair, still on-brand.

**HTML anatomy:**
```html
<a href="#" class="btn btn--pricing">Primary action</a>
```

**CSS:**
```css
.btn--pricing {
  display: flex;
  width: 100%;
  padding: 12px 24px;
  border-radius: var(--radius-pill);
  background: var(--color-accent-surface);
  color: var(--color-accent-bright);
  font-weight: var(--font-weight-medium);
  text-decoration: none;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.btn--pricing:hover {
  background: var(--color-accent-surface-hover);
  color: var(--color-accent);
}
```

**Tokens:** `--color-accent-surface`, `--radius-pill`

---

### Nav — link pill

**Purpose:** Single primary navigation item.
**When to use:** Horizontal nav in header; footer uses Link — muted instead.
**Avoid:** Underlined text nav — use pill hover fill.

**Learn:** 4px × 16px padding at full radius; hover adds 8% white wash — quiet on black.

**HTML anatomy:**
```html
<a href="#" class="nav-link">Nav item</a>
```

**CSS:**
```css
.nav-link {
  display: inline-flex;
  padding: 4px 16px;
  border-radius: var(--radius-pill);
  font-size: var(--font-size-ui);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
  text-decoration: none;
  transition: background var(--transition-fast);
}
.nav-link:hover { background: var(--color-hover-surface); }
```

**Tokens:** `--color-hover-surface`, `--radius-pill`

---

### Card — dark surface

**Purpose:** Base elevated panel for features, blog, products.
**When to use:** Any bordered content block on black canvas.
**Avoid:** Nesting another full card inside without spacing tier.

**Learn:** 16px radius + 10% white border + `--color-surface` fill — minimal dark card without heavy shadow.

**HTML anatomy:**
```html
<article class="card-surface">
  <h3 class="card-surface__title">Card title</h3>
  <p class="body-text">Body text</p>
</article>
```

**CSS:**
```css
.card-surface {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 32px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}
.card-surface__title {
  margin: 0;
  font-size: var(--font-size-subtitle);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-bright);
}
```

**Tokens:** `--color-surface`, `--color-border`, `--radius-lg`

---

### Card — media frame

**Purpose:** Bordered container for UI screenshots.
**When to use:** Hero product proof, editor captures.
**Avoid:** Fake browser chrome unless reference terminal mockup.

**Learn:** 24px outer radius + strong border tier — screenshot as framed artifact on void.

**HTML anatomy:**
```html
<div class="media-frame">
  <img src="[asset]" alt="Product screenshot" class="media-frame__img" />
</div>
```

**CSS:**
```css
.media-frame {
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-frame);
  background: var(--color-surface);
  overflow: hidden;
}
.media-frame__img {
  display: block;
  width: 100%;
  height: auto;
}
```

**Tokens:** `--radius-frame`, `--color-border-strong`

---

### Icon container — inset square

**Purpose:** 48px well for feature or proof icons.
**When to use:** Three-up proof cards with leading icon.
**Avoid:** Gradient fills — use inset shadow on same surface color.

**Learn:** 12px radius + dual inset highlight — icon floats in recessed square.

**HTML anatomy:**
```html
<div class="icon-well" aria-hidden="true">
  <!-- inline SVG or img -->
</div>
```

**CSS:**
```css
.icon-well {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  background: var(--color-surface-elevated);
  box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset, var(--color-inset-shadow) -1px -1px 0 0 inset;
  color: var(--color-text-bright);
}
```

**Tokens:** `--radius-md`, `--color-surface-elevated`

---

### Toggle — segmented pill

**Purpose:** Two-option switch (plan type, billing period).
**When to use:** Single mutually exclusive pair centered above a card.
**Avoid:** More than 2–3 segments without redesign.

**Learn:** Dark inset track; active segment gets light gradient pill sliding via `::before` — iOS-adjacent but on charcoal.

**HTML anatomy:**
```html
<div class="toggle" role="tablist">
  <button type="button" class="toggle__btn toggle__btn--active" role="tab" aria-selected="true">Option A</button>
  <button type="button" class="toggle__btn" role="tab" aria-selected="false">Option B</button>
</div>
```

**CSS:**
```css
.toggle {
  display: inline-flex;
  padding: 4px;
  border-radius: var(--radius-pill);
  background: var(--color-toggle-track);
  box-shadow: var(--color-inset-highlight) 1px 1px 0 0 inset, var(--color-inset-shadow) -1px -1px 0 0 inset;
}
.toggle__btn {
  position: relative;
  min-width: 120px;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  font-size: var(--font-size-ui);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text);
  cursor: pointer;
}
.toggle__btn--active { color: var(--color-toggle-active-text); }
.toggle__btn--active::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(to right bottom, var(--color-toggle-active-from), var(--color-toggle-active-to));
  box-shadow: var(--color-inset-highlight-strong) 1px 1px 0 0 inset;
  z-index: 0;
}
```

**Tokens:** `--color-toggle-track`, `--radius-pill`

---

### Accordion item

**Purpose:** Expandable FAQ or settings row.
**When to use:** Dense Q&A on dark pages.
**Avoid:** Accordion for primary navigation.

**Learn:** Top border only per item; chevron rotates 180°; answer fades in — clean dark FAQ without card boxes.

**HTML anatomy:**
```html
<div class="accordion-item">
  <button type="button" class="accordion-item__trigger" aria-expanded="false">
    <span class="accordion-item__question">Question text</span>
    <!-- chevron SVG -->
  </button>
  <div class="accordion-item__answer" hidden>
    <p class="body-text">Answer text</p>
  </div>
</div>
```

**CSS:**
```css
.accordion-item { border-top: 1px solid var(--color-border); }
.accordion-item__trigger {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 20px 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.accordion-item__question {
  font-weight: var(--font-weight-medium);
  color: var(--color-text-heading-soft);
  transition: color var(--transition-fast);
}
.accordion-item__trigger:hover .accordion-item__question { color: var(--color-text-bright); }
.accordion-item.is-open .accordion-item__answer {
  max-height: 20rem;
  opacity: 1;
  padding-bottom: 20px;
}
```

**Tokens:** `--color-border`, `--transition-accordion`

---

### Avatar

**Purpose:** Circular portrait in testimonial or comment row.
**When to use:** 40px author rows.
**Avoid:** Large hero portraits — use media frame instead.

**Learn:** 40px circle, object-fit cover — small human anchor at card footer.

**HTML anatomy:**
```html
<img class="avatar" src="[asset]" alt="Portrait" width="40" height="40" />
```

**CSS:**
```css
.avatar {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-pill);
  object-fit: cover;
}
```

**Tokens:** `--radius-pill`

---

### Link — footer muted

**Purpose:** Secondary navigation in dense link columns.
**When to use:** Footer, meta lists.
**Avoid:** Pill hover — use underline on hover instead.

**Learn:** Muted default → white + underline on hover — footer = right for 6+ link columns.

**HTML anatomy:**
```html
<a href="#" class="link-muted">Link label</a>
```

**CSS:**
```css
.link-muted {
  color: var(--color-text-muted);
  text-decoration: none;
  transition: color var(--transition-fast);
}
.link-muted:hover {
  color: var(--color-text-bright);
  text-decoration: underline;
}
```

**Tokens:** `--color-text-muted`, `--color-text-bright`

---

### Social icon button

**Purpose:** Compact external link with icon.
**When to use:** Footer brand row.
**Avoid:** Large hero social rows.

**Learn:** 32px square, 9px radius, inset surface border — matches footer logo tile scale.

**HTML anatomy:**
```html
<a href="#" class="social-btn" aria-label="Social network">
  <!-- SVG icon -->
</a>
```

**CSS:**
```css
.social-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--color-footer-surface-border);
  border-radius: var(--radius-sm);
  background: var(--color-footer-surface);
  color: var(--color-footer-icon);
  transition: background var(--transition-fast), color var(--transition-fast);
}
.social-btn:hover {
  color: var(--color-text-bright);
  background: var(--color-footer-hover);
}
```

**Tokens:** `--color-footer-surface`, `--radius-sm`

---

### Feature checkmark

**Purpose:** Accent stroke icon in pricing or list rows.
**When to use:** Benefit lists beside muted text.
**Avoid:** Emoji or filled circle checks.

**Learn:** 16px SVG stroke in `--color-accent` — single accent channel reinforces inclusion.

**HTML anatomy:**
```html
<svg class="check-icon" width="16" height="16" aria-hidden="true">…</svg>
```

**CSS:**
```css
.check-icon {
  flex-shrink: 0;
  color: var(--color-accent);
}
```

**Tokens:** `--color-accent`

---

## Reference components

### Header (`data-section="header"`)

**Reference only** — source sticky navigation shell; adapt or omit for other briefs.

**Role in source:** Persistent 64px bar with logo, primary links, and sign-in action over frosted black backdrop.
**Primitives used:** Nav — link pill, Typography — UI label, Logo image
**Learn:** Hide inline nav on narrow viewports but keep sign-in — prioritize conversion over full menu on mobile.

**HTML snippet:**
```html
<header class="header" data-section="header">
  <div class="header__backdrop" aria-hidden="true"></div>
  <div class="header__inner">
    <div class="header__left">
      <a href="#" class="header__logo">
        <img src="[asset]" alt="" class="header__logo-icon" width="32" height="32" />
        <span class="header__logo-text">Brand name</span>
      </a>
      <nav class="header__nav" aria-label="Primary">
        <a href="#" class="header__nav-link">Nav item</a>
        <!-- more nav links -->
      </nav>
    </div>
    <a href="#" class="header__sign-in">Sign in</a>
  </div>
</header>
```

**CSS snippet:**
```css
.header {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  height: var(--header-height);
}
.header__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-overlay-header);
  backdrop-filter: blur(var(--blur-header));
}
.header__inner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: min(100%, var(--container-max));
  height: var(--header-height);
  margin-inline: auto;
  padding-inline: var(--gutter-desktop);
}
@media (max-width: 900px) { .header__nav { display: none; } }
```

**If adapting:** Swap link list for dashboard tabs; keep frosted sticky bar and pill hover links; add drawer trigger for mobile.

---

### Hero (`data-section="hero"`)

**Reference only** — source immersive entry with product screenshot; adapt or omit for other briefs.

**Role in source:** Display title, export pill row, dual CTAs with helper note, full-width editor screenshot in media frame.
**Primitives used:** Typography — display hero, Typography — body, Badge — glass export pill, Button — dark inset pill, Button — accent inset pill, Card — media frame
**Learn:** Pair secondary + accent CTAs at fixed 240px width; float export pills between subcopy and actions — capability tags before commitment.

**HTML snippet:**
```html
<section class="hero" data-section="hero">
  <div class="hero__glow" aria-hidden="true"></div>
  <div class="hero__inner">
    <div class="hero__content">
      <h1 class="hero__title">Display title</h1>
      <p class="hero__sub">Body text</p>
      <div class="hero__exports">
        <span class="hero__exports-label">Export to</span>
        <ul class="hero__pills">
          <li class="hero__pill">Tag label</li>
        </ul>
      </div>
      <div class="hero__ctas">
        <div class="hero__cta-group">
          <a href="#" class="hero__cta hero__cta--dark">Primary action</a>
          <span class="hero__cta-note">Helper note</span>
        </div>
        <a href="#" class="hero__cta hero__cta--accent">Primary action</a>
      </div>
    </div>
    <div class="hero__screenshot">
      <img src="[asset]" alt="Product screenshot" class="hero__screenshot-img" />
    </div>
  </div>
</section>
```

**CSS snippet:**
```css
.hero__glow::before {
  background: radial-gradient(closest-side, var(--color-glow-radial-inner), var(--color-glow-radial-outer));
}
.hero__screenshot {
  margin-top: 56px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-frame);
  background: var(--color-surface);
  overflow: hidden;
}
```

**If adapting:** Replace export pills with integration logos; keep glow + screenshot frame for any dev-tool hero; stack CTAs full-width on mobile.

---

### Features (`#features`)

**Reference only** — source two-column feature grid with video demos; adapt or omit for other briefs.

**Role in source:** Six capability cards in 2×3 grid; each card has title, description, and autoplay video flush to bottom.
**Primitives used:** Typography — section heading with muted span, Card — dark surface, Typography — body
**Learn:** Pull video to card edge with negative margin — demo bleeds to border; title above, motion proof below.

**HTML snippet:**
```html
<section id="features" class="features">
  <div class="features__inner">
    <h2 class="features__heading">
      Section heading
      <span class="features__heading-muted">— supporting clause</span>
    </h2>
    <div class="features__grid">
      <article class="features__card">
        <h3 class="features__card-title">Card title</h3>
        <p class="features__card-desc">Body text</p>
        <div class="features__card-media">
          <video autoplay loop muted playsinline src="[asset]"></video>
        </div>
      </article>
    </div>
  </div>
</section>
```

**CSS snippet:**
```css
.features__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 32px;
}
.features__card-media {
  margin: auto -32px -32px;
}
.features__card-media video {
  width: 100%;
  border-radius: 0 0 12px 12px;
}
```

**If adapting:** Swap videos for static UI captures in a dashboard brief; preserve 2-col grid and card padding tier.

---

### Team proof (`data-section="swiper-team"`)

**Reference only** — source credibility band with icon cards and dual screen panels; adapt or omit for other briefs.

**Role in source:** Three proof cards, then 2-col screen row — editor screenshot + terminal mockup overlay.
**Primitives used:** Typography — section heading with muted span, Card — dark surface, Icon container — inset square, Card — media frame
**Learn:** Terminal mockup is the one place monospace and traffic-light dots are allowed — pairs product UI with CLI/agent story.

**HTML snippet:**
```html
<section class="swiper-team" data-section="swiper-team">
  <div class="swiper-team__inner">
    <h2 class="swiper-team__heading">
      Section heading
      <span class="swiper-team__heading-muted">— supporting clause</span>
    </h2>
    <div class="swiper-team__cards"><!-- 3× card-surface + icon-well --></div>
    <div class="swiper-team__screens">
      <div class="swiper-team__screen swiper-team__screen--editor">
        <img src="[asset]" alt="Product screenshot" />
      </div>
      <div class="swiper-team__screen swiper-team__screen--terminal">
        <div class="swiper-team__terminal-overlay">
          <div class="swiper-team__terminal-chrome">
            <span class="swiper-team__terminal-dot"></span>
            <span class="swiper-team__terminal-title">Terminal title</span>
          </div>
          <pre class="swiper-team__terminal-text"><code>Terminal output</code></pre>
        </div>
      </div>
    </div>
  </div>
</section>
```

**CSS snippet:**
```css
.swiper-team__terminal-text {
  font-family: var(--font-mono-terminal);
  font-size: var(--font-size-terminal);
}
.swiper-team__terminal-prompt { color: var(--color-accent); }
.swiper-team__terminal-ok { color: var(--color-terminal-ok); }
```

**JS snippet:** None — static terminal content.

**If adapting:** Replace terminal transcript with API log or build output; keep dual-panel grid and inset icon cards.

---

### Testimonials (`#testimonials`)

**Reference only** — source horizontal quote carousel; adapt or omit for other briefs.

**Role in source:** Section heading + Swiper freeMode carousel of fixed-width quote cards with avatar footer.
**Primitives used:** Typography — section heading with muted span, Card — dark surface (elevated variant), Avatar, Typography — body, Typography — UI label
**Learn:** ~400px card width + horizontal drag — social proof as browsable strip, not static grid.

**HTML snippet:**
```html
<section id="testimonials" class="testimonials">
  <div class="testimonials__inner">
    <h2 class="testimonials__heading">
      Section heading
      <span class="testimonials__heading-muted">supporting clause</span>
    </h2>
    <div class="swiper testimonials-swiper">
      <div class="swiper-wrapper">
        <article class="swiper-slide testimonials__card">
          <blockquote class="testimonials__quote"><p>Quote text</p></blockquote>
          <footer class="testimonials__author">
            <img class="testimonials__avatar" src="[asset]" alt="Portrait" />
            <div>
              <cite class="testimonials__name">Author name</cite>
              <span class="testimonials__role">Role label</span>
            </div>
          </footer>
        </article>
      </div>
    </div>
  </div>
</section>
```

**JS snippet:**
```javascript
new Swiper(".testimonials-swiper", {
  slidesPerView: "auto",
  spaceBetween: 24,
  grabCursor: true,
  freeMode: { enabled: true, momentum: true },
});
```

**If adapting:** Use for logo strip or case-study cards; preserve auto-width slides and stretch-aligned wrapper.

---

### Pricing (`#pricing`)

**Reference only** — source centered plan card with glow border; adapt or omit for other briefs.

**Role in source:** Heading, subcopy, Solo/Team toggle, single annual plan card with accent glow wrapper.
**Primitives used:** Typography — section heading with muted span, Toggle — segmented pill, Button — accent filled, Feature checkmark, Typography — UI label (uppercase plan label)
**Learn:** 1px gradient glow wrapper around card — accent energy without full background gradient; narrow 480px column centers focus.

**HTML snippet:**
```html
<section id="pricing" class="pricing">
  <div class="pricing__container">
    <h2 class="pricing__heading">
      Section heading
      <span class="pricing__heading-muted">supporting clause</span>
    </h2>
    <p class="pricing__sub">Body text</p>
    <div class="pricing__toggle" role="tablist">
      <button type="button" class="pricing__toggle-btn pricing__toggle-btn--active">Option A</button>
      <button type="button" class="pricing__toggle-btn">Option B</button>
    </div>
    <div class="pricing__card-glow">
      <div class="pricing__card">
        <p class="pricing__plan-label">Plan label</p>
        <div class="pricing__price-row">
          <span class="pricing__price">Price</span>
          <span class="pricing__price-period">/period</span>
        </div>
        <ul class="pricing__features"><!-- check + feature rows --></ul>
        <a href="#" class="pricing__cta">Primary action</a>
      </div>
    </div>
  </div>
</section>
```

**CSS snippet:**
```css
.pricing__plan-label {
  text-transform: var(--text-transform-plan-label);
  letter-spacing: var(--letter-spacing-plan);
}
.pricing__card-glow {
  padding: 1px;
  border-radius: var(--radius-frame);
  background: linear-gradient(135deg, var(--color-accent-glow-55), oklab(1 0 0 / 0.12), var(--color-accent-glow-25));
  box-shadow: 0 0 48px var(--color-accent-glow-12);
}
```

**If adapting:** Multi-tier pricing can repeat card-glow pattern; keep toggle above cards; document uppercase only on plan label.

---

### FAQ (`#faq`)

**Reference only** — source two-column accordion; adapt or omit for other briefs.

**Role in source:** Twelve questions in balanced 2-col grid; border-top rows with chevron expand.
**Primitives used:** Typography — section heading with muted span, Accordion item
**Learn:** Split FAQ across columns for scanability on desktop — single column on mobile with continuous border rhythm.

**HTML snippet:**
```html
<section id="faq" class="faq">
  <div class="faq__inner">
    <h2 class="faq__heading">
      Section heading<span class="faq__heading-muted"> supporting clause</span>
    </h2>
    <div class="faq__grid">
      <div class="faq__column"><!-- accordion items --></div>
      <div class="faq__column"><!-- accordion items --></div>
    </div>
  </div>
</section>
```

**JS snippet:**
```javascript
document.querySelectorAll(".faq__item").forEach((item) => {
  item.querySelector(".faq__trigger").addEventListener("click", () => {
    const isOpen = item.classList.toggle("is-open");
    trigger.setAttribute("aria-expanded", String(isOpen));
    answer.hidden = !isOpen;
  });
});
```

**If adapting:** Settings pages can reuse 2-col accordion; reduce to 1-col for mobile app help screens.

---

### Blog (`#blog`)

**Reference only** — source three-up article grid; adapt or omit for other briefs.

**Role in source:** Heading + linked cards with 2:1 cover image and title below.
**Primitives used:** Typography — section heading with muted span, Card — dark surface (cover variant)
**Learn:** Image in bordered 16px frame; title below with hover brighten — no excerpt, no date meta — minimal index.

**HTML snippet:**
```html
<section id="blog" class="blog">
  <div class="blog__inner">
    <h2 class="blog__heading">
      Section heading
      <span class="blog__heading-muted">supporting clause</span>
    </h2>
    <div class="blog__grid">
      <a href="#" class="blog__card">
        <div class="blog__cover"><img src="[asset]" alt="" /></div>
        <p class="blog__title">Article title</p>
      </a>
    </div>
  </div>
</section>
```

**CSS snippet:**
```css
.blog__cover {
  aspect-ratio: 368 / 184;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.blog__card:hover .blog__title { color: var(--color-text-bright); }
```

**If adapting:** Changelog or docs index can reuse cover + title pattern; adjust grid to 2 or 1 col on tablet/mobile.

---

### Team projects (`#team-projects`)

**Reference only** — source four-up related product cards; adapt or omit for other briefs.

**Role in source:** Large 96px product icons, title, description in equal-height linked cards.
**Primitives used:** Typography — section heading with muted span, Card — dark surface
**Learn:** Icon at 96px (64px mobile) anchors card; min-height ~324px keeps grid even — ecosystem cross-sell band.

**HTML snippet:**
```html
<section id="team-projects" class="team-projects">
  <div class="team-projects__inner">
    <h2 class="team-projects__heading">
      Section heading
      <span class="team-projects__heading-muted">— supporting clause</span>
    </h2>
    <div class="team-projects__grid">
      <a href="#" class="team-projects__card">
        <img class="team-projects__icon" src="[asset]" alt="" width="96" height="96" />
        <h3 class="team-projects__title">Product name</h3>
        <p class="team-projects__desc">Body text</p>
      </a>
    </div>
  </div>
</section>
```

**CSS snippet:**
```css
.team-projects__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 32px;
}
.team-projects__card:hover {
  background: var(--color-surface-elevated);
  border-color: var(--color-border-hover);
}
```

**If adapting:** Use for integrations or plugin marketplace; scale grid 4 → 2 → 1.

---

### Footer (`footer`)

**Reference only** — source multi-column site footer; adapt or omit for other briefs.

**Role in source:** Logo + social, five link columns, disclaimer and copyright.
**Primitives used:** Social icon button, Link — footer muted, Typography — UI label
**Learn:** Brand row spans full width on tablet; 2-col link grid on mobile — density without accordion.

**HTML snippet:**
```html
<footer class="footer">
  <div class="footer__inner">
    <div class="footer__grid">
      <div class="footer__brand">
        <a href="#" class="footer__logo-link"><img src="[asset]" alt="Logo" class="footer__logo" /></a>
        <div class="footer__social"><!-- social-btn links --></div>
      </div>
      <div class="footer__col">
        <h3 class="footer__col-title">Column title</h3>
        <ul class="footer__links"><li><a href="#">Link label</a></li></ul>
      </div>
    </div>
    <div class="footer__bottom">
      <p class="footer__disclaimer">Disclaimer text</p>
      <p class="footer__copyright">Copyright notice</p>
    </div>
  </div>
</footer>
```

**CSS snippet:**
```css
.footer {
  border-top: 1px solid var(--color-border-strong);
  background: var(--color-bg);
  padding-block: 32px;
}
.footer__grid {
  display: grid;
  grid-template-columns: auto repeat(5, minmax(0, max-content));
  gap: 64px;
}
```

**If adapting:** Reduce columns for SaaS app footers; keep top border + muted link hover pattern.

---

## Composition guide

### Applying the design language to any brief

When the deliverable is not a dev-tool landing page — e.g. analytics dashboard, settings panel, onboarding — carry forward:

1. **Palette:** Black canvas, charcoal surfaces, periwinkle accent for primary actions only.
2. **Type:** Inter at documented scale tiers; section titles use bright + muted inline pattern.
3. **Shape:** Pill buttons and 16px cards; inset shadows on dark interactive elements.
4. **Proof:** UI screenshots in media frames; short loops for feature demos; small avatars for people.

Invent new layouts from **Primitive components**. A dashboard might use Card — dark surface for widgets, Button — accent filled for save, Toggle — segmented pill for view modes — without any reference carousel or pricing glow. Port tokens to Tailwind/CSS variables in the user's stack.

### Source page rhythm

Reference order only: sticky header → hero with screenshot → feature grid → team proof + terminal → testimonial carousel → pricing → FAQ → blog → related products → footer.

### Combining primitives

- Stack **section heading with muted span** once per band; 48px bottom margin to content.
- Pair **Button — dark inset** + **Button — accent inset** for dual CTAs; accent goes right or second in LTR.
- **Badge — glass export pill** rows sit between subcopy and CTAs — informational, not clickable.
- **Card — dark surface** + flush video/image: always pull media with negative bottom margin.
- FAQ **Accordion item** borders connect vertically — no gap between items in a column.

### Animation stacking

- One horizontal swiper OR accordion grid per view — not both animating competing gestures in the same viewport zone.
- Video loops run continuously — mute FAQ expand when reduced-motion prefers static screenshots.
- CTA press scale applies only on click — not on hover.
- Header blur is static — no scroll-triggered hide/reveal in source.

### New work checklist

- [ ] All colours from **Design tokens** — no stray hex in components
- [ ] Inter only except terminal monospace blocks
- [ ] Sentence case except documented plan label uppercase
- [ ] One accent channel — no second hue for "variety"
- [ ] Responsive: grids collapse 4→2→1, nav hides with mobile alternative planned
- [ ] Product proof uses ui-screenshot or video — not stock lifestyle photos
- [ ] At most one swiper/carousel signature per page section group

---

## Appendix: global scripts

| Behavior | Scope | Implementation |
| --- | --- | --- |
| FAQ accordion | `#faq` | Toggle `.is-open`, `aria-expanded`, `hidden` on answer — see `initFaqAccordion()` |
| Testimonials swiper | `.testimonials-swiper` | Swiper 11 auto-width freeMode — see `initTestimonialsSwiper()` |
| Feature videos | `.features__card-media video` | HTML attributes only — no JS |
| Smooth scroll | `html` | CSS `scroll-behavior: smooth` |
| Pricing toggle | `.pricing__toggle` | Visual only in source — no JS handler |

**Swiper dependency:** Loaded from jsDelivr CDN; initializes only when global `Swiper` exists and element is present.

**Reduced-motion recommendation:** Disable Swiper momentum and FAQ height animation when `prefers-reduced-motion: reduce` — not in source; see Suggestions.

Read the design spec and follow instructions.
