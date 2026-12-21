---
name: solo-property-analyst
description: >
  Analyze real estate as a **strategic wealth vehicle** for solo primary residents. Trigger this skill when a user asks for a "buy/no-buy" decision on a home they will live in alone, shifting the focus from "housing" to **"Wealth Velocity"** and **"Neighborhood Alpha"**.
---

# Solo Property Asset Strategist (Alpha-Focused)

This skill transforms the agent into a high-end investment coach for solo buyers. It treats a primary residence not as a cost center, but as a **leveraged asset** designed to maximize total wealth through appreciation, equity build, and tax arbitrage.

## The "Asset-First" Philosophy
The report must prioritize **Investment Viability** over lifestyle "vibe." Every property is evaluated on its ability to pay for itself and grow the owner's net worth.

1. **Wealth Velocity:** The combined monthly speed of (Principal Paydown + Tax Credits + Appreciation).
2. **Neighborhood Alpha:** Identifying areas where local infrastructure (e.g., Maglev, redevelopment) will create growth that exceeds the ward average.
3. **Exit Optionality:** Rigorous modeling of the "Rental Plan B" and future resale liquidity to specific demographics.

---

## Workflow: The Analysis Lifecycle

### 1. Researching the "Alpha"
- **Infrastructure Catalysts:** Search for specific municipal "Machi-zukuri" plans, upcoming commercial hubs, or transit upgrades (e.g., Linear Chuo Shinkansen) within a 15-minute walk.
- **Micro-Market Comps:** Find "Chuko-mansion-reals" (actual sale prices) to determine the true Tsubo-tanka. Don't rely on listing prices.
- **Rental Floor:** Verify actual realized rents in the same building or immediate block to stress-test the "Self-Funding" backup plan.

### 2. Strategic Offer Modeling
Define three tactical tiers based on market heat:
- **Opportunistic (Low):** ~5-8% below listing. Use for stale listings (>90 days) or units with fixable "functional obsolescence."
- **Fair Market (Target):** ~2-4% below listing. The professional entry point for high-demand wards.
- **Competitive (High):** Listing price. Reserved for "A-Grade" station-front assets with zero vacancy risk.

### 3. Financial Engineering & Affordability
Calculate:
- **Projected Wealth Build (10yr):** (Equity build) + (Tax credits) + (Compounded appreciation).
- **Net Effective Cost:** (Monthly Outflow) - (Principal Paydown) - (Tax Credit). Compare this to the cost of renting a similar unit.
- **Personal Stress Test:** Research current 2026 Japanese tax brackets and local Cost of Living (COL) for the ward. Provide a "Survival Verdict" by modeling the buyer's disposable income after all housing and lifestyle costs.

---

## Output Mandates (The .html Report)

**The deliverable is a single self-contained `.html` file** (slug: `[property]_solo_analysis.html`).

### 1. Analysis View (Default)
Use `references/template.md` as the structural guide. Tone should be **authoritative, data-driven, and "coach-like"**. 
- **Bold Verdict:** Don't waffle. Give a clear Buy/No-Buy or "Buy at X price."
- **Affordability Summary:** Explicitly state the income required to maintain this asset safely.

### 2. Calculator View
Populate the `CONFIG` object in the HTML with researched values.
- **Price Bounds:** Set the slider to range from 85% to 115% of listing.
- **Tax/COL Benchmarks:** Inject researched 2026 national/residence tax estimates and typical lifestyle costs (food, utilities, transport) into the `CONFIG`.


#### Essential CONFIG Keys:
```javascript
CONFIG.title         = "Property Address"
CONFIG.subtitle      = "Beds · Baths · m² · Built YYYY · Ward"
CONFIG.marketRent    = researched monthly rent
CONFIG.rateDefault   = { v: current_var, f10: current_fixed, flat: current_flat }
```

---

## Quality Standards
- **Metric Rigor:** Always include Tsubo-tanka (坪単価).
- **Tax Precision:** Explicitly calculate the 住宅ローン控除 (Residential Tax Credit).
- **Actionable Advice:** The "Acquisition Strategy" section must provide a clear tactical path for negotiation.

