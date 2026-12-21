# Design Document: House-Hack Financial Analyzer Widget
**Version:** 2.0 — Calculator tab within the property analysis HTML output
**Role:** This document is `references/design.md` inside the property-analyst skill. It defines the visual and functional spec for the **Calculator tab** of the single-file HTML output. The Analysis tab structure is defined in `references/template.md`. The overall output format and workflow are defined in `SKILL.md`.

---

## 1. Overview

The output of every property analysis is a **single self-contained `.html` file** with two togglable views:

- **Analysis** (default, shown first) — the written investment evaluation report per `references/template.md`.
- **Calculator** — the interactive house-hack financial analyzer widget described in this document.

The Calculator widget lets the user control purchase price, room rents, financing type, vacancy, and rent growth via sliders, and toggle between a Year 1 view (owner in room 3, 2 tenants) and a Year 2+ view (all 3 rooms rented). All metrics update in real time. All property-specific values are injected via a `CONFIG` object derived from the analysis — nothing is hardcoded in the widget logic.

---

## 1.5 Page-Level Toggle Bar

This is the outermost UI element — rendered above both views, always visible.

```
┌─────────────────────────────────────────────────────────┐
│  [Address / property name]          [Analysis] [Calc]   │
└─────────────────────────────────────────────────────────┘
```

- **Position:** `position: sticky; top: 0; z-index: 100` — stays visible when scrolling
- **Background:** `#1a1a1a`, full viewport width, `padding: 10px 24px`
- **Layout:** `display: flex; align-items: center; justify-content: space-between`
- **Left side:** Property address in `13px #888` — pulled from `CONFIG.title`
- **Right side:** Two tab buttons — `Analysis` and `Calculator`

**Tab button styles:**

| State | Background | Text | Border |
| :--- | :--- | :--- | :--- |
| Inactive | transparent | `#888` | none |
| Active | transparent | `#fff` | `border-bottom: 2px solid #4caf7d` |

- Tab font: `13px`, `font-weight: 500`, `padding: 6px 14px`, `cursor: pointer`, `border: none`
- `border-radius: 0` — flat tabs, not pills
- Transition: `border-color 0.15s`

**Toggle logic:**
```javascript
function show(view) {
  document.querySelectorAll('.view').forEach(v => v.style.display = 'none');
  document.getElementById('view-' + view).style.display = 'block';
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  event.target.classList.add('active');
}
```

- Analysis view `id="view-analysis"` — `display: block` by default
- Calculator view `id="view-calculator"` — `display: none` by default
- Both views share a `max-width: 860px; margin: 0 auto; padding: 24px` content wrapper

---

## 2. Calculator Tab Layout

The layout below applies to the Calculator view only (`id="view-calculator"`). The Analysis view layout is governed by `references/template.md`.

```
┌─────────────────────────────────────────────────────────┐
│  Property header (title + subtitle + tag badge)         │
├─────────────────────────────────────────────────────────┤
│  Purchase price slider (full width)                     │
├─────────────────────────────────────────────────────────┤
│  [Financing pill toggles]                               │
│  Interest rate slider (full width, under financing)     │
├─────────────────────────────────────────────────────────┤
│  Controls grid (2 columns × 3 rows = 6 sliders)        │
├─────────────────────────────────────────────────────────┤
│  [Phase pill toggles: Year 1 | Year 2+]                 │
├─────────────────────────────────────────────────────────┤
│  Metrics row (4 cards)                                  │
├─────────────────────────────────────────────────────────┤
│  Expense coverage bar (full expenses, mortgage overlay) │
│  Legend                                                 │
├─────────────────────────────────────────────────────────┤
│  Year-over-year comparison (2 cards)                    │
├─────────────────────────────────────────────────────────┤
│  Cash flow breakdown grid (2 columns × 2 rows = 4 cards)│
├─────────────────────────────────────────────────────────┤
│  Verdict banner                                         │
└─────────────────────────────────────────────────────────┘
```

All sections are separated by a `1px solid #e8e8e8` horizontal rule or spacing. No outer container border.

---

## 3. Color Palette

All colors are hardcoded (no CSS variables) for reliable rendering on white backgrounds.

### Base Colors

| Role | Value | Usage |
| :--- | :--- | :--- |
| Primary text | `#1a1a1a` | Headings, metric values, bold labels |
| Secondary text | `#555` | Subtitles, control labels, card hints |
| Tertiary text | `#888` | Section labels, muted hints |
| Muted/disabled | `#aaa` | Faded elements (e.g. Room 3 in Year 1) |
| Background | `#fff` | Page / widget root |
| Card background | `#fafafa` | Default metric and breakdown cards |
| Input background | `#f5f5f5` | Slider control cards |
| Accent input bg | `#f0f8f2` | Room 3 control card (tinted green) |

### Semantic Status Colors

| State | Background | Border | Text / Label | Number |
| :--- | :--- | :--- | :--- | :--- |
| Green (good) | `#eaf6ed` | `#a8d5b5` | `#2a5c36` | `#1a5c2a` |
| Amber (warn) | `#fff8ec` | `#f0c87a` | `#7a4e00` | `#7a4e00` |
| Red (bad) | `#fdf0f0` | `#e8aaaa` | `#882020` | `#882020` |
| Slate (neutral) | `#f4f4f6` | `#d0d0d8` | `#555` | `#1a1a1a` |

### Inline Value Colors

| Role | Color |
| :--- | :--- |
| Positive cash flow / income | `#1a5c2a` |
| Negative / expense values | `#c0392b` |

### Coverage Bar Segment Colors

The bar now represents **total monthly expenses** (operating + debt service), not just mortgage. Room income segments fill from the left; the remainder is the owner's gap. A separate mortgage overlay marker shows where debt service ends within the total.

| Segment | Color | Text |
| :--- | :--- | :--- |
| Room 1 income | `#4caf7d` | `#fff` |
| Room 2 income | `#81c9a4` | `#fff` |
| Room 3 income | `#aedfc3` | `#2a5c36` |
| Owner's gap (unfunded expenses) | `#d0d0d8` | `#444` |

**Mortgage boundary overlay:** A vertical tick mark or dashed line rendered at the position `debtService / totalExpenses × 100%` from the left edge. This shows where operating expenses end and debt service begins within the full expense span.

- Overlay element: `position: absolute; top: 0; bottom: 0; width: 2px; background: #1a1a1a; opacity: 0.35`
- Label above overlay: `"Mortgage"`, `10px #555`, centered on the tick
- Parent bar container must be `position: relative` to anchor the overlay

---

## 4. Typography

Font stack: `var(--font-sans)` with fallback to system sans-serif. All sizes in `px`.

| Element | Size | Weight | Color |
| :--- | :--- | :--- | :--- |
| Property title | 17px | 500 | `#1a1a1a` |
| Property subtitle | 13px | 400 | `#555` |
| Section label | 11px | 500 | `#888` — uppercase, `0.07em` letter-spacing |
| Control label | 12px | 400 | `#555` |
| Slider value | 13px | 500 | `#1a1a1a` |
| Pill button | 12px | 400 | `#444` (inactive) / `#fff` (active) |
| Metric label | 11px | 400 | varies by card state |
| Metric value | 21px | 500 | varies by card state |
| Metric hint | 11px | 400 | `#888` or state color |
| Breakdown header | 12px | 500 | `#333` |
| Breakdown row | 12px | 400 | `#555` |
| Breakdown total row | 13px | 500 | `#1a1a1a` |
| Coverage bar segment | 11px | 500 | see Coverage Bar above |
| Compare card header | 11px | 500 | `#666` / `#2a5c36` (yr2) |
| Compare card value | 22px | 500 | `#1a1a1a` / `#1a5c2a` (yr2) |
| Verdict banner | 12.5px | 400 | `#1a4a24` (green) / `#6b4000` (amber) |

---

## 5. Component Specifications

### 5.0 Property Header

```
[Property title]  [Tag badge]
[Property subtitle — updates dynamically with price]
```

- **Tag badge:** `#d4edda` bg, `#1a5c2a` text, `4px` border-radius, `11px 500`, padding `2px 8px`, `margin-left: 8px`, `vertical-align: middle`
- Margin below header: `1.25rem`
- Property title and subtitle are passed in as configuration (address, bed/bath/sqft, year built, school district). The subtitle appends `· Purchase: $XXX,XXX` dynamically as the price slider changes.

### 5.1 Purchase Price Slider

Placed between the property header and the financing toggles. Renders as a single full-width control card — same card style as the room rent controls but not inside the 2-column grid.

```
Purchase price
[━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━]  $[value]
```

- Card: `background: #f5f5f5`, `border: 1px solid #e8e8e8`, `border-radius: 8px`, `padding: 11px 14px`, full container width
- Label: `"Purchase price"` — `12px #555`
- Slider row: `display: flex; align-items: center; gap: 10px`
- Slider: `flex: 1`, `accent-color: #2a6a3a`, `id="price"` — range, step, and default are passed in as configuration; no values are hardcoded in the component
- Value label: `13px 500 #1a1a1a`, `min-width: 72px`, `text-align: right`
- Value format: `"$" + value.toLocaleString()` (e.g. `$259,000`)
- On change: recalculate all downstream financials — down payment, loan amount, P&I, total cash to close, CoC, coverage bar — and update the subtitle

### 5.2 Section Labels

Uppercase, `11px`, `500` weight, `#888`, `0.07em` letter-spacing.  
Margin: `1.4rem 0 0.65rem`.

### 5.3 Pill Toggles (Financing + Phase)

```
[ FHA 3.5% down ]  [ Conventional 5% ]  [ Conventional 10% ]
```

- Container: `display: flex; gap: 6px; flex-wrap: wrap`
- Pill: `font-size: 12px`, `padding: 5px 13px`, `border: 1px solid #ccc`, `border-radius: 20px`, `background: #fff`, `color: #444`
- Active pill: `background: #1a1a1a`, `color: #fff`, `border-color: #1a1a1a`
- Phase pills include a nested `<span class="badge">` for the tenant count label

**Phase pill badge variants:**

| Phase | Background | Text |
| :--- | :--- | :--- |
| Year 1 (inactive) | `#fce8cc` | `#7a4000` |
| Year 2+ (inactive) | `#d4edda` | `#1a5c2a` |
| Year 1 (active) | `#b35c00` | `#fff` |
| Year 2+ (active) | `#1a5c2a` | `#fff` |

### 5.3a Interest Rate Slider

Placed directly below the financing pill toggles, before the room rent controls grid. Renders as a single full-width control card identical in style to the purchase price card.

```
Interest rate
[━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━]  6.75%
```

- Card: `background: #f5f5f5`, `border: 1px solid #e8e8e8`, `border-radius: 8px`, `padding: 11px 14px`, full container width
- Label: `"Interest rate"` — `12px #555`
- Slider row: `display: flex; align-items: center; gap: 10px`
- Slider: `flex: 1`, `accent-color: #2a6a3a`, `id="irate"`, range `0–20`, step `0.05`
- Default value: **populated by the agent at generation time** using the current market rate for the selected loan product (fetched via web search during analysis). This is the only field whose default is set dynamically by the agent — not from CONFIG — because it reflects live market conditions. Store it as `CONFIG.rateDefault` per loan product.
- Value label: `13px 500 #1a1a1a`, `min-width: 48px`, `text-align: right`
- Value format: `value.toFixed(2) + "%"` (e.g. `6.75%`)
- Interaction: changing the rate slider overrides the rate for the currently selected loan product and recalculates P&I, DSCR, CoC, and all downstream values immediately
- The pill toggle (FHA / Conv 5% / Conv 10%) changes down payment and PMI only — it no longer sets a fixed rate. Instead, when a pill is switched, the rate slider snaps to `CONFIG.rateDefault[newLoanKey]` (the agent-fetched rate for that product), but the user can then drag the slider freely.

### 5.4 Slider Controls Grid

- 2-column CSS grid, `gap: 10px`
- Each control card: `background: #f5f5f5`, `border: 1px solid #e8e8e8`, `border-radius: 8px`, `padding: 11px 14px`
- Room 3 card uses accent style: `border-color: #b0d4b8`, `background: #f0f8f2`
- Slider row: `display: flex; align-items: center; gap: 10px`
- Slider: `flex: 1`, `accent-color: #2a6a3a`
- Value label: `13px 500 #1a1a1a`, `min-width: 56px`, `text-align: right`

### 5.5 Metric Cards (4-up row)

- 4-column grid, `gap: 10px`
- Default card: `background: #fafafa`, `border: 1px solid #e0e0e0`, `border-radius: 8px`, `padding: 13px 14px`
- Cards change class dynamically: `green`, `amber`, `red`, or `slate` (see color table in §3)
- Transitions: class swap only — no CSS transitions on metrics
- Card contents: label (11px), value (21px 500), hint (11px)

**Dynamic card assignment logic:**

Thresholds are expressed as a percentage of the market rent equivalent (MRE) or as absolute ratios — not hardcoded dollar amounts — so the widget scales to any property and market.

| Metric | Green | Amber | Red |
| :--- | :--- | :--- | :--- |
| Owner's housing cost (yr1) | ≤ 25% of MRE | ≤ 50% of MRE | > 50% of MRE |
| Cash flow (yr2) | ≥ $0 | any shortfall | — |
| Savings vs. renting | ≥ 60% of MRE saved | ≥ 30% of MRE saved | < 30% of MRE saved |
| Cash-on-cash return | ≥ 2% | ≥ 0% | < 0% |
| Total cash to close | always `slate` | — | — |

### 5.6 Expense Coverage Bar (with Mortgage Overlay)

The bar represents **total monthly expenses** — operating costs plus debt service — not just the mortgage. Room income fills from the left; whatever is not covered by tenant income is the owner's gap. A separate overlay marker shows exactly where the mortgage boundary falls within the total expense span.

**Container:**
- `position: relative` (required to anchor the overlay)
- `border-radius: 8px; overflow: visible; height: 30px; display: flex; border: 1px solid #ddd; margin-top: 10px`
- Note: `overflow: visible` (not `hidden`) to allow the overlay label to escape the top of the bar

**Segments** (4 flex children inside the bar, `overflow: hidden` on the bar's inner wrapper):
- Each segment: `display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 500; transition: width 0.35s ease; white-space: nowrap; overflow: hidden`
- Segment text shown when `width > 12%`, otherwise empty
- Content: `"R1"`, `"R2"`, `"R3"`, `"You"` with percentage appended when space allows
- Room 3 segment: `opacity: 1` in Year 2+, `opacity: 0.4` in Year 1

**Width calculation** (percentage of total monthly expenses):
```
totalExpenses  = totalOpEx + debtService   // full denominator
R1 coverage    = min(R1_egi_share, totalExpenses)
R2 coverage    = min(R2_egi_share, max(0, totalExpenses − R1_cov))
R3 coverage    = min(R3_egi_share, max(0, totalExpenses − R1_cov − R2_cov))  [Y2+ only]
Owner gap      = max(0, totalExpenses − R1_cov − R2_cov − R3_cov)
Width %        = each value / totalExpenses × 100
```
Where `R1_egi_share`, `R2_egi_share`, `R3_egi_share` are each room's post-vacancy income contribution.

**Mortgage boundary overlay:**
```
mortgageLeft = opEx / totalExpenses × 100   // % from left where mortgage begins
```
- Element: `position: absolute; left: {mortgageLeft}%; top: -18px; bottom: 0; width: 2px; background: rgba(26,26,26,0.3); pointer-events: none`
- Label above tick: `position: absolute; top: -17px; transform: translateX(-50%); font-size: 10px; color: #888; white-space: nowrap` — text: `"↓ Mortgage"`
- The tick visually divides operating expenses (left of line) from debt service (right of line)

**Legend** below bar: `display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px`
Each item: `9px × 9px` square dot (`border-radius: 2px`) + `11px #555` label text. Add a fifth legend item for the mortgage boundary: a `│` dash character or thin line icon + `"Mortgage boundary"` label.

### 5.7 Year-over-Year Comparison Cards

- 2-column grid, `gap: 10px`
- Year 1 card: `border: 1px solid #ddd`, `background: #fafafa`
- Year 2+ card: `border-color: #a8d5b5`, `background: #eaf6ed`
- Header: `11px 500`, Year 2+ header: `#2a5c36`
- Value: `22px 500`, Year 2+ value: `#1a5c2a`
- Subtext: `11px #888`, Year 2+ subtext: `#3a7a48`

### 5.8 Cash Flow Breakdown Grid

- 2-column × 2-row grid (4 cards total), `gap: 10px`
- Each card: `border: 1px solid #e0e0e0`, `background: #fff`, `border-radius: 8px`, `padding: 12px 14px`
- Card header: `12px 500 #333`, `padding-bottom: 6px`, `border-bottom: 1px solid #eee`, `margin-bottom: 8px`
- Row: `display: flex; justify-content: space-between; font-size: 12px; color: #555; padding: 3.5px 0; border-bottom: 1px solid #f0f0f0`
- Last row (total): `border: none`, `font-weight: 500`, `color: #1a1a1a`, `font-size: 13px`, `padding-top: 6px`, `margin-top: 2px`
- Room 3 row in Year 1: `opacity: 0.45`

**Four cards:** Income | Operating Expenses | Debt Service | Bottom Line

### 5.9 Verdict Banner

- `border-radius: 8px`, `padding: 11px 15px`, `font-size: 12.5px`, `line-height: 1.6`, `margin-top: 12px`
- Green state: `background: #eaf6ed`, `border: 1px solid #a8d5b5`, `color: #1a4a24`
- Amber state: `background: #fff8ec`, `border: 1px solid #f0c87a`, `color: #6b4000`

**Verdict logic:**

All thresholds are relative to the market rent equivalent (MRE) so the widget generalizes to any property.

| Condition | State | Message pattern |
| :--- | :--- | :--- |
| Year 1, owner cost ≤ 40% of MRE | Green | Owner lives for $X/mo in [property], saves $Y/mo vs. renting, tenants cover Z% of mortgage |
| Year 1, owner cost > 40% of MRE | Amber | Prompt to raise rents toward furnished premium |
| Year 2+, cash flow ≥ $0 | Green | Cash-flow positive, all three rooms paying |
| Year 2+, cash flow < $0 | Amber | Shortfall amount, suggests adjustments |

---

## 6. Financial Model

### 6.1 Configuration Object

All property-specific and market-specific values are passed in via a single config object — nothing is hardcoded in the widget logic. This makes the widget portable across any property.

```javascript
const CONFIG = {
  // Property
  title:         "Property address or name",
  subtitle:      "Beds · baths · sqft · year built · school district",

  // Price slider
  priceMin:      number,   // slider lower bound (e.g. 50% below asking)
  priceMax:      number,   // slider upper bound (e.g. 50% above asking)
  priceStep:     number,   // slider increment (e.g. 1000 or 5000)
  priceDefault:  number,   // initial slider position (e.g. list price or offer price)

  // Market
  marketRent:    number,   // comparable whole-unit monthly rent for savings/threshold calcs

  // Fixed monthly operating expenses (non-debt)
  taxes:         number,   // monthly property tax estimate
  hoa:           number,   // monthly HOA (0 if none)
  insurance:     number,   // monthly landlord insurance estimate

  // Interest rates — agent fetches current market rates at generation time per product
  rateDefault: {
    fha:    number,   // current FHA 30yr rate at time of report generation (e.g. 6.50)
    conv5:  number,   // current conventional 5% down 30yr rate (e.g. 6.75)
    conv10: number,   // current conventional 10% down 30yr rate (e.g. 6.50)
  },
  // Rate slider is always 0–20%, step 0.05. Default snaps to rateDefault[activeLoan] on pill switch.

  // Room rent sliders — min, max, step, default for each
  r1Min: number, r1Max: number, r1Step: number, r1Default: number,
  r2Min: number, r2Max: number, r2Step: number, r2Default: number,
  r3Min: number, r3Max: number, r3Step: number, r3Default: number,

  // Furnishing/utilities slider
  furnMax:     number,
  furnStep:    number,
  furnDefault: number,
};
```

No numeric literals appear anywhere else in the widget source. All calculations reference `CONFIG` fields or live slider values.

### 6.2 Loan Configurations

Each loan product defines down payment %, PMI/MIP, and closing costs. The interest rate is **not fixed per product** — it is always read from the live rate slider (`id="irate"`). The slider's default is set to `CONFIG.rateDefault[loanKey]` when a pill is selected, but the user can drag it freely from 0% to 20%.

The agent must **search for current mortgage rates** at report generation time (e.g. "current FHA 30-year mortgage rate today") and populate `CONFIG.rateDefault` with live values. Do not use hardcoded rate estimates.

| Product | Down % | PMI/MIP (ref.) | Closing costs (ref.) |
| :--- | :--- | :--- | :--- |
| FHA | 3.5% | ~$130/mo | ~$8,500 |
| Conventional 5% | 5.0% | ~$115/mo | ~$8,000 |
| Conventional 10% | 10.0% | $0 | ~$7,800 |

PMI/MIP and closing cost figures above are reference estimates; treat them as configurable in CONFIG if needed. Mortgage P&I uses the standard amortization formula over 360 months with the live slider rate.

### 6.3 Year 1 Model (2 rooms rented)

```
Gross Income       = Room 1 + Room 2
Vacancy Deduction  = Gross Income × Vacancy %
EGI                = Gross Income − Vacancy Deduction
CapEx Reserve      = Gross Income × 5%
Total OpEx         = (CONFIG.taxes + CONFIG.hoa + CONFIG.insurance) + CapEx + Furniture/Utilities
NOI                = EGI − Total OpEx
Net Cash Flow      = NOI − Debt Service (P&I + PMI)
Owner Housing Cost = max(0, −Net Cash Flow)
```

### 6.4 Year 2+ Model (3 rooms rented)

```
Room 3 Yr2 Rent    = Room 3 × (1 + Growth %)
Gross Income       = Room 1 + Room 2 + Room 3 Yr2
[all other lines identical to Year 1 model]
Cash Flow          = NOI − Debt Service
```

### 6.5 Derived Metrics

```
Cash-on-Cash        = (Net Cash Flow × 12) / Total Cash to Close × 100
Total Cash to Close = Down Payment + Closing Costs
Savings vs. Renting = CONFIG.marketRent − Owner Housing Cost
```

### 6.6 Expense Coverage Bar Calculation

The bar denominator is **total monthly expenses** (operating + debt service), not just debt service.

```
totalOpEx      = fixedExpenses + capex + furnCost
debtService    = P&I + PMI
totalExpenses  = totalOpEx + debtService

// Income contributions (post-vacancy, capped at totalExpenses)
r1Cov = min(r1_egi, totalExpenses)
r2Cov = min(r2_egi, max(0, totalExpenses − r1Cov))
r3Cov = min(r3_egi, max(0, totalExpenses − r1Cov − r2Cov))   [Y2+ only, else 0]
ownerGap = max(0, totalExpenses − r1Cov − r2Cov − r3Cov)

// Segment widths (% of bar)
r1Pct    = r1Cov    / totalExpenses × 100
r2Pct    = r2Cov    / totalExpenses × 100
r3Pct    = r3Cov    / totalExpenses × 100
ownerPct = ownerGap / totalExpenses × 100

// Mortgage boundary overlay position (% from left)
mortgageBoundaryPct = totalOpEx / totalExpenses × 100
```

The overlay tick is rendered at `left: mortgageBoundaryPct%` — everything to its left is operating expense coverage; everything to its right is mortgage coverage.

---

## 7. Interactivity & State

### 7.1 Inputs

All slider bounds and defaults come from `CONFIG` — no hardcoded values in the inputs table. The table below shows the config keys each slider reads from.

| ID | Type | Min | Max | Step | Default |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `price` | range | `CONFIG.priceMin` | `CONFIG.priceMax` | `CONFIG.priceStep` | `CONFIG.priceDefault` |
| `irate` | range | `0` | `20` | `0.05` | `CONFIG.rateDefault[activeLoan]` |
| `r1` | range | `CONFIG.r1Min` | `CONFIG.r1Max` | `CONFIG.r1Step` | `CONFIG.r1Default` |
| `r2` | range | `CONFIG.r2Min` | `CONFIG.r2Max` | `CONFIG.r2Step` | `CONFIG.r2Default` |
| `r3` | range | `CONFIG.r3Min` | `CONFIG.r3Max` | `CONFIG.r3Step` | `CONFIG.r3Default` |
| `furn` | range | `0` | `CONFIG.furnMax` | `CONFIG.furnStep` | `CONFIG.furnDefault` |
| `vac` | range | `0` | `20` | `1` | `5` |
| `growth` | range | `0` | `8` | `0.5` | `3` |

> The `irate` slider always ranges 0–20%. Its starting value is set to `CONFIG.rateDefault[activeLoan]` on page load and on loan pill switch, but the user can override it freely. Vacancy and rent growth ranges are property-agnostic and do not require CONFIG overrides.

### 7.2 State Variables

```javascript
let lk = 'fha'    // active loan key: 'fha' | 'conv5' | 'conv10'
let ph = 1        // active phase: 1 | 2
// Interest rate is read live from document.getElementById('irate').value on every update()
// No separate rate state variable — the slider IS the source of truth
```

When the loan pill changes (`setLoan(key, el)`): update `lk`, snap the rate slider to `CONFIG.rateDefault[key]`, then call `update()`.

### 7.3 Update Trigger

All sliders fire `oninput → update()`. Pill buttons call `setLoan(key, el)` or `setPhase(phase, el)`, update state, then call `update()`. No debounce — all calculations are synchronous and fast.

### 7.4 DOM Update Pattern

`update()` recalculates all values, then:
1. Sets `textContent` on all value display elements
2. Sets `className` on metric cards based on thresholds
3. Sets `style.width` on expense coverage bar segments
4. Sets `style.left` on the mortgage boundary overlay tick
5. Sets `style.opacity` on conditionally visible elements
6. Sets `textContent` on verdict banner and switches its class

---

## 8. Accessibility

- `<h2 class="sr-only">` at the root with a descriptive summary of the widget
- All interactive elements are native `<input type="range">` and `<button>` — keyboard accessible by default
- Color is never the sole indicator of state (metric card labels also change text)
- Coverage bar uses text labels inside segments when space permits

---

## 9. Responsive Notes

- Controls grid collapses gracefully at narrow widths (2-column → 1-column via CSS grid)
- Metrics row (`repeat(4, 1fr)`) may need `repeat(2, 1fr)` at mobile widths
- Pill rows use `flex-wrap: wrap` to reflow on small screens
- Coverage bar segments hide their text labels when `width ≤ 12%` to prevent overflow

---

## 10. Non-Goals

- No server-side state or persistence
- No charting library — all visuals are CSS-based (bar, cards)
- No animations beyond the coverage bar width transition (`0.35s ease`)
- No external dependencies — pure HTML/CSS/JS, no frameworks
