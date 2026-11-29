"""30-Day Autonomous Company Simulation Engine for AUTOGEt (8-Agent Edition)."""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any, Dict, List

from agents.delivery.agent import DeliveryAgent
from agents.finance.agent import FinanceAgent
from agents.growth.agent import GrowthAgent
from agents.intelligence.agent import IntelligenceAgent
from agents.orchestrator.agent import OrchestratorAgent
from agents.tax.agent import TaxGuardAgent
from database.db import compute_financial_summary, record_financial_transaction, rows_to_dicts, utc_now_iso


def step_simulation_days(conn: sqlite3.Connection, *, days: int = 1) -> Dict[str, Any]:
    """
    Advance the simulated company by `days` business days.
    Executes real 8-agent workflows: lead discovery, multi-agent quoting, resource checks,
    production progression, TaxGuard-checked invoicing, receivable settlement, VAT filing checks, and drift audits.
    """
    events_log: List[Dict[str, Any]] = []
    days_to_run = max(1, min(days, 30))

    for _ in range(days_to_run):
        state = conn.execute("SELECT * FROM company_state WHERE id = 1").fetchone()
        new_day = int(state["current_day"]) + 1
        ts = utc_now_iso()
        conn.execute("UPDATE company_state SET current_day = ?, updated_at = ? WHERE id = 1", (new_day, ts))

        if (new_day - 1) % 30 == 0 and new_day > 1:
            conn.execute("UPDATE company_state SET escalations_used_month = 0 WHERE id = 1")

        # 1. Daily facility & synthetic specialist operating cost ($1,450/day)
        avail = float(conn.execute("SELECT available_cash FROM company_state WHERE id = 1").fetchone()["available_cash"])
        daily_opex = 1450.0
        if avail >= daily_opex:
            record_financial_transaction(
                conn,
                tx_id=f"tx-opx-{uuid.uuid4().hex[:7]}",
                tx_code=f"TX-OPX-D{new_day:02d}-{uuid.uuid4().hex[:4].upper()}",
                sim_day=new_day,
                tx_type="OUTGOING_PAYMENT",
                category="FACILITY_AND_SPECIALISTS",
                amount_usd=daily_opex,
                cash_delta_usd=-daily_opex,
                status="COMPLETED",
                authorized_by="FINANCE-001",
                description=f"Day {new_day} smart-factory power, coolant & specialist operating overhead",
            )

        # 2. Discover new market opportunity every 2 days (GROWTH-001)
        if new_day % 2 == 1:
            lead = GrowthAgent.discover_new_market_opportunity(conn, sim_day=new_day)
            events_log.append({"day": new_day, "agent": "GROWTH-001", "event": f"Discovered opportunity {lead['id']} ({lead['customer_name']}, ${lead['estimated_budget_usd']:,.0f})"})

        # 3. Coordinate 1 open NEW customer need (CEO-001 + 7 specialists)
        open_need = conn.execute("SELECT id FROM needs WHERE status = 'NEW' ORDER BY urgency DESC, created_at ASC LIMIT 1").fetchone()
        if open_need:
            coord = OrchestratorAgent.coordinate_need_to_project(
                conn,
                sim_day=new_day,
                need_id=open_need["id"],
                requested_discount_pct=6.0 if new_day % 3 == 0 else 0.0,
                requested_deadline_days=6,
            )
            events_log.append({"day": new_day, "agent": "CEO-001", "event": f"Processed {open_need['id']} -> {coord['status']}"})

        # 4. Advance active projects along 10-stage lifecycle (DELIVERY-001 -> FINANCE-001 -> TAX-001)
        active_projects = rows_to_dicts(
            conn.execute("SELECT id, status FROM projects WHERE status = 'ACTIVE' ORDER BY start_day ASC LIMIT 3").fetchall()
        )
        for prj in active_projects:
            for _stage_tick in range(2):
                adv = DeliveryAgent.advance_project_lifecycle(conn, sim_day=new_day, project_id=prj["id"])
                if adv.get("blocked_by_zone_security"):
                    events_log.append({"day": new_day, "agent": "DELIVERY-001", "event": adv["message"]})
                    break
                updated_prj = adv.get("project") or {}
                events_log.append(
                    {
                        "day": new_day,
                        "agent": "DELIVERY-001",
                        "event": f"Project {prj['id']} -> {updated_prj.get('lifecycle_stage')} ({updated_prj.get('progress_pct')}%)",
                    }
                )
                if updated_prj.get("status") == "COMPLETED":
                    break

        # 5. Settle due customer receivables (FINANCE-001)
        due_invs = rows_to_dicts(
            conn.execute(
                "SELECT id, invoice_number, total_usd FROM invoices WHERE direction = 'RECEIVABLE' AND status = 'ISSUED' AND due_day <= ?",
                (new_day,),
            ).fetchall()
        )
        for inv in due_invs:
            FinanceAgent.settle_receivable_invoice(conn, sim_day=new_day, invoice_id=inv["id"])
            events_log.append({"day": new_day, "agent": "FINANCE-001", "event": f"Collected +${inv['total_usd']:,.2f} on {inv['invoice_number']}"})

        # 6. Periodic TaxGuard VAT filing reconciliation on Day 15 & Day 30 (TAX-001)
        if new_day % 15 == 0:
            decl = TaxGuardAgent.prepare_period_tax_declaration(conn, sim_day=new_day)
            events_log.append({"day": new_day, "agent": "TAX-001", "event": f"Prepared Day {new_day} VAT Declaration (Net VAT ${decl['net_vat_payable_usd']:,.2f})"})

        # 7. Update factory telemetry & periodic drift check (INTELLIGENCE-001)
        zones = rows_to_dicts(conn.execute("SELECT id, security_status FROM iot_zones").fetchall())
        for idx_z, z in enumerate(zones):
            base_temp = 21.5 + (idx_z * 0.9) + ((new_day % 3) * 0.4)
            if z["security_status"] == "COMPROMISED":
                base_temp = 28.1
            conn.execute("UPDATE iot_zones SET temperature_c = ?, updated_at = ? WHERE id = ?", (round(base_temp, 1), ts, z["id"]))

        if new_day % 5 == 0:
            IntelligenceAgent.check_and_remediate_agent_drift(
                conn,
                sim_day=new_day,
                agent_id="GROWTH-001",
                observed_drift_score=0.28 if new_day % 10 == 0 else 0.05,
            )

    summary = compute_financial_summary(conn)
    return {
        "days_advanced": days_to_run,
        "current_day": summary["current_day"],
        "financial_summary": summary,
        "events": events_log[-25:],
    }
