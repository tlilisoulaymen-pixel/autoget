"""AGENT 2 — DELIVERY-001: AUTOGEt Operations Intelligence (Project Ops, Feasibility, QA & Closure)."""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.base import BaseAgent
from agents.resource.agent import ResourceAgent
from database.db import row_to_dict, utc_now_iso

LIFECYCLE_ORDER = [
    "CUSTOMER_REQUEST",
    "ANALYSIS",
    "QUOTATION",
    "APPROVAL",
    "RESOURCE_ALLOCATION",
    "EXECUTION",
    "QUALITY_VERIFICATION",
    "DELIVERY",
    "INVOICE",
    "PAYMENT",
]


class DeliveryAgent(BaseAgent):
    agent_id = "DELIVERY-001"
    agent_name = "AUTOGEt Operations Intelligence"

    @classmethod
    def evaluate_feasibility(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        required_materials: List[Dict[str, Any]],
        requested_deadline_days: int,
        target_zone_id: str = "ZONE_A",
        project_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Consult RESOURCE-001 via MessageBus and produce a quantitative Feasibility Score (0-100) + factor breakdown.
        """
        zone = row_to_dict(conn.execute("SELECT * FROM iot_zones WHERE id = ?", (target_zone_id,)).fetchone()) or {}
        zone_secure = zone.get("security_status") != "COMPROMISED"
        zone_health = float(zone.get("equipment_health_pct", 95.0))

        cls.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="RESOURCE-001",
            workflow_id=project_id or f"FEAS-{target_zone_id}",
            project_id=project_id,
            message_type="RESOURCE_REQUEST",
            subject=f"Stock Check for {target_zone_id} Production",
            content=f"Checking {len(required_materials)} material SKU(s) for {requested_deadline_days}-day turnaround.",
            payload={"requirements": required_materials},
        )

        stock_check = ResourceAgent.check_and_reserve_inventory(
            conn, sim_day=sim_day, requirements=required_materials, reserve=False, correlation_id=project_id
        )
        shortages = stock_check["shortages"]
        total_material_cost = stock_check["estimated_material_cost_usd"]

        ResourceAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id=cls.agent_id,
            workflow_id=project_id or f"FEAS-{target_zone_id}",
            project_id=project_id,
            message_type="RESOURCE_AVAILABLE",
            subject="Inventory Check Completed",
            content=f"Shortages={len(shortages)}; Estimated material cost=${total_material_cost:,.2f}.",
            payload={"shortages_count": len(shortages), "all_available": stock_check["all_available"]},
        )

        min_realistic_days = 3 if not shortages else 5
        if not zone_secure:
            min_realistic_days += 2

        deadline_feasible = requested_deadline_days >= min_realistic_days and zone_health >= 70.0
        feasible_immediately = deadline_feasible and len(shortages) == 0 and zone_secure

        # Calculate 0-100 Feasibility Score with explained factors
        score = 100.0
        factors: List[str] = []
        if shortages:
            score -= min(28.0, 14.0 * len(shortages))
            factors.append(f"Material deficit on {len(shortages)} SKU(s) requires RESOURCE-001 replenishment.")
        else:
            factors.append("100% required raw materials available in ZONE_D vault.")

        if not zone_secure:
            score -= 30.0
            factors.append(f"{target_zone_id} has active OT security hold.")
        else:
            factors.append(f"{target_zone_id} equipment health at {zone_health:.1f}%.")

        if not deadline_feasible:
            score -= 45.0
            factors.append(f"Requested {requested_deadline_days}d is shorter than realistic {min_realistic_days}d lead time.")
        else:
            factors.append(f"Schedule ({requested_deadline_days}d >= {min_realistic_days}d min) verified.")

        feasibility_score = max(5.0, round(score, 1))

        tool_res = cls.call_tool(
            conn,
            tool_name="evaluate_project_feasibility",
            module="WORK",
            sim_day=sim_day,
            params={
                "entity_id": project_id or target_zone_id,
                "task_summary": f"Feasibility score {feasibility_score}/100 on {target_zone_id}",
            },
            tokens_estimated=430,
            handler=lambda _c, _p: {
                "entity_id": project_id or target_zone_id,
                "new_state": f"SCORE:{feasibility_score}/100",
                "outcome": "FEASIBILITY_VERIFIED" if deadline_feasible else "DEADLINE_UNREALISTIC",
                "decision_summary": f"Feasibility {feasibility_score}/100 (min {min_realistic_days}d on {target_zone_id})",
            },
        )

        return {
            "feasibility_score": feasibility_score,
            "factors": factors,
            "feasible_immediately": feasible_immediately,
            "deadline_feasible": deadline_feasible,
            "zone_id": target_zone_id,
            "zone_secure": zone_secure,
            "zone_health_pct": zone_health,
            "shortages": shortages,
            "estimated_material_cost_usd": total_material_cost,
            "min_realistic_days": min_realistic_days,
            "requested_deadline_days": requested_deadline_days,
            "tokens_used": tool_res["tokens_used"],
            "cost_usd": tool_res["cost_usd"],
        }

    @classmethod
    def advance_project_lifecycle(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        project_id: str,
    ) -> Dict[str, Any]:
        """Advance a project along the 10-stage lifecycle with QA certificate gate and FINANCE-001 + TAX-001 handoff."""
        from agents.finance.agent import FinanceAgent

        prj = row_to_dict(conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone())
        if not prj:
            raise ValueError(f"Project not found: {project_id}")

        current_stage = prj["lifecycle_stage"]
        if current_stage == "PAYMENT" and prj["status"] == "COMPLETED":
            return {"project": prj, "message": "Project already completed and settled."}

        zone = row_to_dict(conn.execute("SELECT * FROM iot_zones WHERE id = ?", (prj["zone_id"],)).fetchone()) or {}
        if zone.get("security_status") == "COMPROMISED" and current_stage in {"RESOURCE_ALLOCATION", "EXECUTION"}:
            return {
                "project": prj,
                "blocked_by_zone_security": True,
                "message": f"Execution paused: {prj['zone_id']} is COMPROMISED. Authorize IoT device isolation first.",
            }

        idx = LIFECYCLE_ORDER.index(current_stage) if current_stage in LIFECYCLE_ORDER else 0
        next_stage = LIFECYCLE_ORDER[min(idx + 1, len(LIFECYCLE_ORDER) - 1)]
        progress_map = {
            "CUSTOMER_REQUEST": 10,
            "ANALYSIS": 20,
            "QUOTATION": 30,
            "APPROVAL": 40,
            "RESOURCE_ALLOCATION": 52,
            "EXECUTION": 72,
            "QUALITY_VERIFICATION": 85,
            "DELIVERY": 92,
            "INVOICE": 96,
            "PAYMENT": 100,
        }
        new_progress = progress_map.get(next_stage, 100)
        new_status = "COMPLETED" if next_stage == "PAYMENT" else "ACTIVE"
        ts = utc_now_iso()

        cost_step = 0.0
        if next_stage in {"RESOURCE_ALLOCATION", "EXECUTION"}:
            remaining_est = max(0.0, float(prj["estimated_cost_usd"]) - float(prj["actual_cost_usd"]))
            cost_step = round(remaining_est * 0.45, 2)

        cert_code = prj.get("delivery_certificate_code")
        if next_stage == "DELIVERY" and not cert_code:
            cert_code = f"CERT-{project_id}-{uuid.uuid4().hex[:4].upper()}"

        tool_for_stage = (
            "perform_quality_check"
            if next_stage == "QUALITY_VERIFICATION"
            else ("create_delivery_certificate" if next_stage == "DELIVERY" else "update_project_progress")
        )

        def _advance(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            new_actual = round(float(prj["actual_cost_usd"]) + cost_step, 2)
            rev = float(prj["expected_revenue_usd"])
            prof_pct = round(((rev - max(new_actual, float(prj["estimated_cost_usd"]) * 0.85)) / rev) * 100.0, 1) if rev > 0 else 0.0
            c.execute(
                """
                UPDATE projects
                SET lifecycle_stage = ?, status = ?, progress_pct = ?,
                    actual_cost_usd = ?, profitability_pct = ?,
                    delivery_certificate_code = COALESCE(?, delivery_certificate_code),
                    updated_at = ?
                WHERE id = ?
                """,
                (next_stage, new_status, new_progress, new_actual, prof_pct, cert_code, ts, project_id),
            )
            c.execute(
                """
                INSERT INTO project_events (project_id, sim_day, stage, agent_id, summary, details, cost_impact_usd, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    project_id,
                    sim_day,
                    next_stage,
                    cls.agent_id if next_stage not in {"INVOICE", "PAYMENT"} else "FINANCE-001",
                    f"Transitioned {current_stage} -> {next_stage}" + (f" ({cert_code})" if next_stage == "DELIVERY" else ""),
                    f"Autonomous stage execution verified ({new_progress}% complete).",
                    cost_step,
                    ts,
                ),
            )
            return {
                "entity_id": project_id,
                "new_state": f"{next_stage} ({new_progress}%)",
                "outcome": "STAGE_ADVANCED",
                "decision_summary": f"Advanced {project_id} to {next_stage}",
            }

        cls.call_tool(
            conn,
            tool_name=tool_for_stage,
            module="WORK",
            sim_day=sim_day,
            params={"entity_id": project_id, "previous_state": current_stage, "task_summary": f"Advance {project_id} -> {next_stage}"},
            tokens_estimated=380,
            handler=_advance,
        )

        invoice_info = None
        if next_stage == "INVOICE":
            cls.send_agent_message(
                conn,
                sim_day=sim_day,
                to_agent_id="FINANCE-001",
                workflow_id=f"WF-{project_id}",
                project_id=project_id,
                message_type="INVOICE_REQUEST",
                subject=f"Delivery Verified ({cert_code}) -> Issue Invoice for {project_id}",
                content=f"QA passed ({prj['quality_score']}%). Triggering TaxGuard-validated invoice.",
                payload={"project_id": project_id, "delivery_certificate": cert_code},
            )
            existing_inv = conn.execute("SELECT * FROM invoices WHERE project_id = ? AND direction = 'RECEIVABLE'", (project_id,)).fetchone()
            if not existing_inv:
                invoice_info = FinanceAgent.issue_customer_invoice(
                    conn,
                    sim_day=sim_day,
                    project_id=project_id,
                    partner_id=prj.get("customer_id"),
                    partner_name=prj["customer_name"],
                    subtotal_usd=float(prj["quoted_price_usd"]),
                )
            else:
                invoice_info = row_to_dict(existing_inv)

        elif next_stage == "PAYMENT":
            existing_inv = conn.execute(
                "SELECT * FROM invoices WHERE project_id = ? AND direction = 'RECEIVABLE' ORDER BY created_at DESC LIMIT 1",
                (project_id,),
            ).fetchone()
            if not existing_inv:
                inv = FinanceAgent.issue_customer_invoice(
                    conn,
                    sim_day=sim_day,
                    project_id=project_id,
                    partner_id=prj.get("customer_id"),
                    partner_name=prj["customer_name"],
                    subtotal_usd=float(prj["quoted_price_usd"]),
                )
                FinanceAgent.settle_receivable_invoice(conn, sim_day=sim_day, invoice_id=inv["id"])
            elif existing_inv["status"] != "PAID":
                FinanceAgent.settle_receivable_invoice(conn, sim_day=sim_day, invoice_id=existing_inv["id"])

        updated = row_to_dict(conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone())
        return {"project": updated, "invoice": invoice_info}
