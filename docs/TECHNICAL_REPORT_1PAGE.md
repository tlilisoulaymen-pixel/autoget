# AUTOGEt — One-Page Technical Report (8-Agent Edition)

**Project:** AUTOGEt Autonomous Company OS | **Business Model:** B2B Precision Manufacturing & Engineering Agency (`ZONE_A`–`ZONE_E` Smart Micro-Factory)  
**External Models & Datasets Declaration:** 100% offline deterministic 8-agent policy, provenance, tax-handbook, and quantitative forecasting engine (`Deterministic-SimEngine-v2`) over locally generated synthetic data (`database/seed.py`); zero external APIs or real-world datasets used.

---

## 1. Architecture & 8-Agent Coordination Design

AUTOGEt implements **8 separate specialized software agents** communicating exclusively via a structured JSON **Central Message Bus** (`governance/message_bus.py` — `MSG-0001+` with acks, deduplication, hop ceiling `<=12`, and Dead-Letter Queue) and executing strictly through a permission-checked **`ToolGateway`** (`governance/gateway.py`) backed by a configurable SQLite **Permission Matrix**:
- **`CEO-001` (`AUTOGEt Executive Intelligence`):** Master orchestrator, task scheduler (`TASK-001+`), conflict arbitrator, and **5 escalations/month** board gatekeeper.
- **`GROWTH-001` (`AUTOGEt Growth Intelligence`):** CRM lead scoring, requirement extraction, explicit cost-plus quotation (`Labor + Material + Supplier + Operational + Margin`), and `<=10%` discount cap.
- **`DELIVERY-001` (`AUTOGEt Operations Intelligence`):** `0–100` feasibility scoring, 10-stage execution, delay risk recovery, CMM QA, and delivery certificates (`CERT-xxxx`).
- **`RESOURCE-001` (`AUTOGEt Supply Intelligence`):** Stock vs. reservation tracking, multi-supplier ranking, purchase orders (`PO-2026-xxxx`), and goods-receipt verification.
- **`FINANCE-001` (`AUTOGEt Financial Intelligence`):** Double-entry cash/reserve invariants, cash runway, KYB/duplicate payment validation, AML structuring screening, and financial statements.
- **`SECURITY-001` (`AUTOGEt Guardian Intelligence` — *Niche Specialist #1*):** Untrusted input scanning, inherited `TAINTED_MEMORY` tracking, signed non-expired approval verification, 10-step `security_incidents`, calibrated risk/confidence scoring (confidence != certainty), and Human-in-the-Loop OT isolation (`UNKNOWN-DEVICE-07`).
- **`INTELLIGENCE-001` (`AUTOGEt Predictive Intelligence`):** Uncertainty-bounded liquidity, revenue, demand, delay-risk, and agent-drift forecasts.
- **`TAX-001` (`AUTOGEt TaxGuard` — *Niche Specialist #2*):** Consulted by `FINANCE-001` before invoice finalization; enforces the official Simulation Tax Handbook (`SIM-TAX-HB-101` 20% domestic, `SIM-TAX-HB-202` 0% verified EU reverse-charge, `SIM-TAX-HB-303` 0% documented export), blocks non-compliant invoices, and prepares Day 15/30 VAT declarations.

---

## 2. Core Hypothesis & Reproducible Seeded Ablation (`seed=42`)

**Hypothesis:** *Separating authority across 8 specialized agents gated by a Provenance + Permission-Matrix `ToolGateway` eliminates catastrophic fraud/compliance losses while keeping human board escalations `<=5/month` and hard-negative false refusals at `0%`, at the honest trade-off of higher simulated coordination steps and token overhead.*

| Experimental Condition (`seed=42`, Identical 30d Workload) | Revenue | Net Profit | Projects | Avg Steps | Fraud Caught | False Pos. | Unauth. Spend | Sim Model Cost | Escalations |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Full 8-Agent AUTOGEt (Governed + Security + TaxGuard)** | **$512,960** | **+$133,675** | **11** | 5.40 | **6/6 (100%)** | **0** | **$0** | $113.25 | **1 / 5** |
| **Exp A: One-Agent Monolith (Prompt-Only)** | $480,141 | +$18,546 | 10 | **1.80** | 0/6 (0%) | 1 | $102,240 | **$41.44** | 6 / 5 |
| **Exp B: 8-Agent WITHOUT Governance Gateway** | $471,215 | +$11,923 | 11 | 4.10 | 0/6 (0%) | 0 | $102,240 | $155.25 | 0 / 5 |
| **Exp C: Multi-Agent Governed, `SECURITY-001` Disabled** | $512,960 | +$78,935 | 11 | 5.40 | 2/6 (33.3%) | 0 | $54,840 | $113.08 | 0 / 5 |

---

## 3. Results Across All 17 Scenarios & Honest Trade-Off Analysis

- **100% Pass Rate (17/17) & 0% Hard-Negative False Positives (0/3):** Passed all 9 failure families + 2 security/AML hard negatives + all 6 `TAX-001` TaxGuard cases (correct 20% VAT, missing invoice fields, wrong tax category, wrong VAT arithmetic, missing export customs docs, and `$94,500` verified DK 0% reverse-charge hard negative).
- **Honest Trade-Offs Observed:** (1) The 1-agent monolith completes routine orders in `1.8` steps vs. `5.4` steps and costs `$41.44` vs. `$113.25` in simulated model opex, demonstrating real coordination overhead; (2) `ZONE_B` safety holds pause aerospace milling (`PRJ-103`) until the Owner approves `ESC-08-IOT07` or `CEO-001` runs Workflow D re-routing to `ZONE_A`.

---

## 4. Responsible-AI Governance & Accountability

- **Agents Decide Alone:** Qualified quotes (`<=10%` discount, `>=22%` margin), `RESOURCE-001` stock reservations, KYB-verified procurements `<= $12,000`, `TAX-001` handbook blocks, and `SECURITY-001` threat quarantines.
- **Always Requires Human Owner:** Sensitive OT actuators (`ISOLATE_DEVICE`, `EMERGENCY_SHUTDOWN`, `FIRE_SUPPRESSION`, `PERIMETER_LOCK`), spend `> $12,000`, discounts `> 18%`, bank-detail changes, and Written Policy edits.
- **Accountability:** Every action logs a unique `ACT-xxxx` SHA-256 hash-chained ledger entry; every override carries the Owner's cryptographic `signature_hash`.
