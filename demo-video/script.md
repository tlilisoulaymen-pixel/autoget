# AUTOGET — 3-Minute Product Demo Script
> **Voice-over persona:** Calm, refined middle-aged British man with a smooth, deep, articulate Received Pronunciation voice (Jarvis-like AI butler). Polite confidence, dry wit, unhurried pace, precise diction, slightly warm yet composed.
> **Target metrics:** 432 words · 144 WPM · 3:00 total runtime (6 modular scenes)
> **Typography & palette:** Orange (`#FF7A45` / `#FFC700`) on pure black (`#000000`), Science Gothic headings/captions.

---

## Timecoded Script Table

| Timecode | Scene | On-screen action | Narration |
|----------|-------|-----------------|-----------|
| **0:00–0:05** | `scene1_hook` | Black screen (`#000000`). **AUTOGET** logo + orange wordmark in Science Gothic fades in cleanly, subtitle `AUTOCORP HACKATHON`. | "Running a modern company requires dozens of people repeating the same tedious work every day." |
| **0:05–0:12** | `scene1_hook` | Cross-fade to AUTOGET dark command horizon & hero preview (`/`). | "What if eight AI agents simply ran operations, while you stayed firmly in command?" |
| **0:12–0:20** | `scene2_landing` | Landing hero (`/`). Title: *"The agents run the company. The human governs the agents."* Cursor hovers `[Enter the command center]` — Spline 3D robot & gold spotlight intensify. | "This is AUTOGET. An autonomous company operating system built for precision manufacturing, backed by a deterministic ERP core." |
| **0:20–0:29** | `scene2_landing` | Smooth scroll to `#how`: 3-column grid (*Agents propose* / *The gateway decides* / *The ledger remembers*) with orange, gold, and blue glow dots. | "Its eight agents never improvise with your balance sheet. Each specialist proposes an action. A permission-checked gateway decides whether it passes." |
| **0:29–0:36** | `scene2_landing` | Scroll to `#agents` (8-agent roster), then `#trust` (`8` · `28` · `SHA-256` · `30 days` + 8 ERP/commerce connectors). | "Then, and only then, your ERPNext-powered accounting and invoicing modules execute—recording every transaction inside a tamper-proof, hash-chained ledger." |
| **0:36–0:40** | `scene2_landing` | Hover & click `[Enter the command center]` CTA. Login page opens cleanly. | "Ready to see inside? Step into the command centre." |
| **0:40–0:46** | `scene3_onboarding` | Login modal: select `OWNER (Mr. X)` / type credentials, press Enter. 5-step Onboarding Wizard opens (`1 / 5`). Enter name & role title. | "Sign in as the owner. Setup takes well under a minute. Enter your name and board title." |
| **0:46–0:57** | `scene3_onboarding` | Step `2 / 5` — Tunisian CIN KYC: live webcam stream opens, face yaw indicator tracks head movement, national 8-digit CIN + governorate dropdown + anti-replay card scan. | "Operating in Tunisia? Verification starts with a live biometric check—three head poses, national CIN card scan, and anti-replay scoring." |
| **0:57–1:07** | `scene3_onboarding` | Step `3 / 5` — Enter company name *Apex Precision Systems*, pick `Manufacturing`. Step `4 / 5` — pick `11-50`, drag revenue slider to `$250,000`. | "Name your firm, select Manufacturing, pick your team size, and drag your monthly revenue target to two hundred and fifty thousand. Forecasts calibrate instantly." |
| **1:07–1:15** | `scene3_onboarding` | Step `5 / 5` — Check `Stripe`, `Shopify`, `Odoo ERP` & goals, click `Finish`. Link Business drawer opens; click `Run Live Trigger` → emerald toast `Pipeline triggered!`. | "Choose your sales channels and goals, finish onboarding, and trigger your first live order straight into the pipeline. On the Link Business drawer, your connectors are already listening." |
| **1:15–1:25** | `scene4_demo` | App Header Pipeline Strip (`Stage 1..10`) + `Order intake` (`order-intake`) page showing the newly triggered order moving through Security, Quote, Stock, Production, and Invoice. | "Your live order triggers immediately. Watch the pipeline bar overhead: intake, security screening, quoting, scheduling, and settlement unfold across eight agents." |
| **1:25–1:36** | `scene4_demo` | Navigate `Overview` (6 live KPI cards + Cash forecast chart) → quick pan through `Growth engine`, `Work`, and `Inventory` raw-material stock levels. | "Across Overview, Growth, Work, and Inventory, your numbers adjust automatically—pipeline bookings, raw-material stock, and active manufacturing milestones stay synchronised." |
| **1:36–1:49** | `scene4_demo` | Navigate `Payments` (`payments`): Ledger tab (double-entry tx + provenance SHA), Invoices tab, and `Tax & statements` tab (Income Statement, Balance Sheet & TaxGuard VAT rules). | "Here is why you can trust it. In Payments and TaxGuard, agents never invent journal numbers. Agents decide, the gateway verifies policy, and the deterministic ERPNext-grade core posts exact invoices, VAT entries, and ledger balances." |
| **1:49–2:00** | `scene4_demo` | Navigate `IoT command` (`iot`) showing zone telemetry & intrusion gate → `Governance` (`governance`): click `Approve` on pending escalation → signed `sha256:...` badge appears. | "Should an actuator command in IoT Command or a spending cap breach policy, Governance holds it for the owner—signed with a cryptographic SHA-256 hash." |
| **2:00–2:10** | `scene4_demo` | Navigate `Decisions` (`decisions`): click `Why did you do this?` → inspect `Workflow model` (`workflow-3d` Three.js loop) → click `3D Guide` in header to show Spline face guide. | "In Decision Explorer, click 'Why' on any trace, inspect the three-dimensional workflow, or speak directly to your 3D Voice Guide to navigate any screen." |
| **2:10–2:23** | `scene5_simulation` | TopHeader: click `Run Simulation`, switch speed to `15×`, click `Run`. Watch `Sim Day` climb as Overview KPIs, active projects, and the AI forecast curve update in real time. | "Before committing real capital, switch to Simulation Mode. At fifteen times speed, thirty synthetic days unfold live—projecting cash runway, revenue, and capacity." |
| **2:23–2:36** | `scene5_simulation` | Navigate `Scenario lab` (`demo-lab`): run `Customer to revenue` (16 steps, Before → After cash trace), then run `Supplier IBAN fraud` (payment `$8,900` frozen). | "In Scenario Lab, test edge cases before they cost you money. Customer-to-Revenue runs sixteen steps end-to-end; Supplier IBAN Fraud catches an offshore bank swap and freezes eight thousand nine hundred dollars." |
| **2:36–2:45** | `scene5_simulation` | Click `Run all 17 tests`: pass rate + loss prevented KPIs appear. Scroll smoothly down to **Section 13 Ablation Study** (1 agent vs 8, governed vs ungoverned). | "Run all seventeen attack and tax checks, compare single-agent chaos against governed multi-agent discipline in the ablation study, and validate every rule first." |
| **2:45–2:53** | `scene6_closing` | Cross-fade to black (`#000000`). **AUTOGET** orange-on-black logo in Science Gothic + motif line: *"Agents propose. The gateway decides. The ERP core remembers."* | "Eight agents propose, one gateway decides, and a deterministic ERP core remembers—so you govern the business, rather than chasing it." |
| **2:53–3:00** | `scene6_closing` | **Team AUTOCORP** · `AUTOCORP Hackathon` · `[ Launch Workspace ]` CTA badge holds 2s, then gentle fade to black. | "AUTOGET, built by Team AUTOCORP for the AUTOCORP hackathon. Launch the workspace and test it yourself." |

---

## Word Count Summary

| Scene | Script File | Duration | Words | Pace |
|-------|------------|----------|-------|------|
| Scene 1: Hook & Title Card | `narration/scene1_hook.txt` | 0:00–0:12 (12s) | 29 | 145 wpm |
| Scene 2: Landing Page | `narration/scene2_landing.txt` | 0:12–0:40 (28s) | 68 | 146 wpm |
| Scene 3: Onboarding & KYC | `narration/scene3_onboarding.txt` | 0:40–1:15 (35s) | 89 | 153 wpm |
| Scene 4: Demo Mode & ERP Core | `narration/scene4_demo.txt` | 1:15–2:10 (55s) | 128 | 140 wpm |
| Scene 5: Simulation & Scenario Lab | `narration/scene5_simulation.txt` | 2:10–2:45 (35s) | 80 | 137 wpm |
| Scene 6: Closing Card | `narration/scene6_closing.txt` | 2:45–3:00 (15s) | 38 | 152 wpm |
| **Total** | — | **3:00 (180s)** | **432** | **144 wpm** |
