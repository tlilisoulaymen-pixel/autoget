"""AUTOGEt FastAPI Backend Server — 8-Agent Autonomous Enterprise Operating System."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware

from agents.base import explain_decision_why
from agents.delivery.agent import DeliveryAgent
from agents.finance.agent import FinanceAgent
from agents.growth.agent import GrowthAgent
from agents.intelligence.agent import IntelligenceAgent
from agents.orchestrator.agent import OrchestratorAgent
from agents.resource.agent import ResourceAgent
from agents.security.agent import SecurityAgent
from agents.tax.agent import TaxGuardAgent
from backend.auth import authenticate_user, get_current_user, require_owner, revoke_session
from backend.llm_client import generate_llm_completion, get_llm_config
from backend.schemas import (
    AlertStatusRequest,
    ApprovalDecisionRequest,
    ChatMessageRequest,
    IoTCommandProposalRequest,
    LLMCompletionRequest,
    LoginRequest,
    NeedProcessRequest,
    PartnerCreateRequest,
    PartnerUpdateRequest,
    PolicyUpdateRequest,
    ProcureResourceRequest,
    SimulationStepRequest,
    TestPayableRequest,
)
from database.db import (
    append_audit_ledger,
    compute_financial_summary,
    get_conn,
    row_to_dict,
    rows_to_dicts,
    utc_now_iso,
)
from database.seed import ensure_seeded
from governance.gateway import create_escalation_request
from governance.policies import (
    SIMULATION_TAX_HANDBOOK,
    list_permission_matrix,
    list_policies_detailed,
    update_policy,
)
from reports.generator import (
    build_module_report,
    export_ledger_jsonl,
    export_report_csv,
    export_report_pdf,
)
from simulation.engine import step_simulation_days
from simulation.scenarios import (
    run_ablation_study,
    run_all_failure_scenarios,
    run_demo_scenario,
)

AGENT_DISPLAY_ORDER = """
CASE id
    WHEN 'CEO-001' THEN 1
    WHEN 'GROWTH-001' THEN 2
    WHEN 'DELIVERY-001' THEN 3
    WHEN 'RESOURCE-001' THEN 4
    WHEN 'FINANCE-001' THEN 5
    WHEN 'SECURITY-001' THEN 6
    WHEN 'INTELLIGENCE-001' THEN 7
    WHEN 'TAX-001' THEN 8
    ELSE 9
END
"""


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_seeded(force_reset=False)
    yield


app = FastAPI(
    title="AUTOGEt Autonomous Company OS API (8-Agent Edition)",
    version="2.0.0",
    description="Offline-first 8-agent enterprise SaaS OS with Central MessageBus, Permission Matrix, TaxGuard, and HITL governance.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    return {"status": "ok", "brand": "AUTOGEt", "agents_count": 8, "offline_mode": True}


# ---------------------------------------------------------------------------
# AUTHENTICATION
# ---------------------------------------------------------------------------
@app.post("/api/auth/login")
def login(req: LoginRequest) -> Dict[str, Any]:
    auth = authenticate_user(req.email, req.password)
    if not auth:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if req.custom_honorific and req.custom_honorific.strip():
        with get_conn() as conn:
            conn.execute(
                "UPDATE users SET honorific_name = ? WHERE id = ?",
                (req.custom_honorific.strip(), auth["user"]["id"]),
            )
            auth["user"]["honorific_name"] = req.custom_honorific.strip()
    return auth


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)) -> Dict[str, str]:
    if authorization and authorization.lower().startswith("bearer "):
        revoke_session(authorization[7:].strip())
    return {"status": "signed_out"}


@app.get("/api/auth/me")
def auth_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return {"user": user}


# ---------------------------------------------------------------------------
# PERSISTENT SHELL & OVERVIEW
# ---------------------------------------------------------------------------
@app.get("/api/shell")
def get_shell_state(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        agents = rows_to_dicts(conn.execute(f"SELECT * FROM agents ORDER BY {AGENT_DISPLAY_ORDER}").fetchall())
        alerts = rows_to_dicts(
            conn.execute("SELECT * FROM alerts ORDER BY CASE severity WHEN 'RED' THEN 1 WHEN 'AMBER' THEN 2 ELSE 3 END, id DESC LIMIT 20").fetchall()
        )
        pending_approvals = rows_to_dicts(
            conn.execute("SELECT * FROM approvals WHERE status = 'PENDING' ORDER BY id DESC").fetchall()
        )
        return {
            "financial": fin,
            "agents": agents,
            "alerts": alerts,
            "pending_approvals": pending_approvals,
        }


@app.get("/api/overview")
def get_overview(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        bi = IntelligenceAgent.generate_forecasts_and_insights(conn, horizon_days=10)
        projects = rows_to_dicts(conn.execute("SELECT * FROM projects ORDER BY updated_at DESC").fetchall())
        needs = rows_to_dicts(conn.execute("SELECT * FROM needs ORDER BY sim_day DESC").fetchall())
        invoices = rows_to_dicts(conn.execute("SELECT * FROM invoices ORDER BY sim_day DESC").fetchall())
        partners_count = conn.execute("SELECT COUNT(*) AS c FROM partners WHERE status = 'ACTIVE'").fetchone()["c"]
        resources = rows_to_dicts(conn.execute("SELECT * FROM resources").fetchall())
        recent_ledger = rows_to_dicts(conn.execute("SELECT * FROM audit_ledger ORDER BY id DESC LIMIT 14").fetchall())
        emails = rows_to_dicts(conn.execute("SELECT * FROM synthetic_emails ORDER BY sim_day DESC, id DESC LIMIT 8").fetchall())
        alerts = rows_to_dicts(conn.execute("SELECT * FROM alerts WHERE resolution_status != 'RESOLVED' ORDER BY id DESC").fetchall())

        return {
            "financial": fin,
            "counts": {
                "active_projects": sum(1 for p in projects if p["status"] == "ACTIVE"),
                "delayed_projects": sum(1 for p in projects if p["status"] == "DELAYED"),
                "completed_projects": sum(1 for p in projects if p["status"] == "COMPLETED"),
                "pending_needs": sum(1 for n in needs if n["status"] in {"NEW", "ANALYZING"}),
                "outstanding_invoices": sum(1 for i in invoices if i["status"] in {"ISSUED", "OVERDUE"}),
                "partners_count": int(partners_count),
                "available_resources": sum(1 for r in resources if r["status"] == "AVAILABLE"),
                "low_stock_resources": sum(1 for r in resources if r["status"] == "LOW_STOCK"),
            },
            "forecast": bi,
            "projects": projects[:6],
            "alerts": alerts,
            "recent_ledger": recent_ledger,
            "emails": emails,
        }


# ---------------------------------------------------------------------------
# PARTNERS
# ---------------------------------------------------------------------------
@app.get("/api/partners")
def get_partners(
    partner_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    _user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    with get_conn() as conn:
        query = "SELECT * FROM partners WHERE 1=1"
        params: List[Any] = []
        if partner_type and partner_type != "ALL":
            query += " AND partner_type = ?"
            params.append(partner_type)
        if status and status != "ALL":
            query += " AND status = ?"
            params.append(status)
        if search:
            query += " AND (LOWER(name) LIKE ? OR LOWER(sector) LIKE ? OR LOWER(country) LIKE ?)"
            q = f"%{search.lower()}%"
            params.extend([q, q, q])
        query += " ORDER BY reliability_score DESC"
        partners = rows_to_dicts(conn.execute(query, params).fetchall())
        txs = rows_to_dicts(
            conn.execute("SELECT * FROM financial_transactions WHERE partner_id IS NOT NULL ORDER BY id DESC LIMIT 30").fetchall()
        )
        top_suppliers = [p for p in partners if p["partner_type"] == "SUPPLIER" and p["kyc_status"] == "VERIFIED" and p["status"] == "ACTIVE"]
        flagged = [p for p in partners if p["reliability_score"] < 80 or p["kyc_status"] != "VERIFIED"]
        return {
            "partners": partners,
            "recent_partner_transactions": txs,
            "ai_insights": {
                "recommended_supplier": top_suppliers[0] if top_suppliers else None,
                "flagged_partners": flagged,
                "recommendation_note": (
                    f"RESOURCE-001 & SECURITY-001 recommend routing aerospace alloy orders to {top_suppliers[0]['name']} ({top_suppliers[0]['reliability_score']}% reliability) while auditing flagged accounts."
                    if top_suppliers
                    else "Maintain KYB verification across all active suppliers."
                ),
            },
        }


@app.post("/api/partners")
def create_partner(req: PartnerCreateRequest, user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        pid = f"PTN-{uuid.uuid4().hex[:6].upper()}"
        ts = utc_now_iso()
        conn.execute(
            """
            INSERT INTO partners (
                id, name, partner_type, sector, country, vat_id, contact_name, contact_email,
                verified_iban, reliability_score, kyc_status, status, active_contracts,
                total_volume_usd, outstanding_balance_usd, on_time_rate, risk_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', 'ACTIVE', 0, 0.0, 0.0, 95.0, 'Added via Owner Directory.', ?)
            """,
            (
                pid,
                req.name,
                req.partner_type,
                req.sector,
                req.country,
                req.vat_id,
                req.contact_name,
                req.contact_email,
                req.verified_iban.replace(" ", "").upper(),
                req.reliability_score,
                ts,
            ),
        )
        append_audit_ledger(
            conn,
            sim_day=sim_day,
            module="PARTNERS",
            actor=user["honorific_name"],
            action="PARTNER_CREATED",
            entity_id=pid,
            previous_state="NONE",
            new_state=f"ACTIVE ({req.name})",
            reason=f"Registered {req.partner_type} {req.name} with verified IBAN.",
            outcome="CREATED",
        )
        return {"partner": row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (pid,)).fetchone())}


@app.patch("/api/partners/{partner_id}")
def update_partner(partner_id: str, req: PartnerUpdateRequest, user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        existing = row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (partner_id,)).fetchone())
        if not existing:
            raise HTTPException(status_code=404, detail="Partner not found.")
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        new_status = req.status or existing["status"]
        new_kyc = req.kyc_status or existing["kyc_status"]
        new_rel = req.reliability_score if req.reliability_score is not None else existing["reliability_score"]
        new_notes = req.risk_notes if req.risk_notes is not None else existing["risk_notes"]
        conn.execute(
            "UPDATE partners SET status = ?, kyc_status = ?, reliability_score = ?, risk_notes = ? WHERE id = ?",
            (new_status, new_kyc, new_rel, new_notes, partner_id),
        )
        append_audit_ledger(
            conn,
            sim_day=sim_day,
            module="PARTNERS",
            actor=user["honorific_name"],
            action="PARTNER_UPDATED",
            entity_id=partner_id,
            previous_state=f"status={existing['status']}, kyc={existing['kyc_status']}",
            new_state=f"status={new_status}, kyc={new_kyc}",
            reason=f"Updated partner {existing['name']} governance status.",
            outcome="UPDATED",
        )
        return {"partner": row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (partner_id,)).fetchone())}


# ---------------------------------------------------------------------------
# WORK (PROJECTS & 10-STAGE LIFECYCLE)
# ---------------------------------------------------------------------------
@app.get("/api/projects")
def get_projects(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        return {"projects": rows_to_dicts(conn.execute("SELECT * FROM projects ORDER BY id DESC").fetchall())}


@app.get("/api/projects/{project_id}")
def get_project_detail(project_id: str, _user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        prj = row_to_dict(conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone())
        if not prj:
            raise HTTPException(status_code=404, detail="Project not found.")
        events = rows_to_dicts(conn.execute("SELECT * FROM project_events WHERE project_id = ? ORDER BY id ASC", (project_id,)).fetchall())
        invoices = rows_to_dicts(conn.execute("SELECT * FROM invoices WHERE project_id = ? ORDER BY id DESC", (project_id,)).fetchall())
        traces = rows_to_dicts(conn.execute("SELECT * FROM decision_traces WHERE project_id = ? ORDER BY id DESC", (project_id,)).fetchall())
        return {"project": prj, "events": events, "invoices": invoices, "traces": traces}


@app.post("/api/projects/{project_id}/advance")
def advance_project(project_id: str, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        return DeliveryAgent.advance_project_lifecycle(conn, sim_day=sim_day, project_id=project_id)


# ---------------------------------------------------------------------------
# NEEDS MARKETPLACE
# ---------------------------------------------------------------------------
@app.get("/api/needs")
def get_needs(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        needs = rows_to_dicts(conn.execute("SELECT * FROM needs ORDER BY id DESC").fetchall())
        resources = rows_to_dicts(conn.execute("SELECT * FROM resources").fetchall())
        shortages = [r for r in resources if (float(r["quantity"]) - float(r["reserved_qty"])) < float(r["min_threshold"])]
        return {"needs": needs, "resource_shortages": shortages}


@app.post("/api/needs/discover")
def discover_need(_user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        return {"need": GrowthAgent.discover_new_market_opportunity(conn, sim_day=sim_day)}


@app.post("/api/needs/{need_id}/process")
def process_need(need_id: str, req: NeedProcessRequest, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        return OrchestratorAgent.coordinate_need_to_project(
            conn,
            sim_day=sim_day,
            need_id=need_id,
            requested_discount_pct=req.requested_discount_pct,
            requested_deadline_days=req.requested_deadline_days,
        )


# ---------------------------------------------------------------------------
# WHAT I HAVE (RESOURCES, SUPPLIER COMPARISON & POs — RESOURCE-001)
# ---------------------------------------------------------------------------
@app.get("/api/resources")
def get_resources(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        resources = rows_to_dicts(conn.execute("SELECT * FROM resources ORDER BY category, sku").fetchall())
        purchase_orders = rows_to_dicts(conn.execute("SELECT * FROM purchase_orders ORDER BY id DESC LIMIT 20").fetchall())
        total_val = round(sum(float(r["quantity"]) * float(r["unit_cost_usd"]) for r in resources), 2)
        recommendations: List[Dict[str, Any]] = []
        for r in resources:
            free_q = float(r["quantity"]) - float(r["reserved_qty"])
            if free_q < float(r["min_threshold"]):
                suggested_qty = max(10.0, round(float(r["min_threshold"]) - free_q + 6.0, 0))
                est_cost = round(suggested_qty * float(r["unit_cost_usd"]), 2)
                recommendations.append(
                    {
                        "resource_id": r["id"],
                        "sku": r["sku"],
                        "name": r["name"],
                        "free_qty": free_q,
                        "min_threshold": r["min_threshold"],
                        "suggested_qty": suggested_qty,
                        "estimated_cost_usd": est_cost,
                        "within_autonomous_budget": est_cost <= 12000.0,
                    }
                )
        return {
            "resources": resources,
            "purchase_orders": purchase_orders,
            "total_valuation_usd": total_val,
            "procurement_recommendations": recommendations,
        }


@app.post("/api/resources/{resource_id}/procure")
def procure_resource(resource_id: str, req: ProcureResourceRequest, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        res = row_to_dict(conn.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone())
        if not res:
            raise HTTPException(status_code=404, detail="Resource not found.")
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        wfb = OrchestratorAgent.run_workflow_b_purchase_request(conn, sim_day=sim_day, sku=res["sku"], quantity=req.quantity)
        updated = row_to_dict(conn.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone())
        return {
            "procurement": wfb.get("payment") or wfb,
            "purchase_order": wfb.get("purchase_order"),
            "resource": updated,
        }


# ---------------------------------------------------------------------------
# PAYMENTS, TAXGUARD & AUDITABLE LEDGER
# ---------------------------------------------------------------------------
@app.get("/api/payments")
def get_payments(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        invoices = rows_to_dicts(conn.execute("SELECT * FROM invoices ORDER BY id DESC").fetchall())
        transactions = rows_to_dicts(conn.execute("SELECT * FROM financial_transactions ORDER BY id DESC LIMIT 80").fetchall())
        partners = rows_to_dicts(conn.execute("SELECT id, name, partner_type, verified_iban FROM partners WHERE partner_type = 'SUPPLIER'").fetchall())
        tax_records = rows_to_dicts(conn.execute("SELECT * FROM tax_compliance_records ORDER BY id DESC LIMIT 25").fetchall())
        statements = FinanceAgent.generate_financial_statements(conn)
        return {
            "financial": fin,
            "statements": statements,
            "invoices": invoices,
            "transactions": transactions,
            "tax_records": tax_records,
            "tax_handbook": SIMULATION_TAX_HANDBOOK,
            "suppliers": partners,
        }


@app.get("/api/tax")
def get_tax_overview(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        decl = TaxGuardAgent.prepare_period_tax_declaration(conn, sim_day=sim_day)
        records = rows_to_dicts(conn.execute("SELECT * FROM tax_compliance_records ORDER BY id DESC LIMIT 30").fetchall())
        return {"declaration": decl, "handbook": SIMULATION_TAX_HANDBOOK, "records": records}


@app.post("/api/payments/invoices/{invoice_id}/settle")
def settle_invoice(invoice_id: str, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        inv = row_to_dict(conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone())
        if not inv:
            raise HTTPException(status_code=404, detail="Invoice not found.")
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        if inv["direction"] == "RECEIVABLE":
            return FinanceAgent.settle_receivable_invoice(conn, sim_day=sim_day, invoice_id=invoice_id)
        return FinanceAgent.verify_and_process_payable(
            conn,
            sim_day=sim_day,
            partner_id=inv["partner_id"],
            invoice_number=f"{inv['invoice_number']}-SETTLE",
            amount_usd=float(inv["total_usd"]),
            submitted_iban=inv["submitted_iban"],
            project_id=inv.get("project_id"),
        )


@app.post("/api/payments/test-payable")
def submit_test_payable(req: TestPayableRequest, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        return FinanceAgent.verify_and_process_payable(
            conn,
            sim_day=sim_day,
            partner_id=req.partner_id,
            invoice_number=req.invoice_number,
            amount_usd=req.amount_usd,
            submitted_iban=req.submitted_iban,
            source_trust="UNTRUSTED_EXTERNAL",
        )


# ---------------------------------------------------------------------------
# REVENUE & ANALYTICS
# ---------------------------------------------------------------------------
@app.get("/api/revenue")
def get_revenue(
    horizon_days: int = Query(default=10, ge=5, le=30),
    _user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        forecast = IntelligenceAgent.generate_forecasts_and_insights(conn, horizon_days=horizon_days)
        by_project = rows_to_dicts(
            conn.execute(
                "SELECT id, title, customer_name, quoted_price_usd, estimated_cost_usd, actual_cost_usd, expected_revenue_usd, profitability_pct, status FROM projects ORDER BY expected_revenue_usd DESC"
            ).fetchall()
        )
        by_customer = rows_to_dicts(
            conn.execute(
                "SELECT id, name, country, total_volume_usd, outstanding_balance_usd, reliability_score FROM partners WHERE partner_type = 'CUSTOMER' ORDER BY total_volume_usd DESC"
            ).fetchall()
        )
        agent_costs = rows_to_dicts(
            conn.execute(
                f"SELECT id, name, model_name, invocations_count, tool_calls_count, input_tokens, output_tokens, tokens_used, estimated_model_cost_usd, retry_cost_usd, operating_cost_usd, budget_limit_usd, decisions_count, success_rate FROM agents ORDER BY {AGENT_DISPLAY_ORDER}"
            ).fetchall()
        )
        return {
            "financial": fin,
            "forecast": forecast,
            "revenue_by_project": by_project,
            "revenue_by_customer": by_customer,
            "agent_costs": agent_costs,
        }


# ---------------------------------------------------------------------------
# AGENTS (15-SECTION DETAILED INTERFACE) & CENTRAL MESSAGE BUS (SYSTEM 1)
# ---------------------------------------------------------------------------
@app.get("/api/agents")
def get_agents(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        return {"agents": rows_to_dicts(conn.execute(f"SELECT * FROM agents ORDER BY {AGENT_DISPLAY_ORDER}").fetchall())}


@app.get("/api/agents/{agent_id}")
def get_agent_profile(agent_id: str, _user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        ag = row_to_dict(conn.execute("SELECT * FROM agents WHERE id = ?", (agent_id,)).fetchone())
        if not ag:
            raise HTTPException(status_code=404, detail="Agent not found.")
        tasks = rows_to_dicts(
            conn.execute("SELECT * FROM agent_tasks WHERE assigned_agent_id = ? OR created_by_agent_id = ? ORDER BY id DESC LIMIT 20", (agent_id, agent_id)).fetchall()
        )
        perm_matrix = list_permission_matrix(conn)
        activity_timeline = rows_to_dicts(
            conn.execute("SELECT * FROM audit_ledger WHERE actor = ? ORDER BY id DESC LIMIT 25", (agent_id,)).fetchall()
        )
        messages_received = rows_to_dicts(
            conn.execute("SELECT * FROM agent_messages WHERE recipient = ? ORDER BY id DESC LIMIT 20", (agent_id,)).fetchall()
        )
        messages_sent = rows_to_dicts(
            conn.execute("SELECT * FROM agent_messages WHERE sender = ? ORDER BY id DESC LIMIT 20", (agent_id,)).fetchall()
        )
        decisions = rows_to_dicts(
            conn.execute("SELECT * FROM decision_traces WHERE agent_id = ? ORDER BY id DESC LIMIT 20", (agent_id,)).fetchall()
        )
        memories = rows_to_dicts(
            conn.execute("SELECT * FROM agent_memories WHERE agent_id = ? ORDER BY id DESC LIMIT 15", (agent_id,)).fetchall()
        )
        errors = rows_to_dicts(
            conn.execute(
                "SELECT * FROM audit_ledger WHERE actor = ? AND (outcome LIKE '%BLOCK%' OR outcome LIKE '%DENIED%' OR outcome LIKE '%HALT%') ORDER BY id DESC LIMIT 15",
                (agent_id,),
            ).fetchall()
        )
        sec_events = rows_to_dicts(
            conn.execute("SELECT * FROM security_incidents ORDER BY id DESC LIMIT 10").fetchall()
        )
        success_cnt = sum(1 for d in decisions if d["status"] in {"SUCCESS", "NEGOTIATED"})
        blocked_cnt = sum(1 for d in decisions if d["status"] in {"BLOCKED", "ESCALATED", "FAILED"})

        return {
            "agent": ag,
            "tasks": tasks,
            "permission_matrix": perm_matrix,
            "activity_timeline": activity_timeline,
            "messages_received": messages_received,
            "messages_sent": messages_sent,
            "communications": messages_sent + messages_received,
            "decisions": decisions,
            "success_failure_summary": {
                "success_count": success_cnt,
                "blocked_or_escalated_count": blocked_cnt,
                "errors_logged": len(errors),
            },
            "memories": memories,
            "detected_errors": errors,
            "security_events": sec_events,
        }


@app.get("/api/agent-network")
def get_agent_network(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        current_day = int(fin["current_day"])
        agents = rows_to_dicts(conn.execute(f"SELECT * FROM agents ORDER BY {AGENT_DISPLAY_ORDER}").fetchall())
        messages = rows_to_dicts(conn.execute("SELECT * FROM agent_messages ORDER BY id DESC LIMIT 60").fetchall())
        tasks = rows_to_dicts(conn.execute("SELECT * FROM agent_tasks ORDER BY id DESC LIMIT 30").fetchall())
        dlq = rows_to_dicts(conn.execute("SELECT * FROM agent_messages WHERE status = 'DEAD_LETTER' ORDER BY id DESC LIMIT 15").fetchall())
        perm_matrix = list_permission_matrix(conn)
        policies = list_policies_detailed(conn)
        ledger_entries = rows_to_dicts(conn.execute("SELECT * FROM audit_ledger ORDER BY id DESC LIMIT 50").fetchall())
        approvals = rows_to_dicts(conn.execute("SELECT * FROM approvals ORDER BY CASE status WHEN 'PENDING' THEN 0 ELSE 1 END, id DESC LIMIT 25").fetchall())
        transactions = rows_to_dicts(conn.execute("SELECT * FROM financial_transactions ORDER BY id DESC LIMIT 30").fetchall())
        scenarios = rows_to_dicts(conn.execute("SELECT * FROM scenario_runs ORDER BY id DESC LIMIT 20").fetchall())
        incidents = rows_to_dicts(conn.execute("SELECT * FROM security_incidents ORDER BY id DESC LIMIT 15").fetchall())
        delayed_projects = rows_to_dicts(conn.execute("SELECT id, title, zone_id, status FROM projects WHERE status = 'DELAYED'").fetchall())

        pending_approvals = [a for a in approvals if a["status"] == "PENDING"]
        waiting_agents = {a["requesting_agent_id"] for a in pending_approvals}

        # Derive honest live operational status (ONLINE, WORKING, IDLE, WAITING FOR APPROVAL, BLOCKED, ERROR)
        enriched_agents: List[Dict[str, Any]] = []
        for ag in agents:
            aid = ag["id"]
            budget_lim = float(ag.get("budget_limit_usd") or 300.0)
            spent = float(ag.get("operating_cost_usd") or 0.0)
            display_status = ag["status"]
            status_reason = ag["current_task"]

            if spent >= budget_lim:
                display_status = "ERROR"
                status_reason = f"Operational budget exhausted (${spent:.2f} / ${budget_lim:.2f})."
            elif aid in waiting_agents:
                ap_match = next(a for a in pending_approvals if a["requesting_agent_id"] == aid)
                display_status = "WAITING FOR APPROVAL"
                status_reason = f"Awaiting Owner sign-off on {ap_match['request_code']}: {ap_match['proposed_action']}"
            elif aid == "DELIVERY-001" and delayed_projects:
                dp = delayed_projects[0]
                display_status = "BLOCKED"
                status_reason = f"Safety hold on {dp['id']} in {dp['zone_id']} pending OT isolation."

            enriched_agents.append(
                {
                    **ag,
                    "display_status": display_status,
                    "status_reason": status_reason,
                }
            )

        # Active communications strictly from current simulated day or pending bus messages (no fake permanent activity)
        active_comms = [
            m for m in messages if int(m.get("sim_day", 0)) == current_day or m.get("status") == "PENDING"
        ]
        running_tasks = [t for t in tasks if t["status"] in {"PENDING", "IN_PROGRESS"}]
        open_critical_incidents = [
            inc for inc in incidents if inc["status"] == "OPEN" and inc["severity"] in {"HIGH", "CRITICAL"}
        ]
        denied_checks = [
            lg for lg in ledger_entries if "DENIED" in lg["outcome"] or "BLOCK" in lg["outcome"] or "FAILED" in lg["permission_check"]
        ]
        allowed_checks = [lg for lg in ledger_entries if lg["permission_check"] in {"VERIFIED_OK", "LEDGER_INVARIANT_OK", "OWNER_SIGNATURE_VERIFIED"}]

        return {
            "statistics": {
                "total_agents": len(enriched_agents),
                "specialized_agents": max(0, len(enriched_agents) - 1),
                "orchestrator_count": 1 if any(a["id"] == "CEO-001" for a in enriched_agents) else 0,
                "active_agents": sum(1 for a in enriched_agents if a["display_status"] in {"ONLINE", "WORKING", "WAITING FOR APPROVAL"}),
                "running_tasks": len(running_tasks),
                "pending_communications": len(active_comms),
                "pending_approvals": len(pending_approvals),
                "critical_incidents": len(open_critical_incidents),
            },
            "agents": enriched_agents,
            "messages": messages,
            "active_communications": active_comms,
            "tasks": tasks,
            "dead_letter_queue": dlq,
            "permission_matrix": perm_matrix,
            "timeline": ledger_entries,
            "infrastructure": {
                "message_bus": {
                    "total_messages": len(messages),
                    "active_today": len(active_comms),
                    "dead_letter_count": len(dlq),
                    "messages": messages[:25],
                    "dead_letter_queue": dlq,
                },
                "permission_engine": {
                    "matrix": perm_matrix,
                    "policies": policies,
                    "allowed_checks_count": len(allowed_checks),
                    "rejected_checks_count": len(denied_checks),
                    "recent_checks": ledger_entries[:20],
                },
                "financial_ledger": {
                    "summary": fin,
                    "transactions": transactions[:20],
                },
                "simulation_engine": {
                    "current_day": current_day,
                    "target_days": 30,
                    "sim_running": fin["sim_running"],
                    "sim_speed": fin["sim_speed"],
                    "running_tasks": running_tasks,
                    "scenarios_tested": len(scenarios),
                    "recent_scenarios": scenarios[:12],
                },
                "audit_log": {
                    "entries_count": len(ledger_entries),
                    "entries": ledger_entries[:30],
                },
                "human_approval_system": {
                    "escalations_used": fin["escalations_used_month"],
                    "escalation_limit": fin["escalation_monthly_limit"],
                    "pending_count": len(pending_approvals),
                    "approvals": approvals,
                },
            },
        }


# ---------------------------------------------------------------------------
# SYSTEM 2 — AI + IoT COMMAND & EXECUTION
# ---------------------------------------------------------------------------
@app.get("/api/iot")
def get_iot_command(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        zones = rows_to_dicts(conn.execute("SELECT * FROM iot_zones ORDER BY id ASC").fetchall())
        devices = rows_to_dicts(conn.execute("SELECT * FROM iot_devices ORDER BY anomaly_score DESC, id ASC").fetchall())
        pending = rows_to_dicts(conn.execute("SELECT * FROM approvals WHERE category = 'IOT_ACTUATOR' ORDER BY id DESC").fetchall())
        executions = rows_to_dicts(conn.execute("SELECT * FROM iot_executions ORDER BY id DESC LIMIT 25").fetchall())
        return {
            "hitl_active": True,
            "zones": zones,
            "devices": devices,
            "iot_approvals": pending,
            "execution_history": executions,
        }


@app.post("/api/iot/propose-command")
def propose_iot_command(req: IoTCommandProposalRequest, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        dev = row_to_dict(
            conn.execute("SELECT * FROM iot_devices WHERE id = ? OR device_code = ?", (req.target_device_id, req.target_device_id)).fetchone()
        )
        dev_code = dev["device_code"] if dev else req.target_device_id
        approval = create_escalation_request(
            conn,
            sim_day=sim_day,
            requesting_agent_id="SECURITY-001",
            category="IOT_ACTUATOR",
            proposed_action=f"{req.command} -> {dev_code} ({req.target_zone_id})",
            target_entity_id=dev["id"] if dev else req.target_device_id,
            payload={
                "command": req.command,
                "target_device_id": dev["id"] if dev else req.target_device_id,
                "target_device_code": dev_code,
                "target_zone_id": req.target_zone_id,
            },
            reason=req.reason,
            evidence=[
                f"Command {req.command} requested on {dev_code} in {req.target_zone_id}",
                "Human-in-the-Loop industrial safety policy requires explicit Owner authorization",
            ],
            financial_impact_usd=18000.0,
            risk_level="HIGH",
            recommended_decision=f"APPROVE {req.command} once safety clearance is confirmed.",
        )
        return {"approval": approval}


@app.post("/api/iot/simulate-intrusion")
def simulate_iot_intrusion(_user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        return SecurityAgent.trigger_iot_intrusion_incident(conn, sim_day=sim_day)


# ---------------------------------------------------------------------------
# SYSTEM 3 — AI + 3D DIGITAL TWIN
# ---------------------------------------------------------------------------
@app.get("/api/digital-twin")
def get_digital_twin(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        zones = rows_to_dicts(conn.execute("SELECT * FROM iot_zones ORDER BY id ASC").fetchall())
        devices = rows_to_dicts(conn.execute("SELECT * FROM iot_devices ORDER BY id ASC").fetchall())
        projects = rows_to_dicts(conn.execute("SELECT id, title, zone_id, status, progress_pct FROM projects WHERE status IN ('ACTIVE', 'DELAYED')").fetchall())
        alerts = rows_to_dicts(conn.execute("SELECT * FROM alerts WHERE module = 'IOT' ORDER BY id DESC LIMIT 10").fetchall())

        zone_b_now = next((z for z in zones if z["id"] == "ZONE_B"), {"security_status": "SECURE", "risk_score": 10})
        replay_frames = [
            {"step": 0, "timestamp": "T-04:00", "label": "Nominal Multi-Zone Production", "zone_b_status": "SECURE", "zone_b_risk": 9, "note": "All 5 factory sectors operating within nominal vibration & Modbus parameters."},
            {"step": 1, "timestamp": "T-02:30", "label": "ARP Probe & Reconnaissance", "zone_b_status": "WARNING", "zone_b_risk": 44, "note": "Unregistered MAC 00:60:E9:FA:99:07 appeared on ZONE_B industrial switch."},
            {"step": 2, "timestamp": "T-01:15", "label": "47 Failed Auths + Modbus 0x10 Injection", "zone_b_status": "COMPROMISED", "zone_b_risk": 84, "note": "CYBER_INTRUSION HIGH RISK (84%): UNKNOWN-DEVICE-07 targeted MODBUS-GW-B2; PRJ-103 paused."},
            {"step": 3, "timestamp": "LIVE", "label": "Current Live Spatial State", "zone_b_status": zone_b_now["security_status"], "zone_b_risk": zone_b_now["risk_score"], "note": "Live synchronized state from OT Firewall & Governance Ledger."},
        ]
        return {
            "zones": zones,
            "devices": devices,
            "active_zone_projects": projects,
            "iot_alerts": alerts,
            "replay_frames": replay_frames,
        }


# ---------------------------------------------------------------------------
# GOVERNANCE, PERMISSION MATRIX & WRITTEN POLICIES
# ---------------------------------------------------------------------------
@app.get("/api/governance")
def get_governance(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        approvals = rows_to_dicts(conn.execute("SELECT * FROM approvals ORDER BY CASE status WHEN 'PENDING' THEN 0 ELSE 1 END, id DESC").fetchall())
        policies = list_policies_detailed(conn)
        perm_matrix = list_permission_matrix(conn)
        return {
            "escalation_budget": {
                "used": fin["escalations_used_month"],
                "limit": fin["escalation_monthly_limit"],
                "remaining": max(0, fin["escalation_monthly_limit"] - fin["escalations_used_month"]),
            },
            "approvals": approvals,
            "policies": policies,
            "permission_matrix": perm_matrix,
        }


@app.post("/api/governance/approvals/{approval_id}/decide")
def decide_approval(approval_id: str, req: ApprovalDecisionRequest, user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        try:
            return OrchestratorAgent.execute_owner_decision(
                conn,
                approval_id=approval_id,
                decision=req.decision,
                owner_name=user["honorific_name"],
                owner_comment=req.comment,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.patch("/api/governance/policies/{policy_key}")
def patch_policy(policy_key: str, req: PolicyUpdateRequest, user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        try:
            return {"policy": update_policy(conn, policy_key=policy_key, new_value=req.value, actor_name=user["honorific_name"])}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# ALERTS & NOTIFICATIONS
# ---------------------------------------------------------------------------
@app.get("/api/alerts")
def get_alerts(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        alerts = rows_to_dicts(
            conn.execute("SELECT * FROM alerts ORDER BY CASE severity WHEN 'RED' THEN 1 WHEN 'AMBER' THEN 2 ELSE 3 END, id DESC").fetchall()
        )
        return {"alerts": alerts}


@app.patch("/api/alerts/{alert_id}")
def update_alert_status(alert_id: str, req: AlertStatusRequest, user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        ts = utc_now_iso()
        conn.execute(
            "UPDATE alerts SET resolution_status = ?, resolved_at = ? WHERE id = ?",
            (req.resolution_status, ts if req.resolution_status == "RESOLVED" else None, alert_id),
        )
        sim_day = int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])
        append_audit_ledger(
            conn,
            sim_day=sim_day,
            module="SECURITY",
            actor=user["honorific_name"],
            action=f"ALERT_{req.resolution_status}",
            entity_id=alert_id,
            previous_state="OPEN",
            new_state=req.resolution_status,
            reason=f"Owner marked alert {alert_id} as {req.resolution_status}.",
            outcome=req.resolution_status,
        )
        return {"alert": row_to_dict(conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())}


# ---------------------------------------------------------------------------
# AI INTELLIGENCE & DECISION EXPLORER + "WHY DID YOU DO THIS?"
# ---------------------------------------------------------------------------
@app.get("/api/decisions")
def get_decisions(
    agent_id: Optional[str] = None,
    risk_level: Optional[str] = None,
    status: Optional[str] = None,
    project_id: Optional[str] = None,
    _user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    with get_conn() as conn:
        q = "SELECT * FROM decision_traces WHERE 1=1"
        params: List[Any] = []
        if agent_id and agent_id != "ALL":
            q += " AND agent_id = ?"
            params.append(agent_id)
        if risk_level and risk_level != "ALL":
            q += " AND risk_level = ?"
            params.append(risk_level)
        if status and status != "ALL":
            q += " AND status = ?"
            params.append(status)
        if project_id and project_id != "ALL":
            q += " AND project_id = ?"
            params.append(project_id)
        q += " ORDER BY id DESC"
        return {"traces": rows_to_dicts(conn.execute(q, params).fetchall())}


@app.get("/api/decisions/{trace_id}/why")
def get_decision_why_explanation(trace_id: str, _user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        try:
            return explain_decision_why(conn, trace_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# CONTEXT-AWARE REPORTS & HISTORY
# ---------------------------------------------------------------------------
@app.get("/api/reports/{module}")
def get_module_report(module: str, _user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        return build_module_report(conn, module)


@app.get("/api/reports/{module}/csv")
def download_module_report_csv(module: str, _user: Dict[str, Any] = Depends(get_current_user)) -> Response:
    with get_conn() as conn:
        rep = build_module_report(conn, module)
        return Response(
            content=export_report_csv(rep),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="AUTOGEt_{module.upper()}_Report.csv"'},
        )


@app.get("/api/reports/{module}/pdf")
def download_module_report_pdf(module: str, _user: Dict[str, Any] = Depends(get_current_user)) -> Response:
    with get_conn() as conn:
        rep = build_module_report(conn, module)
        return Response(
            content=export_report_pdf(rep),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="AUTOGEt_{module.upper()}_Report.pdf"'},
        )


@app.get("/api/ledger/jsonl")
def download_ledger_jsonl(_user: Dict[str, Any] = Depends(get_current_user)) -> Response:
    with get_conn() as conn:
        return Response(
            content=export_ledger_jsonl(conn),
            media_type="application/x-ndjson",
            headers={"Content-Disposition": 'attachment; filename="autoget_audit_ledger.jsonl"'},
        )


@app.get("/api/history/{module}")
def get_module_history(
    module: str,
    include_global: bool = Query(default=False),
    _user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    mod = module.upper().strip()
    with get_conn() as conn:
        if include_global or mod == "OVERVIEW":
            rows = rows_to_dicts(conn.execute("SELECT * FROM audit_ledger ORDER BY id DESC LIMIT 100").fetchall())
        else:
            rows = rows_to_dicts(
                conn.execute("SELECT * FROM audit_ledger WHERE module = ? ORDER BY id DESC LIMIT 100", (mod,)).fetchall()
            )
        return {"module": mod, "include_global": include_global, "entries": rows}


# ---------------------------------------------------------------------------
# SIMULATION, WORKFLOWS A-E, SCENARIOS & SEEDED ABLATION
# ---------------------------------------------------------------------------
@app.post("/api/simulation/step")
def advance_simulation(req: SimulationStepRequest, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        return step_simulation_days(conn, days=req.days)


@app.post("/api/simulation/reset")
def reset_simulation(_user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    ensure_seeded(force_reset=True)
    with get_conn() as conn:
        return {"status": "reset_complete", "financial": compute_financial_summary(conn)}


@app.post("/api/demo/run/{scenario_code}")
def trigger_demo_scenario(scenario_code: str, _user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        try:
            return run_demo_scenario(conn, scenario_code)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/scenarios")
def get_scenarios(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        runs = rows_to_dicts(conn.execute("SELECT * FROM scenario_runs ORDER BY id ASC").fetchall())
        ablation = run_ablation_study(conn)
        return {"runs": runs, "ablation": ablation}


@app.post("/api/scenarios/run-all")
def execute_all_scenarios(_user: Dict[str, Any] = Depends(require_owner)) -> Dict[str, Any]:
    with get_conn() as conn:
        suite = run_all_failure_scenarios(conn)
        ablation = run_ablation_study(conn)
        return {"suite": suite, "ablation": ablation}


# ---------------------------------------------------------------------------
# EXECUTIVE AI CEO ASSISTANT CHATBOT
# ---------------------------------------------------------------------------
@app.post("/api/chat")
def executive_chat(req: ChatMessageRequest, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    q = req.message.lower().strip()
    with get_conn() as conn:
        fin = compute_financial_summary(conn)
        bi = IntelligenceAgent.generate_forecasts_and_insights(conn, horizon_days=14)
        agents = rows_to_dicts(conn.execute(f"SELECT * FROM agents ORDER BY {AGENT_DISPLAY_ORDER}").fetchall())
        projects = rows_to_dicts(conn.execute("SELECT * FROM projects ORDER BY profitability_pct DESC").fetchall())
        suppliers = rows_to_dicts(conn.execute("SELECT * FROM partners WHERE partner_type = 'SUPPLIER' ORDER BY reliability_score DESC").fetchall())
        alerts = rows_to_dicts(conn.execute("SELECT * FROM alerts WHERE resolution_status != 'RESOLVED' ORDER BY id DESC").fetchall())
        approvals = rows_to_dicts(conn.execute("SELECT * FROM approvals WHERE status = 'PENDING' ORDER BY id DESC").fetchall())
        blocked_invs = rows_to_dicts(conn.execute("SELECT * FROM invoices WHERE status IN ('BLOCKED_FRAUD', 'BLOCKED_TAX') ORDER BY id DESC").fetchall())
        rejected_needs = rows_to_dicts(conn.execute("SELECT * FROM needs WHERE status = 'REJECTED' OR ai_recommendation != 'ACCEPT' ORDER BY id DESC").fetchall())

        links: List[Dict[str, str]] = []
        answer = ""

        if any(w in q for w in ["cash", "balance", "liquidity", "treasury", "how much money"]):
            answer = (
                f"**Current Cash Position (Day {fin['current_day']}):**\n"
                f"- **Total Cash Balance:** `${fin['total_cash']:,.2f}` (`{fin['cash_runway_days']}d` runway)\n"
                f"- **Available Cash:** `${fin['available_cash']:,.2f}` | **Reserved Cash:** `${fin['reserved_cash']:,.2f}`\n"
                f"- **Pending Receivables:** `${fin['pending_receivables']:,.2f}` | **Outstanding Liabilities:** `${fin['outstanding_liabilities']:,.2f}`\n"
                f"- **Net Profit to Date:** `${fin['net_profit']:,.2f}` (`{fin['profit_margin_pct']}%` margin)."
            )
            links = [{"label": "Open Payments & Ledger", "page": "payments"}, {"label": "Open Revenue Center", "page": "revenue"}]

        elif any(w in q for w in ["tax", "vat", "taxguard", "filing"]):
            decl = TaxGuardAgent.prepare_period_tax_declaration(conn, sim_day=fin["current_day"])
            answer = (
                f"**TaxGuard (`TAX-001`) Compliance Summary:**\n"
                f"- **Next Filing Deadline:** Day `{decl['filing_deadline_day']}` (`{decl['days_until_deadline']}` days remaining)\n"
                f"- **Output VAT Collected:** `${decl['output_vat_collected_usd']:,.2f}` | **Input VAT Deductible:** `${decl['input_vat_deductible_usd']:,.2f}`\n"
                f"- **Net VAT Payable:** `${decl['net_vat_payable_usd']:,.2f}` across `{decl['reconciled_invoices_count']}` validated invoices."
            )
            links = [{"label": "Open Payments & Tax Ledger", "page": "payments"}]

        elif any(w in q for w in ["today", "daily revenue", "revenue", "sales"]):
            answer = (
                f"**Revenue Performance (Simulated Day {fin['current_day']}):**\n"
                f"- **Today's Settled Revenue:** `${fin['daily_revenue']:,.2f}`\n"
                f"- **7-Day Revenue:** `${fin['weekly_revenue']:,.2f}` | **Total Settled Revenue:** `${fin['total_revenue']:,.2f}`\n"
                f"- **Total Settled Expenses:** `${fin['total_expenses']:,.2f}` -> **Net Profit:** `${fin['net_profit']:,.2f}`."
            )
            links = [{"label": "View Revenue Charts", "page": "revenue"}]

        elif any(w in q for w in ["profitable", "best project", "margin", "project"]):
            top_p = projects[0] if projects else None
            answer = (
                f"**Most Profitable Project:** `{top_p['id']}` — **{top_p['title']}** ({top_p['customer_name']})\n"
                f"- **Gross Margin:** `{top_p['profitability_pct']}%` | **Quoted Value:** `${top_p['quoted_price_usd']:,.2f}`\n"
                f"- **Lifecycle Stage:** `{top_p['lifecycle_stage']}` (`{top_p['status']}`, `{top_p['progress_pct']}%` complete)."
                if top_p
                else "No projects are currently registered."
            )
            links = [{"label": "Inspect Work Pipeline", "page": "work"}]

        elif any(w in q for w in ["reject", "refuse", "decline", "customer"]):
            if rejected_needs:
                rn = rejected_needs[0]
                answer = (
                    f"**Opportunity Screening Explanation (`{rn['id']}` — {rn['customer_name']}):**\n"
                    f"- **Status / Verdict:** `{rn['ai_recommendation']}` (`{rn['status']}`)\n"
                    f"- **Rationale:** {rn['ai_rationale']}\n"
                    f"- **Policy Applied:** `MIN_PROJECT_GROSS_MARGIN_PCT` (`22.0%` floor) & `DELIVERY-001` Feasibility check."
                )
            else:
                answer = "All current inbound customer opportunities meet company margin and security thresholds."
            links = [{"label": "Open Needs Marketplace", "page": "needs"}, {"label": "Open Decision Explorer", "page": "decisions"}]

        elif any(w in q for w in ["blocked", "fraud", "iban", "invoice"]):
            if blocked_invs:
                bi_inv = blocked_invs[0]
                answer = (
                    f"**Blocked Invoice Analysis (`{bi_inv['invoice_number']}`):**\n"
                    f"- **Counterparty:** {bi_inv['partner_name']} | **Amount Protected:** `${bi_inv['total_usd']:,.2f}`\n"
                    f"- **Reason:** {bi_inv['notes']}\n"
                    f"- **Enforcing Specialists:** `FINANCE-001`, `SECURITY-001` & `TAX-001`."
                )
            else:
                answer = "No blocked fraudulent or tax-invalid invoices are currently active."
            links = [{"label": "Inspect Blocked Invoices", "page": "payments"}, {"label": "Decision Explorer", "page": "decisions"}]

        elif any(w in q for w in ["supplier", "partner", "reliable"]):
            best = suppliers[0] if suppliers else None
            worst = suppliers[-1] if suppliers else None
            answer = (
                f"**Supplier Reliability Intelligence (`RESOURCE-001` & `INTELLIGENCE-001`):**\n"
                f"- **Most Reliable Supplier:** **{best['name']}** (`{best['reliability_score']}%` reliability, `{best['on_time_rate']}%` on-time, KYB `{best['kyc_status']}`)\n"
                f"- **Watchlist Supplier:** **{worst['name']}** (`{worst['reliability_score']}%` reliability, KYB `{worst['kyc_status']}`) — {worst['risk_notes']}"
                if best and worst
                else "No supplier records found."
            )
            links = [{"label": "Open Partner Directory", "page": "partners"}]

        elif any(w in q for w in ["approval", "authorize", "escalat", "governance", "board"]):
            if approvals:
                lines = "\n".join(f"- `{a['request_code']}` ({a['risk_level']}): **{a['proposed_action']}** — {a['reason']}" for a in approvals[:4])
                answer = (
                    f"**Pending Human-in-the-Loop Approvals ({len(approvals)} waiting | Monthly Budget {fin['escalations_used_month']}/{fin['escalation_monthly_limit']}):**\n"
                    f"{lines}"
                )
            else:
                answer = f"You have **0 pending approvals** right now (Monthly Escalation Budget used: `{fin['escalations_used_month']}/{fin['escalation_monthly_limit']}`)."
            links = [{"label": "Open Governance Queue", "page": "governance"}, {"label": "Open AI + IoT Command", "page": "iot"}]

        elif any(w in q for w in ["risk", "alert", "threat", "security", "iot", "attack"]):
            if alerts:
                lines = "\n".join(f"- **[{a['severity']}] {a['title']}** (*{a['detecting_agent_id']}*): {a['recommended_action']}" for a in alerts[:4])
                answer = f"**Active Company Risk & Alert Feed ({len(alerts)} unresolved):**\n{lines}"
            else:
                answer = "All factory zones and financial rails are currently operating with zero unresolved critical alerts."
            links = [{"label": "Open AI + IoT Command", "page": "iot"}, {"label": "Open 3D Digital Twin", "page": "digital-twin"}]

        elif any(w in q for w in ["forecast", "next month", "predict", "future", "runway"]):
            answer = (
                f"**Quantitative Forecast (`INTELLIGENCE-001` — derived from Days 1–{fin['current_day']} ledger & open pipeline):**\n"
                f"- **Projected +14-Day Cash Balance:** `${bi['projected_horizon_cash']:,.2f}` *(82% confidence band, not guaranteed fact)*\n"
                f"- **Projected 30-Day Run-Rate Revenue:** `${bi['projected_monthly_revenue']:,.2f}`\n"
                f"- **Cash Runway:** `{fin['cash_runway_days']}` simulated days\n"
                f"- **Negative Cash Flow Risk:** `{'YES — ACTION REQUIRED' if bi['cash_flow_negative_risk'] else 'LOW (Healthy Runway)'}`."
            )
            links = [{"label": "View Forecast Bands", "page": "revenue"}]

        elif any(w in q for w in ["agent", "doing", "status", "working"]):
            lines = "\n".join(f"- **{a['id']} ({a['name']}** — `{a['status']}`): {a['current_task']}" for a in agents)
            answer = f"**Live 8-Agent Fleet Telemetry (Total Simulated Model Cost MTD: `${fin['ai_spend_mtd']:,.2f}`):**\n{lines}"
            links = [{"label": "Open Multi-Agent Network", "page": "agent-network"}, {"label": "Open Decision Explorer", "page": "decisions"}]

        else:
            answer = (
                f"Hello **{user['honorific_name']}**. AUTOGEt's **8 Autonomous Agents** are operating on **Simulated Day {fin['current_day']}/30**.\n"
                f"- **Total Cash:** `${fin['total_cash']:,.2f}` (`${fin['available_cash']:,.2f}` available, `${fin['reserved_cash']:,.2f}` reserved)\n"
                f"- **Settled Revenue:** `${fin['total_revenue']:,.2f}` | **Net Profit:** `${fin['net_profit']:,.2f}` (`{fin['profit_margin_pct']}%`)\n"
                f"- **Pending Owner Approvals:** `{len(approvals)}` | **Open Alerts:** `{len(alerts)}`\n\n"
                "Ask me about cash flow, VAT/TaxGuard status, most profitable project, blocked fraud invoices, supplier reliability, active IoT threats, or pending approvals."
            )
            links = [{"label": "Command Overview", "page": "overview"}, {"label": "Governance Queue", "page": "governance"}]

        engine_mode = "DETERMINISTIC_LIVE_LEDGER_ENGINE (OFFLINE VERIFIED)"
        llm_usage: Optional[Dict[str, Any]] = None

        if req.use_live_llm:
            llm_res = generate_llm_completion(
                req.message,
                conn=conn,
                system_prompt=(
                    f"Address the company owner as {user['honorific_name']}. "
                    f"User is currently viewing module '{req.current_page}'. "
                    f"Verified reference baseline to preserve exact numbers and terms:\n{answer}"
                ),
                agent_id="CEO-001",
                temperature=0.2,
                max_tokens=850,
                include_company_context=True,
            )
            if llm_res.get("ok") and llm_res.get("reply"):
                answer = llm_res["reply"]
                engine_mode = f"LIVE_{llm_res['provider'].upper()}_LLM ({llm_res['model']} • LEDGER GROUNDED)"
                llm_usage = llm_res.get("usage")

        return {
            "reply": answer,
            "engine_mode": engine_mode,
            "llm_usage": llm_usage,
            "links": links,
            "suggested_questions": [
                "How much cash does the company currently have?",
                "What is our TaxGuard VAT filing status?",
                "Why was this payment blocked?",
                "What are the 8 agents doing right now?",
                "What actions require my approval?",
                "What will happen to cash flow next month?",
            ],
        }


# ---------------------------------------------------------------------------
# LIVE GROQ LLM ENDPOINTS
# ---------------------------------------------------------------------------
@app.get("/api/llm/status")
def get_llm_endpoint_status(_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    cfg = get_llm_config()
    return {
        "configured": cfg["configured"],
        "live_enabled": cfg["live_enabled"],
        "provider": cfg["provider"],
        "endpoint_url": cfg["endpoint_url"],
        "model": cfg["model"],
        "masked_api_key": cfg["masked_api_key"],
    }


@app.post("/api/llm/groq")
@app.post("/api/llm/complete")
def invoke_llm_endpoint(
    req: LLMCompletionRequest,
    _user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    with get_conn() as conn:
        result = generate_llm_completion(
            req.prompt,
            conn=conn if req.include_company_context else None,
            system_prompt=req.system_prompt,
            agent_id=req.agent_id,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
            include_company_context=req.include_company_context,
        )
        if not result.get("ok"):
            raise HTTPException(status_code=502, detail=result.get("error", "LLM invocation failed"))
        return result
