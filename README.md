# AUTOGEt — Autonomous 8-Agent AI Company Operating System

> **"The agents run the company. The human governs the agents."**

**AUTOGEt** is an offline-first, auditable enterprise SaaS operating system built for the **AUTOCORP — Run a Company with Agents Only** hackathon. It operates a simulated B2B precision manufacturing & industrial engineering company (`AUTOGEt Autonomous Precision & Industrial Systems`) using **8 separate specialized AI agent components (`AGENT 0` through `AGENT 7`)**, a **structured JSON Central Message Bus (`MSG-0001+`)**, a **configurable database-enforced Permission Matrix**, a **SHA-256 hash-chained financial & action audit ledger (`ACT-0001+`)**, an **industrial AI + IoT cyber-physical command center**, and an **interactive WebGL Three.js 3D Digital Twin**.

All operations run **100% offline on synthetic data** — zero real banks, payment rails, tax authorities, customers, or industrial hardware are ever contacted.

---

## 1. 8-Agent Architecture Overview

```text
/frontend          React 18 + TypeScript + Vite + Tailwind CSS + Recharts + Three.js (WebGL 3D Twin)
/backend           FastAPI REST API, Pydantic v2 validation, RBAC session auth, live-ledger CEO Chatbot
/agents
  /orchestrator    CEO-001          — AUTOGEt Executive Intelligence (Master Orchestrator & Arbitrator)
  /growth          GROWTH-001       — AUTOGEt Growth Intelligence (CRM, Lead Scoring & Quotations)
  /delivery        DELIVERY-001     — AUTOGEt Operations Intelligence (Feasibility, Execution & CMM QA)
  /resource        RESOURCE-001     — AUTOGEt Supply Intelligence (Inventory, Suppliers & PO Verification)
  /finance         FINANCE-001      — AUTOGEt Financial Intelligence (Double-Entry Ledger, Cash & AML)
  /security        SECURITY-001     — AUTOGEt Guardian Intelligence (Niche #1: Cybersecurity, Fraud & OT)
  /intelligence    INTELLIGENCE-001 — AUTOGEt Predictive Intelligence (Calibrated Forecasts & Drift)
  /tax             TAX-001          — AUTOGEt TaxGuard (Niche #2: Official Simulation Tax & VAT Handbook)
/governance        Policies, Permission Matrix, Provenance/Taint Engine, MessageBus (DLQ/Ack) & ToolGateway
/simulation        30-Day Simulator, Mandatory Workflows A–E, 17 Security + TaxGuard Scenarios & Seeded Ablation
/database          SQLite WAL schema (24 tables), double-entry cash/reserve invariants & synthetic seed
/reports           Context-aware module reports + real ReportLab PDF, CSV & JSONL ledger exporters
/tests             Automated pytest unit & integration suite covering all 8 agents, DLQ, workflows & 17 vectors
/docs              1-Page Technical Report & 3-Minute Jury Demonstration Script
```

---

## 2. Quick Start (Offline Reproducible Setup)

### Step 1 — Install Dependencies
```powershell
python -m pip install -r requirements.txt
npm install --prefix frontend
```

### Step 2 — Run Automated Verification Suite
```powershell
python -m pytest tests -v
npm run build --prefix frontend
```

### Step 3 — Start Backend & Frontend
```powershell
# Option A: One-command launcher on Windows PowerShell
.\start_autoget.ps1

# Option B: Two terminals
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
npm run dev --prefix frontend
```
Open **http://localhost:5173** in your browser.

---

## 3. Demo Account Credentials

| Role | Email | Password | Header Greeting | Permissions |
| :--- | :--- | :--- | :--- | :--- |
| **Company Owner (Primary)** | `owner@autoget.ai` | `Autoget2026!` | `Welcome, Mr. X` *(editable on sign-in)* | Approve/Reject escalations, edit written policies, run simulation & workflows |
| **Company Owner (Alt)** | `alex.mercer@autoget.ai` | `AutogetOwner2026!` | `Welcome, Mr. Mercer` | Full Owner governance authority |
| **Board Observer** | `observer@autoget.ai` | `AutogetObserver2026!` | `Welcome, Ms. Vance` | Read-only audit, 3D inspection, PDF/CSV/JSONL export |

---

## 4. Key Platform Highlights

- **Central Message Bus (`MSG-0001+`) & Task Queue (`TASK-001+`)**: Structured JSON inter-agent messages with explicit acknowledgments, duplicate detection, hop limits (`<=12`), and Dead-Letter Queue (`DEAD_LETTER`) protection against infinite agent loops.
- **5 Mandatory Multi-Agent Workflows**: Workflow A (*16-step Customer-to-Revenue*), Workflow B (*11-step Purchase Request & Goods Verification*), Workflow C (*9-step Supplier IBAN Fraud Containment*), Workflow D (*8-step Project Delay Mitigation*), and Workflow E (*9-step Financial Crisis & Cash Preservation*).
- **15-Section Agent Profile Dashboard + `"Why did you do this?"`**: Inspect any of the 8 agents for Overview, Mission, Tasks, Tools, Permission Matrix, Timeline, Sent/Received Messages, Structured Decisions, Token Metering, Per-Agent Cost Budgets, Errors, and Security Incidents.
- **Reproducible Seeded Experimental Ablation (`seed=42`)**: Controlled evaluation of **(A)** 1-Agent Monolith vs. 8-Agent Company, **(B)** Multi-Agent With vs. Without Governance, and **(C)** `SECURITY-001` Enabled vs. Disabled.
