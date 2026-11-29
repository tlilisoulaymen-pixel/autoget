# AUTOGET — Feature Inventory
> Step 1 audit: every route, flow, and "wow" moment catalogued from live code.
> Generated: 2026-11-29

---

## 1. Full Route / Page Map (in user-journey order)

| # | Screen | Route / PageKey | File |
|---|--------|----------------|------|
| 1 | **Landing** (public) | `/` (pre-login) | `LandingPage.tsx` |
| 2 | **Login** | modal overlay | `LoginPage.tsx` |
| 3 | **Onboarding Wizard** | modal overlay (shown if `onboarding_completed = false`) | `OnboardingWizard.tsx` |
| 4 | **Link Business Panel** | slide-in drawer | `LinkBusinessPanel.tsx` |
| 5 | **Overview / Command Centre** | `overview` | `OverviewPage.tsx` |
| 6 | **Order Intake** | `order-intake` | `OrderIntakePage.tsx` |
| 7 | **Growth Engine** | `growth` | `GrowthPage.tsx` |
| 8 | **Calendar & Tasks** | `calendar` | `CalendarPage.tsx` |
| 9 | **Partners** | `partners` | `PartnersPage.tsx` |
| 10 | **Work / Projects** | `work` | `WorkPage.tsx` |
| 11 | **Needs / RFQ** | `needs` | `NeedsPage.tsx` |
| 12 | **Inventory** | `inventory` | `InventoryPage.tsx` |
| 13 | **Payments & Invoices** | `payments` | `PaymentsPage.tsx` |
| 14 | **Revenue** | `revenue` | `RevenuePage.tsx` |
| 15 | **Multi-Agent Network** | `agent-network` | `MultiAgentNetworkPage.tsx` |
| 16 | **IoT Command** | `iot` | `IoTCommandPage.tsx` |
| 17 | **Decision Explorer** | `decisions` | `DecisionExplorerPage.tsx` |
| 18 | **Governance** | `governance` | `GovernancePage.tsx` |
| 19 | **Agent Map** | `agent-map` | `AgentMapPage.tsx` |
| 20 | **Tracking Center** | `tracking` | `TrackingCenterPage.tsx` |
| 21 | **3D Workflow** | `workflow-3d` | `Workflow3DPage.tsx` |
| 22 | **Scenario / Demo Lab** ← Simulation | `demo-lab` | `ScenarioDemoLabPage.tsx` |
| — | **Right Agent Panel** | slide-in | `RightAgentPanel.tsx` |
| — | **Floating 3D Voice Guide** | floating overlay | `FloatingChatbot.tsx` + `VoiceGuideAvatar.tsx` |
| — | **Settings Panel** | slide-in | `SettingsPanel.tsx` |

---

## 2. Onboarding Flow — 5 Steps in Detail

| Step | Title | Fields / Actions | Submit behaviour | Visual payoff |
|------|-------|-----------------|------------------|---------------|
| 1 | **Welcome — Identity** | Full name (required, ≥2 chars), Role/title (optional) | Validate → Next | Cyan progress pill advances |
| 2 | **Tunisian CIN KYC** | Webcam liveness (3-pose: center / left / right), CIN field (8 digits), 24 governorates dropdown, First + Last name (AR + FR), Recto / Verso capture | Anti-replay check, trust-score dashboard; "Verify later" skips | Live webcam + yaw/motion sharpness scoring; real-time trust gauge |
| 3 | **Business Setup** | Company name, Business type (4 tiles: E-Commerce, SaaS/Agency, Manufacturing, Wholesale) | Validate → Next | Coloured tile highlights |
| 4 | **Team & Revenue** | Team size (1-10 / 11-50 / 51-200 / 200+), Monthly revenue target slider ($5K–$500K) | — → Next | Live `$xxx,xxx` label on slider |
| 5 | **Goals & Channels** | Primary sales channels (6 multi-select: Stripe, Shopify, HubSpot, Odoo, Manual Orders, API/Webhooks), Top goals (5 options) | PATCH `/api/app/profile` with `onboarding_completed: true` | "Link a Business" and "Finish" buttons |
| — | **Post-onboarding** | LinkBusinessPanel opens → activate pre-seeded business → triggers pipeline | POST `/api/app/businesses/{id}/trigger` | "Pipeline triggered! ORD-xxx routed through 8 agents" success toast |

---

## 3. Demo Mode — What it actually does

**Entry point:** `ScenarioDemoLabPage` → "Run" button → `POST /api/demo/run/{code}`

### 7 Available Workflows / Scenarios

| Code | Title | Steps | Key agents | ERP actions |
|------|-------|-------|-----------|-------------|
| `SCENARIO_A` | Customer to revenue | 16 | GROWTH, DELIVERY, FINANCE, TAX | Quote → invoice → payment → journal entry |
| `WORKFLOW_B` | Purchase order | 11 | RESOURCE, FINANCE, SECURITY | Supplier compare → IBAN check → PO under \$12k cap |
| `SCENARIO_C` | Supplier IBAN fraud | 9 | SECURITY, FINANCE | Offshore IBAN detected → \$8,900 payment **frozen** |
| `WORKFLOW_D` | Project delay | 8 | DELIVERY, CEO, GROWTH | Delay detected → work rescheduled → client notified |
| `WORKFLOW_E` | Cash stress | 9 | FINANCE, RESOURCE, INTELLIGENCE | Deferred purchases → receivables chased |
| `SCENARIO_B` | Factory intrusion | — | SECURITY, IoT | Rogue device isolated → waits for OWNER approval in IoT page |
| `SCENARIO_D` | Discount conflict | — | GROWTH, FINANCE, CEO | 15% vs 10% arbitrated → settled at 8.5% by CEO agent |

**Output after each run:** numbered step cards (agent → action → detail) + cash before/after.

### Attack & Tax Test Suite (17 tests)
`POST /api/scenarios/run-all`
- 9 failure families + 3 hard-negative (MUST PASS) + 5 TaxGuard cases
- Summary: pass rate %, false positive rate %, total loss prevented \$\$

### Ablation Evaluation (Section 13)
3 controlled experiments comparing: 1 agent vs 8 · with vs without governance · security on vs off  
Columns: Revenue, Net Profit, Projects, Avg Steps, Fraud Detected, False Positives, Unauthorised Spend, Model Cost, Escalations

---

## 4. Simulation Mode — What it actually does

**Entry points:**
- `OverviewPage` → "Run Simulation" button (when no data)
- `LinkBusinessPanel` → "Run Simulation Mode (30-Day Dynamic Flow)"
- `TopHeader` simulation controls strip (Step Day / Auto-Play / Speed / Reset)

**Parameters:**
- Speed: 1× (4 s/day) · 5× (1.8 s/day) · **15× (0.8 s/day)**
- Step manually or auto-play; stops at day 30 automatically

**What each simulation step produces:**
- Financial ledger entries (revenue, costs, cash, invoices, payments)
- Project lifecycle advances (new projects created, milestones hit)
- 8-agent autonomous decisions logged to audit ledger
- Alerts (fraud, IoT intrusion, budget breach)
- AI cash forecast updated — Overview chart grows in real time
- Growth KPIs updated (pipeline value, win rate, bookings)
- Synthetic inbox emails generated
- SHA-256 hash-chain audit entries

**Overview page — real-time visible during simulation:**
- 6 KPI tiles: Total Cash / Revenue / Net Profit / Active Projects / Open Needs / Partners & Stock
- Recharts area+line chart: actual cash (orange solid) vs AI forecast (yellow dashed)
- Active projects with progress bars (cyan → amber gradient)
- Live ledger feed with 8-char hash
- Synthetic company inbox (trust-scored emails)

---

## 5. Feature Inventory Table

| Feature | Route / Trigger | How to trigger | Visual payoff | Seconds needed |
|---------|----------------|----------------|---------------|----------------|
| Landing hero + 3D Spline robot | `/` | Load page | Spline robot, gold spotlight glow, particle field | 8 |
| "How it works" 3-step grid | `#how` | Scroll | Orange / Gold / Blue glowing dots + step text | 5 |
| 8-Agent roster | `#agents` | Scroll | List of agents with codes + colour pills | 5 |
| Trust stats callouts | `#trust` | Scroll | 8 / 28 / SHA-256 / 30 days in Sentient font gold | 4 |
| Connected systems grid | `#trust` | Scroll | 8 connector logos: Stripe, Shopify, Odoo, HubSpot, FedEx, AWS, Adyen, TaxJar | 3 |
| CTA → Sign in | CTA button | Click | LoginPage opens | 2 |
| Login form | modal | Enter credentials | App shell loads with AUTOGET command centre | 4 |
| Onboarding Wizard step 1 | modal | Auto-triggered | 5-step progress bar, cyan glow, identity fields | 5 |
| Onboarding KYC step 2 | modal | Next | Live webcam, yaw/motion tracker, bilingual AR/FR overlay, trust gauge | 8 |
| Onboarding Business setup step 3 | modal | Next | 4 coloured business type tiles snap to selection | 4 |
| Onboarding Revenue slider step 4 | modal | Next | Live `$xxx,xxx` updates as slider moves | 3 |
| Onboarding Goals step 5 | modal | Next | Multi-select channels + emerald goal checklist | 4 |
| Link Business panel | slide-in | "Link a Business" | Business cards + colour-coded connector badges | 4 |
| "Run Live Trigger" → pipeline | panel button | Click | "Pipeline triggered! ORD-xxx routed through 8 agents" emerald toast | 4 |
| Overview command centre | `overview` | Nav | 6 KPI tiles + chart + projects + alerts + ledger | 6 |
| Run Simulation Mode | TopHeader / Overview | Button | Mode badge switches to SIMULATION; day counter starts | 3 |
| Auto-play at 15× | TopHeader | Speed 15× + Play | KPIs update live every 800ms, chart grows, ledger scrolls | 10 |
| Simulation day counter / progress | TopHeader strip | — | Pipeline stage: Order Received → Quoted → Manufactured → Invoiced → Paid | 5 |
| Order Intake form | `order-intake` | Nav | Form submit → agent routes it → project created | 5 |
| Growth Engine | `growth` | Nav | Pipeline value, win rate, quoted leads dashboard | 4 |
| Agent Network — architecture | `agent-network` | Nav | 3-level architecture diagram, 8 agent cards with live status dots | 5 |
| Agent Network — bus replay | `agent-network` | Toggle | Animated message replay on network graph at 1.5s/msg | 5 |
| Governance + HITL Approval | `governance` | Nav | Pending approvals queue → Approve/Reject → SHA-256 signature logged | 6 |
| IoT Command Center | `iot` | Nav | Zone map, device list, Simulate Intrusion → alert fires | 5 |
| Payments & Invoices | `payments` | Nav | Invoice list + settle button + TaxGuard output | 4 |
| Decision Explorer | `decisions` | Nav | Audit trace with "Why?" explainability per decision | 4 |
| Scenario Lab: run SCENARIO_A | `demo-lab` | Run button | 16-step execution trace + cash before → after | 5 |
| Scenario Lab: run SCENARIO_C | `demo-lab` | Run button | IBAN fraud blocked, \$8,900 frozen — dramatic visual | 5 |
| Run all 17 attack tests | `demo-lab` | "Run all 17 tests" | Pass/fail matrix + \$\$ loss prevented callout | 6 |
| Ablation evaluation table | `demo-lab` | auto-loads after suite | 3-row comparison: 1 agent vs 8 vs governance off | 4 |
| 3D Voice Guide Avatar | floating | "3D Guide" in header | Spline robot face, voice chat, STT mic, TTS speech | 5 |
| Right Agent Panel | slide-in | Panel button | 8 agent live status badges + pipeline stage + AI budget spend | 4 |
| 3D Workflow View | `workflow-3d` | Nav | Three.js 3D agent workflow visualization | 4 |

---

## 6. ⚠️ Pre-Recording Issues & Flags

| Severity | Location | Issue | Fix before recording |
|----------|----------|-------|---------------------|
| 🔴 BLOCKER | `OverviewPage` | Shows **"IDLE · NO TRIGGERS YET"** badge, all KPI tiles are grey/zero on fresh login | **Must** run simulation for ≥5 days before recording the Overview scene |
| 🔴 BLOCKER | `ScenarioDemoLabPage` | Ablation table only appears after running `POST /api/scenarios/run-all` | Run suite once before recording |
| 🟡 WARN | `LinkBusinessPanel` | "Agent Intake → Canonical JSON Converter" LLM call takes 3–8 s | Mark timestamp; speed-ramp in editing OR skip this sub-feature in the demo |
| 🟡 WARN | Spline 3D avatar | First load takes 2–4 s (1.35 MB scene from `/public/scenes/robot.splinecode`) | Pre-warm by opening Guide panel 10 s before recording Guide scene |
| 🟡 WARN | Onboarding KYC step | Requires a live webcam (no virtual cam workaround) | Use a real face; ensure webcam permission granted before recording |
| 🟡 WARN | `kyc.py` | `datetime.utcnow()` deprecation printed to stderr | Keep dev console closed during recording |
| 🟢 OK | Demo workflows | Fully deterministic synthetic data, run in <1 s each | No wait needed |
| 🟢 OK | 17-test attack suite | Runs synchronously, completes in 1–3 s | Fine for real-time recording |
| 🟢 OK | No placeholder text | All copy is intentional; no lorem ipsum anywhere | No scrubbing needed |
| 🟢 OK | Business seed data | "BIZ-ECOM" pre-seeded with Stripe/Shopify/FedEx, \$50K starting cash | Rename to "Lumina Precision Parts" via `/api/app/profile` PATCH for a credible name |

---

## 7. Recommended Scene Structure (3-minute video)

```
Scene 1  0:00–0:40  Landing page — full scroll + CTA
Scene 2  0:40–1:15  Login + Onboarding wizard (all 5 steps, KYC brief)
Scene 3  1:15–1:50  Overview + Link Business trigger + 30-day simulation at 15×
Scene 4  1:50–2:20  Demo Lab — SCENARIO_A trace + SCENARIO_C fraud block + 17-test suite
Scene 5  2:20–2:45  Agent Network + Governance HITL + Decision Explorer (explainability)
Scene 6  2:45–3:00  Closing — logo, tagline, AUTOCORP hackathon credit
```

---

## 8. Pre-Recording Checklist

```powershell
# 1. Start servers
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
npm --prefix frontend run dev        # http://localhost:5173

# 2. Seed demo data (run once as OWNER)
# → Log in, open LinkBusinessPanel, Run Live Trigger
# → TopHeader: Run Simulation Mode at 15×, let run to Day 10
# → Demo Lab: Run all 17 tests (populates ablation table)

# 3. Recording environment
# Browser: 1920×1080, zoom 100%, clean profile, no bookmarks bar
# Dev tools: closed
# Webcam: connected and permission granted
```
