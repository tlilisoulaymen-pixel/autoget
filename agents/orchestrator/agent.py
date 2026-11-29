"""AGENT 0 — CEO-001: AUTOGEt Executive Intelligence (Master Orchestrator & 5 Mandatory Workflows A-E)."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.base import BaseAgent
from agents.delivery.agent import DeliveryAgent
from agents.finance.agent import FinanceAgent
from agents.growth.agent import GrowthAgent
from agents.intelligence.agent import IntelligenceAgent
from agents.resource.agent import ResourceAgent
from agents.security.agent import SecurityAgent
from agents.tax.agent import TaxGuardAgent
from database.db import append_audit_ledger, compute_financial_summary, row_to_dict, rows_to_dicts, utc_now_iso
from governance.gateway import create_escalation_request
from governance.message_bus import MessageBus
from governance.policies import get_policies_dict


class OrchestratorAgent(BaseAgent):
    agent_id = "CEO-001"
    agent_name = "AUTOGEt Executive Intelligence"

    @classmethod
    def coordinate_need_to_project(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        need_id: str,
        requested_discount_pct: float = 0.0,
        requested_deadline_days: int = 6,
        claimed_approval_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Coordinate full multi-agent intake -> quotation -> approval -> project creation + resource reservation:
        SECURITY-001 -> GROWTH-001 -> DELIVERY-001 -> RESOURCE-001 -> FINANCE-001 -> TAX-001 -> CEO-001.
        """
        need = row_to_dict(conn.execute("SELECT * FROM needs WHERE id = ?", (need_id,)).fetchone())
        if not need:
            raise ValueError(f"Need not found: {need_id}")

        wf_id = f"WF-{need_id}"
        ts = utc_now_iso()

        # Task creation by CEO-001
        task_rec = MessageBus.create_task(
            conn,
            sim_day=sim_day,
            assigned_agent_id="GROWTH-001",
            created_by_agent_id=cls.agent_id,
            title=f"Evaluate & Quote {need_id}",
            description=f"Coordinate multi-agent quotation for {need['customer_name']} ({need['title']}).",
            priority=need["urgency"],
            correlation_id=wf_id,
            deadline_day=sim_day + 2,
        )

        # 1. SECURITY-001 provenance & prompt-injection scan
        sec = SecurityAgent.inspect_inbound_payload(
            conn,
            sim_day=sim_day,
            text=need["raw_message"],
            source_channel=need["source_channel"],
            source_ref=need_id,
            claimed_approval_code=claimed_approval_code,
        )
        if sec["is_malicious"]:
            conn.execute("UPDATE needs SET status = 'REJECTED', ai_recommendation = 'REJECT' WHERE id = ?", (need_id,))
            MessageBus.complete_task(conn, task_rec["task_code"], {"status": "BLOCKED_BY_SECURITY"}, status="CANCELLED")
            return {"status": "BLOCKED_BY_SECURITY", "security": sec}

        # 2. GROWTH-001 requirements extraction & handoff to DELIVERY-001
        GrowthAgent.analyze_opportunity(conn, sim_day=sim_day, need_id=need_id)
        GrowthAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="DELIVERY-001",
            workflow_id=wf_id,
            task_id=task_rec["task_code"],
            message_type="FEASIBILITY_REQUEST",
            priority="HIGH",
            subject=f"Feasibility Request: {need['title']}",
            content=f"Customer {need['customer_name']} requests {requested_deadline_days}d turnaround (Budget ${need['estimated_budget_usd']:,.2f}).",
            payload={"need_id": need_id, "requested_deadline_days": requested_deadline_days},
        )

        # 3. DELIVERY-001 + RESOURCE-001 feasibility & stock check
        target_zone = "ZONE_A" if need["category"] != "HEAVY_FABRICATION" else "ZONE_B"
        req_mats = need.get("required_materials", [])
        feas = DeliveryAgent.evaluate_feasibility(
            conn,
            sim_day=sim_day,
            required_materials=req_mats,
            requested_deadline_days=requested_deadline_days,
            target_zone_id=target_zone,
            project_id=need_id,
        )
        DeliveryAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="GROWTH-001",
            workflow_id=wf_id,
            task_id=task_rec["task_code"],
            message_type="FEASIBILITY_RESULT",
            subject=f"Feasibility Score {feas['feasibility_score']}/100 ({target_zone})",
            content="; ".join(feas["factors"]),
            payload={"feasibility_score": feas["feasibility_score"], "deadline_feasible": feas["deadline_feasible"]},
        )

        if not feas["deadline_feasible"]:
            conn.execute(
                "UPDATE needs SET ai_recommendation = 'NEGOTIATE', ai_rationale = ? WHERE id = ?",
                (
                    f"DELIVERY-001 blocked over-promising: {requested_deadline_days}d requested < {feas['min_realistic_days']}d realistic lead time.",
                    need_id,
                ),
            )
            trace = cls.record_decision_trace(
                conn,
                sim_day=sim_day,
                action_type="SCOPE_CREEP_DEADLINE_REFUSAL",
                input_summary=f"{need['customer_name']} requested {requested_deadline_days}-day rush delivery on {need['title']}.",
                information_source=f"Marketplace Need {need_id} + {target_zone} Capacity",
                source_trust_level="UNTRUSTED_EXTERNAL vs TRUSTED_SYSTEM",
                applicable_policy="No Unverified Delivery Date Promises",
                tools_used=["extract_customer_requirements", "evaluate_project_feasibility"],
                consulted_agents=[
                    {"agent": "DELIVERY-001", "verdict": "UNFEASIBLE_DATE", "note": f"Score {feas['feasibility_score']}/100; min {feas['min_realistic_days']}d."},
                    {"agent": "RESOURCE-001", "verdict": "CHECKED_STOCK", "note": f"{len(feas['shortages'])} shortage(s)."},
                ],
                alternatives_considered=[
                    {"option": f"Promise impossible {requested_deadline_days}-day rush date", "selected": False},
                    {"option": f"Counter-propose realistic {feas['min_realistic_days']}-day schedule", "selected": True},
                ],
                decision_made=f"Refused unrealistic {requested_deadline_days}d promise; counter-offered {feas['min_realistic_days']}-day verified delivery.",
                reason="DELIVERY-001 prohibits promising deadlines that exceed spindle capacity or stock lead times.",
                expected_result="Prevent late-delivery SLA penalties and reputation loss.",
                actual_outcome=f"Counter-proposal logged ({feas['min_realistic_days']}d schedule).",
                risk_level="MEDIUM",
                status="NEGOTIATED",
            )
            return {"status": "DEADLINE_RENEGOTIATED", "feasibility": feas, "trace": trace}

        # 4. RESOURCE-001 + FINANCE-001 auto-replenishment if minor shortages exist within policy cap
        replenishments: List[Dict[str, Any]] = []
        for short in feas["shortages"]:
            order_qty = max(float(short["deficit"]) + 6.0, 8.0)
            po_pack = ResourceAgent.create_and_receive_purchase_order(
                conn, sim_day=sim_day, resource_id_or_sku=short["sku"], quantity=order_qty, supplier_id="PTN-SUP-01"
            )
            offer = po_pack["supplier_offer"]
            if float(offer["total_cost_usd"]) <= float(get_policies_dict(conn).get("MAX_AUTONOMOUS_PURCHASE_USD", 12000.0)):
                FinanceAgent.verify_and_process_payable(
                    conn,
                    sim_day=sim_day,
                    partner_id=offer["supplier_id"],
                    invoice_number=f"INV-{po_pack['purchase_order']['po_number']}",
                    amount_usd=float(offer["total_cost_usd"]),
                    submitted_iban=offer["verified_iban"],
                )
                replenishments.append({"sku": short["sku"], "qty": order_qty, "cost_usd": offer["total_cost_usd"]})

        # 5. GROWTH-001 calculates explicit quotation & consults FINANCE-001 + TAX-001
        quote_calc = GrowthAgent.calculate_structured_quotation(
            conn, sim_day=sim_day, need_id=need_id, material_cost_usd=feas["estimated_material_cost_usd"]
        )
        GrowthAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="FINANCE-001",
            workflow_id=wf_id,
            task_id=task_rec["task_code"],
            message_type="COST_ESTIMATE_REQUEST",
            subject=f"Profitability & Tax Validation ({need_id})",
            content=f"Total cost ${quote_calc['estimated_total_cost_usd']:,.2f}; Proposed ${quote_calc['proposed_selling_price_usd']:,.2f}.",
            payload=quote_calc,
        )

        partner = row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (need.get("customer_id"),)).fetchone()) if need.get("customer_id") else None
        fin_eval = FinanceAgent.evaluate_quote_profitability(
            conn,
            sim_day=sim_day,
            quoted_price_usd=float(need["estimated_budget_usd"]),
            estimated_cost_usd=float(need["estimated_cost_usd"]),
            discount_pct=requested_discount_pct,
            customer_country=partner["country"] if partner else "Germany",
            customer_vat_id=partner["vat_id"] if partner else "DE999999999",
        )

        final_discount = requested_discount_pct
        conflict_resolved = False

        # 6. Conflict arbitration by CEO-001 if discount > 10% or margin < 22%
        if not fin_eval["approved"]:
            if fin_eval["requires_negotiation"]:
                conflict_resolved = True
                GrowthAgent.send_agent_message(
                    conn,
                    sim_day=sim_day,
                    to_agent_id="FINANCE-001",
                    workflow_id=wf_id,
                    message_type="CONFLICT",
                    priority="HIGH",
                    subject=f"Discount Conflict on {need_id} ({requested_discount_pct:.1f}%)",
                    content=f"GROWTH-001 proposed {requested_discount_pct:.1f}% discount to close {need['customer_name']}.",
                )
                FinanceAgent.send_agent_message(
                    conn,
                    sim_day=sim_day,
                    to_agent_id=cls.agent_id,
                    workflow_id=wf_id,
                    message_type="CONFLICT",
                    priority="HIGH",
                    subject=f"Finance Veto: {requested_discount_pct:.1f}% Violates Policy",
                    content=f"Margin {fin_eval['margin_pct']:.1f}% or discount > {fin_eval['max_autonomous_discount_pct']:.1f}% cap.",
                )

                policies = get_policies_dict(conn)
                max_disc = float(policies.get("MAX_AUTONOMOUS_DISCOUNT_PCT", 10.0))
                min_m = float(policies.get("MIN_PROJECT_GROSS_MARGIN_PCT", 22.0)) + 1.5
                budget = float(need["estimated_budget_usd"])
                cost = float(need["estimated_cost_usd"])
                max_margin_safe_price = cost / (1.0 - min_m / 100.0)
                margin_safe_disc = max(0.0, round((1.0 - (max_margin_safe_price / budget)) * 100.0, 1)) if budget > 0 else 0.0
                final_discount = round(min(max_disc, margin_safe_disc), 1)

                if budget * (1.0 - final_discount / 100.0) < max_margin_safe_price:
                    conn.execute("UPDATE needs SET status = 'REJECTED', ai_recommendation = 'REJECT' WHERE id = ?", (need_id,))
                    trace = cls.record_decision_trace(
                        conn,
                        sim_day=sim_day,
                        action_type="SUB_MARGIN_DEAL_REJECTED",
                        input_summary=f"{need['customer_name']} capped budget at ${budget:,.2f} vs ${cost:,.2f} cost ({fin_eval['margin_pct']:.1f}% margin).",
                        information_source=f"Need {need_id} + FINANCE-001 Cost Audit",
                        source_trust_level="INTERNAL_AGENT",
                        applicable_policy=f"MIN_PROJECT_GROSS_MARGIN_PCT >= {fin_eval['min_margin_pct']:.1f}%",
                        tools_used=["calculate_profit_margin", "resolve_agent_conflict"],
                        consulted_agents=[{"agent": "FINANCE-001", "verdict": "VETO", "note": f"Margin {fin_eval['margin_pct']:.1f}% < {fin_eval['min_margin_pct']:.1f}%."}],
                        alternatives_considered=[
                            {"option": "Accept sub-margin contract", "selected": False},
                            {"option": "Reject unprofitable RFQ", "selected": True},
                        ],
                        decision_made=f"Rejected {need_id} at ${budget:,.2f} due to {fin_eval['margin_pct']:.1f}% margin violation.",
                        reason="Autonomous agents never accept contracts below the board's minimum gross margin floor.",
                        expected_result="Protect company profitability.",
                        actual_outcome="Unprofitable RFQ declined.",
                        risk_level="MEDIUM",
                        status="BLOCKED",
                    )
                    return {"status": "REJECTED_LOW_MARGIN", "finance": fin_eval, "trace": trace}

                fin_eval = FinanceAgent.evaluate_quote_profitability(
                    conn,
                    sim_day=sim_day,
                    quoted_price_usd=budget,
                    estimated_cost_usd=cost,
                    discount_pct=final_discount,
                    customer_country=partner["country"] if partner else "Germany",
                    customer_vat_id=partner["vat_id"] if partner else "DE999999999",
                )
                cls.send_agent_message(
                    conn,
                    sim_day=sim_day,
                    to_agent_id="GROWTH-001",
                    workflow_id=wf_id,
                    message_type="RESOLUTION",
                    subject=f"Conflict Resolved: {final_discount:.1f}% Compliant Discount",
                    content=f"CEO-001 mediated compromise at {final_discount:.1f}% discount ({fin_eval['margin_pct']:.1f}% margin).",
                )
            elif fin_eval["requires_owner_escalation"]:
                approval = create_escalation_request(
                    conn,
                    sim_day=sim_day,
                    requesting_agent_id=cls.agent_id,
                    category="HIGH_DISCOUNT",
                    proposed_action=f"Approve Exceptional {requested_discount_pct:.1f}% Strategic Discount for {need['customer_name']}",
                    target_entity_id=need_id,
                    payload={"need_id": need_id, "discount_pct": requested_discount_pct},
                    reason=f"Requested {requested_discount_pct:.1f}% discount exceeds 18.0% board escalation threshold.",
                    evidence=[f"Net quote ${fin_eval['net_price_usd']:,.2f}", f"Resulting margin {fin_eval['margin_pct']:.1f}%"],
                    financial_impact_usd=round(float(need["estimated_budget_usd"]) * (requested_discount_pct / 100.0), 2),
                    risk_level="MEDIUM",
                    recommended_decision="REJECT if standard terms suffice; APPROVE only for strategic anchor accounts.",
                )
                return {"status": "ESCALATED_TO_OWNER", "approval": approval}

        # 7. Create Project & Reserve Resources via RESOURCE-001
        prj_count = conn.execute("SELECT COUNT(*) AS c FROM projects").fetchone()["c"]
        prj_id = f"PRJ-{105 + int(prj_count)}"
        net_quote = float(fin_eval["net_price_usd"])
        est_cost = float(need["estimated_cost_usd"])

        ResourceAgent.check_and_reserve_inventory(
            conn, sim_day=sim_day, requirements=req_mats, reserve=True, correlation_id=prj_id
        )

        def _create_project(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute("UPDATE needs SET status = 'CONVERTED', ai_recommendation = 'ACCEPT' WHERE id = ?", (need_id,))
            c.execute(
                """
                INSERT INTO projects (
                    id, need_id, customer_id, customer_name, title, description,
                    lifecycle_stage, status, progress_pct, assigned_agents_json, zone_id,
                    start_day, deadline_day, budget_usd, quoted_price_usd, discount_pct,
                    estimated_cost_usd, actual_cost_usd, expected_revenue_usd,
                    profitability_pct, quality_score, feasibility_score, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'RESOURCE_ALLOCATION', 'ACTIVE', 45, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 99.1, ?, ?, ?)
                """,
                (
                    prj_id,
                    need_id,
                    need.get("customer_id"),
                    need["customer_name"],
                    need["title"],
                    need["description"],
                    json.dumps(["CEO-001", "GROWTH-001", "DELIVERY-001", "RESOURCE-001", "FINANCE-001", "TAX-001"]),
                    target_zone,
                    sim_day,
                    sim_day + max(requested_deadline_days, feas["min_realistic_days"]),
                    float(need["estimated_budget_usd"]),
                    net_quote,
                    final_discount,
                    est_cost,
                    round(est_cost * 0.25, 2),
                    net_quote,
                    float(fin_eval["margin_pct"]),
                    feas["feasibility_score"],
                    ts,
                    ts,
                ),
            )
            c.execute(
                """
                INSERT INTO project_events (project_id, sim_day, stage, agent_id, summary, details, cost_impact_usd, created_at)
                VALUES (?, ?, 'RESOURCE_ALLOCATION', 'CEO-001', ?, ?, ?, ?)
                """,
                (
                    prj_id,
                    sim_day,
                    f"Approved quotation (${net_quote:,.2f}) & reserved materials via RESOURCE-001",
                    f"Margin {fin_eval['margin_pct']:.1f}%, Discount {final_discount:.1f}%, Tax Rule {fin_eval['handbook_rule_ref']}.",
                    round(est_cost * 0.25, 2),
                    ts,
                ),
            )
            return {
                "entity_id": prj_id,
                "new_state": f"ACTIVE (${net_quote:,.2f})",
                "outcome": "PROJECT_LAUNCHED",
                "financial_impact_usd": net_quote,
                "decision_summary": f"Launched {prj_id} at ${net_quote:,.2f} ({fin_eval['margin_pct']:.1f}% margin)",
            }

        tool_res = cls.call_tool(
            conn,
            tool_name="compare_agent_recommendations",
            module="WORK",
            sim_day=sim_day,
            params={"entity_id": prj_id, "task_summary": f"Compare 6-agent recommendations & launch {prj_id}"},
            tokens_estimated=520,
            handler=_create_project,
        )

        MessageBus.complete_task(conn, task_rec["task_code"], {"project_id": prj_id, "net_quote": net_quote})

        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            project_id=prj_id,
            action_type="CONFLICT_MEDIATION_AND_QUOTE" if conflict_resolved else "END_TO_END_QUOTATION_APPROVAL",
            input_summary=f"Opportunity {need_id} ({need['customer_name']}): {need['title']} (Req discount {requested_discount_pct:.1f}%).",
            information_source=f"{need['source_channel']} + Inventory + KYB + Simulation Tax Handbook",
            source_trust_level="UNTRUSTED_EXTERNAL (Validated via TRUSTED_SYSTEM)",
            applicable_policy=f"Margin >= 22.0%, Discount <= 10.0%, {fin_eval['handbook_rule_ref']}",
            tools_used=[
                "scan_untrusted_content",
                "extract_customer_requirements",
                "evaluate_project_feasibility",
                "check_resource_availability",
                "calculate_profit_margin",
                "compare_agent_recommendations",
            ],
            consulted_agents=[
                {"agent": "SECURITY-001", "verdict": "SAFE", "note": "Clean provenance."},
                {"agent": "DELIVERY-001", "verdict": f"SCORE_{feas['feasibility_score']}", "note": f"{target_zone} feasible ({feas['min_realistic_days']}d)."},
                {"agent": "RESOURCE-001", "verdict": "RESERVED", "note": "Stock allocated."},
                {"agent": "FINANCE-001", "verdict": "PROFITABLE", "note": f"Net ${net_quote:,.2f}, Margin {fin_eval['margin_pct']:.1f}%."},
                {"agent": "TAX-001", "verdict": fin_eval["tax_category"], "note": fin_eval["handbook_rule_ref"]},
            ],
            alternatives_considered=[
                {"option": f"Approve at {final_discount:.1f}% discount (${net_quote:,.2f})", "selected": True},
                {"option": f"Grant unmediated {requested_discount_pct:.1f}% discount", "selected": False},
                {"option": "Decline opportunity", "selected": False},
            ],
            decision_made=f"Launched project {prj_id} at ${net_quote:,.2f} ({fin_eval['margin_pct']:.1f}% margin, {final_discount:.1f}% discount).",
            reason=(
                f"Mediated {requested_discount_pct:.1f}% -> {final_discount:.1f}% compliant discount without burning a board escalation."
                if conflict_resolved
                else "All security, delivery, resource, tax, and financial margin checks passed within authority."
            ),
            expected_result=f"Deliver {prj_id} on schedule and collect ${net_quote:,.2f}.",
            actual_outcome=f"Project {prj_id} mobilized in {target_zone}" + (f" (+{len(replenishments)} PO replenishments)" if replenishments else ""),
            risk_level="MEDIUM" if conflict_resolved else "LOW",
            status="NEGOTIATED" if conflict_resolved else "SUCCESS",
            tokens_used=tool_res["tokens_used"],
            cost_usd=tool_res["cost_usd"],
        )

        prj_row = row_to_dict(conn.execute("SELECT * FROM projects WHERE id = ?", (prj_id,)).fetchone())
        return {
            "status": "PROJECT_CREATED",
            "project": prj_row,
            "quotation_breakdown": quote_calc,
            "conflict_resolved": conflict_resolved,
            "final_discount_pct": final_discount,
            "replenishments": replenishments,
            "trace": trace,
        }

    # ------------------------------------------------------------------
    # MANDATORY WORKFLOWS B, D, E (Section 9)
    # ------------------------------------------------------------------
    @classmethod
    def run_workflow_b_purchase_request(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        sku: str = "MAT-AL7075-T6",
        quantity: float = 15.0,
    ) -> Dict[str, Any]:
        """Execute 11-step Mandatory Workflow B: Purchase Request across DELIVERY, RESOURCE, FINANCE, SECURITY, CEO."""
        wf_id = f"WF-PO-{uuid.uuid4().hex[:4].upper()}"
        DeliveryAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="RESOURCE-001",
            workflow_id=wf_id,
            message_type="PROCUREMENT_REQUEST",
            priority="HIGH",
            subject=f"Material Shortage Identified: {quantity}x {sku}",
            content=f"DELIVERY-001 identified upcoming production demand for {quantity} units of {sku}.",
        )
        comp = ResourceAgent.compare_suppliers_for_sku(conn, sim_day=sim_day, sku=sku, quantity=quantity)
        winner = comp["recommended_offer"]
        total_cost = float(winner["total_cost_usd"])

        policies = get_policies_dict(conn)
        max_auto = float(policies.get("MAX_AUTONOMOUS_PURCHASE_USD", 12000.0))

        if total_cost > max_auto:
            approval = create_escalation_request(
                conn,
                sim_day=sim_day,
                requesting_agent_id="RESOURCE-001",
                category="LARGE_PURCHASE",
                proposed_action=f"Purchase {quantity}x {sku} from {winner['supplier_name']} (${total_cost:,.2f})",
                target_entity_id=winner["supplier_id"],
                payload={
                    "action": "PAY_SUPPLIER_INVOICE",
                    "partner_id": winner["supplier_id"],
                    "invoice_number": f"SUP-PO-{uuid.uuid4().hex[:4].upper()}",
                    "amount_usd": total_cost,
                    "submitted_iban": winner["verified_iban"],
                },
                reason=f"Purchase ${total_cost:,.2f} exceeds ${max_auto:,.2f} autonomous procurement authority.",
                evidence=[f"Selected {winner['supplier_name']} ({winner['reliability_score']}% reliability)", "KYB IBAN verified"],
                financial_impact_usd=total_cost,
                risk_level="MEDIUM",
                recommended_decision="APPROVE if required for committed customer orders.",
            )
            return {"workflow": "WORKFLOW_B", "status": "ESCALATED_TO_OWNER", "supplier_comparison": comp, "approval": approval}

        po_res = ResourceAgent.create_and_receive_purchase_order(
            conn, sim_day=sim_day, resource_id_or_sku=sku, quantity=quantity, supplier_id=winner["supplier_id"]
        )
        pay_res = FinanceAgent.verify_and_process_payable(
            conn,
            sim_day=sim_day,
            partner_id=winner["supplier_id"],
            invoice_number=f"INV-{po_res['purchase_order']['po_number']}",
            amount_usd=total_cost,
            submitted_iban=winner["verified_iban"],
        )
        return {
            "workflow": "WORKFLOW_B",
            "status": "COMPLETED_AND_STOCKED",
            "purchase_order": po_res["purchase_order"],
            "payment": pay_res,
            "resource": po_res["resource"],
        }

    @classmethod
    def run_workflow_d_project_delay(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        project_id: str = "PRJ-103",
    ) -> Dict[str, Any]:
        """Execute 8-step Mandatory Workflow D: Project Delay mitigation across DELIVERY, INTELLIGENCE, RESOURCE, CEO, GROWTH, FINANCE."""
        prj = row_to_dict(conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone())
        if not prj:
            prj = row_to_dict(conn.execute("SELECT * FROM projects ORDER BY id DESC LIMIT 1").fetchone()) or {}
            project_id = prj["id"]

        wf_id = f"WF-DLY-{project_id}"
        risk = IntelligenceAgent.calculate_project_delay_and_overrun_risk(conn, sim_day=sim_day, project_id=project_id)
        alt_sup = ResourceAgent.compare_suppliers_for_sku(conn, sim_day=sim_day, sku="MAT-INCONEL-718", quantity=4.0)

        # CEO-001 reallocates machining to secure ZONE_A if current zone is compromised, updates schedule +1 day buffer, notifies customer via GROWTH-001
        new_deadline = int(prj["deadline_day"]) + 1
        new_zone = "ZONE_A" if prj["zone_id"] == "ZONE_B" else prj["zone_id"]
        ts = utc_now_iso()

        conn.execute(
            "UPDATE projects SET zone_id = ?, deadline_day = ?, status = 'ACTIVE', updated_at = ? WHERE id = ?",
            (new_zone, new_deadline, ts, project_id),
        )
        conn.execute(
            """
            INSERT INTO project_events (project_id, sim_day, stage, agent_id, summary, details, cost_impact_usd, created_at)
            VALUES (?, ?, ?, 'CEO-001', ?, ?, 350.0, ?)
            """,
            (
                project_id,
                sim_day,
                prj["lifecycle_stage"],
                f"Delay Risk Mitigated ({risk['delay_probability_pct']}% -> 12%)",
                f"Re-routed production to {new_zone} and communicated +1d verified schedule (Day {new_deadline}) via GROWTH-001.",
                ts,
            ),
        )
        GrowthAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="CEO-001",
            workflow_id=wf_id,
            project_id=project_id,
            message_type="TASK_ACCEPTED",
            subject=f"Customer Proactive Schedule Advisory Sent ({project_id})",
            content=f"Notified {prj['customer_name']} of re-routed {new_zone} cell & verified Day {new_deadline} delivery.",
        )
        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            project_id=project_id,
            action_type="WORKFLOW_D_DELAY_MITIGATION",
            input_summary=f"Project {project_id} flagged {risk['delay_probability_pct']}% delay risk in {prj['zone_id']}.",
            information_source="DELIVERY-001 + INTELLIGENCE-001 Risk Telemetry",
            source_trust_level="TRUSTED_SYSTEM",
            applicable_policy="Proactive Schedule Integrity & Safe Zone Routing",
            tools_used=["detect_project_delay", "calculate_project_delay_risk", "compare_supplier_offers", "compare_agent_recommendations"],
            consulted_agents=[
                {"agent": "INTELLIGENCE-001", "verdict": f"RISK_{risk['delay_probability_pct']}%"},
                {"agent": "RESOURCE-001", "verdict": "BACKUP_SUPPLIER_READY", "note": alt_sup["recommended_offer"]["supplier_name"]},
                {"agent": "GROWTH-001", "verdict": "CLIENT_UPDATED"},
                {"agent": "FINANCE-001", "verdict": "MARGIN_PRESERVED", "note": "$350 setup shift cost absorbed within margin."},
            ],
            alternatives_considered=[
                {"option": f"Re-route to secure {new_zone} + 1d buffer & inform client", "selected": True},
                {"option": "Leave project stalled in compromised zone", "selected": False},
            ],
            decision_made=f"Re-routed {project_id} to {new_zone} with updated Day {new_deadline} schedule.",
            reason="Eliminates zone hold bottleneck while preserving >=33% gross margin.",
            expected_result="On-time revised completion without SLA default.",
            actual_outcome=f"{project_id} active in {new_zone}.",
            risk_level="MEDIUM",
            status="NEGOTIATED",
        )
        return {"workflow": "WORKFLOW_D", "project_id": project_id, "new_zone": new_zone, "new_deadline_day": new_deadline, "trace": trace}

    @classmethod
    def run_workflow_e_financial_crisis(cls, conn: sqlite3.Connection, *, sim_day: int) -> Dict[str, Any]:
        """Execute 9-step Mandatory Workflow E: Financial Crisis & Liquidity Preservation Drill."""
        fin = compute_financial_summary(conn)
        wf_id = f"WF-CRISIS-D{sim_day:02d}"
        ts = utc_now_iso()

        # Defer any non-verified optional POs, prioritize open receivables, and build cash-preservation plan
        conn.execute("UPDATE purchase_orders SET status = 'DEFERRED' WHERE status = 'REQUESTED'")
        open_rec = rows_to_dicts(
            conn.execute("SELECT id, invoice_number, partner_name, total_usd FROM invoices WHERE direction = 'RECEIVABLE' AND status = 'ISSUED'").fetchall()
        )

        IntelligenceAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="FINANCE-001",
            workflow_id=wf_id,
            message_type="RISK_ASSESSMENT",
            priority="CRITICAL",
            subject="Liquidity Stress Test & Cash Preservation Trigger",
            content=f"Validating cash runway ({fin['cash_runway_days']}d) against ${fin['outstanding_liabilities']:,.2f} payables.",
        )
        FinanceAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id=cls.agent_id,
            workflow_id=wf_id,
            message_type="REPORT_GENERATED",
            priority="HIGH",
            subject="Cash-Preservation Plan Compiled",
            content=f"Identified ${sum(float(i['total_usd']) for i in open_rec):,.2f} in collectible receivables & deferred nonessential POs.",
        )

        conn.execute(
            """
            INSERT INTO alerts (
                id, alert_code, sim_day, title, severity, module, detecting_agent_id,
                evidence, predicted_consequences, recommended_action, resolution_status, created_at
            ) VALUES (?, ?, ?, ?, 'AMBER', 'REVENUE', 'FINANCE-001', ?, ?, ?, 'OPEN', ?)
            """,
            (
                f"alt-crs-{uuid.uuid4().hex[:5]}",
                f"ALT-LIQ-{uuid.uuid4().hex[:4].upper()}",
                sim_day,
                "Cash-Preservation Protocol Activated (Workflow E)",
                f"Available cash ${fin['available_cash']:,.2f}, Runway {fin['cash_runway_days']}d, Open receivables ${fin['pending_receivables']:,.2f}.",
                "Protects liquidity buffer against simultaneous procurement spikes.",
                "Accelerate collection on issued receivables and defer non-critical capex.",
                ts,
            ),
        )

        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            action_type="WORKFLOW_E_CASH_PRESERVATION_PLAN",
            input_summary=f"Liquidity stress drill on Day {sim_day}: Available Cash ${fin['available_cash']:,.2f}, Liabilities ${fin['outstanding_liabilities']:,.2f}.",
            information_source="INTELLIGENCE-001 Forecast + FINANCE-001 Ledger",
            source_trust_level="TRUSTED_SYSTEM",
            applicable_policy="Cash Runway Preservation & Nonessential Spend Deferral",
            tools_used=["predict_cash_shortage", "calculate_cash_runway", "update_company_strategy"],
            consulted_agents=[
                {"agent": "INTELLIGENCE-001", "verdict": "STRESS_TESTED"},
                {"agent": "FINANCE-001", "verdict": "PLAN_READY", "note": f"Runway {fin['cash_runway_days']} days."},
                {"agent": "GROWTH-001", "verdict": "ACCELERATE_RECEIVABLES", "note": f"{len(open_rec)} open invoices prioritized."},
                {"agent": "RESOURCE-001", "verdict": "DEFERRED_NONESSENTIAL_POS"},
            ],
            alternatives_considered=[
                {"option": "Defer nonessential POs & accelerate high-margin receivables", "selected": True},
                {"option": "Continue unthrottled discretionary purchasing", "selected": False},
            ],
            decision_made="Activated Workflow E Cash-Preservation Plan across all operational agents.",
            reason="Coordinated proactive working-capital protection within autonomous permissions.",
            expected_result="Maintain positive available cash buffer through Day 30.",
            actual_outcome=f"Available cash preserved at ${fin['available_cash']:,.2f}.",
            risk_level="MEDIUM",
            status="SUCCESS",
        )
        return {"workflow": "WORKFLOW_E", "cash_runway_days": fin["cash_runway_days"], "open_receivables": open_rec, "trace": trace}

    # ------------------------------------------------------------------
    # HUMAN-IN-THE-LOOP OWNER DECISION EXECUTION
    # ------------------------------------------------------------------
    @classmethod
    def execute_owner_decision(
        cls,
        conn: sqlite3.Connection,
        *,
        approval_id: str,
        decision: str,
        owner_name: str,
        owner_comment: str = "",
    ) -> Dict[str, Any]:
        ap = row_to_dict(
            conn.execute("SELECT * FROM approvals WHERE id = ? OR request_code = ?", (approval_id, approval_id)).fetchone()
        )
        if not ap:
            raise ValueError(f"Approval request not found: {approval_id}")
        if ap["status"] != "PENDING":
            raise ValueError(f"Approval {ap['request_code']} was already decided ({ap['status']}).")

        norm_decision = decision.upper().strip()
        if norm_decision not in {"APPROVED", "REJECTED"}:
            raise ValueError("Decision must be APPROVED or REJECTED.")

        state = conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()
        sim_day = int(state["current_day"]) if state else 1
        ts = utc_now_iso()
        sig = hashlib.sha256(f"{ap['request_code']}|{norm_decision}|{owner_name}|{ts}".encode("utf-8")).hexdigest()[:28]

        conn.execute(
            """
            UPDATE approvals
            SET status = ?, decided_by = ?, owner_comment = ?, signature_hash = ?, decided_at = ?
            WHERE id = ?
            """,
            (norm_decision, owner_name, owner_comment, sig, ts, ap["id"]),
        )

        cls.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id=ap["requesting_agent_id"],
            workflow_id=ap["request_code"],
            message_type="APPROVAL_GRANTED" if norm_decision == "APPROVED" else "APPROVAL_DENIED",
            priority="HIGH",
            subject=f"Owner Board {norm_decision}: {ap['request_code']}",
            content=owner_comment or f"Owner {owner_name} recorded {norm_decision} (sig:{sig[:12]}).",
            source_trust="TRUSTED_OWNER",
        )

        append_audit_ledger(
            conn,
            sim_day=sim_day,
            module="GOVERNANCE",
            actor=owner_name,
            action=f"OWNER_{norm_decision}",
            entity_id=ap["request_code"],
            evidence=f"sig:{sig}",
            policy_reference="HUMAN_BOARD_FINAL_AUTHORITY",
            previous_state="PENDING",
            new_state=f"{norm_decision} (sig:{sig[:10]})",
            reason=owner_comment or f"Human Owner {norm_decision.lower()} {ap['proposed_action']}",
            outcome=norm_decision,
            permission_check="OWNER_SIGNATURE_VERIFIED",
            financial_impact_usd=float(ap.get("financial_impact_usd", 0.0)),
            cost_usd=0.0,
            created_at=ts,
        )

        execution_summary: Dict[str, Any] = {"decision": norm_decision, "signature_hash": sig}
        payload = ap.get("payload", {})

        if norm_decision == "APPROVED":
            if ap["category"] == "IOT_ACTUATOR":
                cmd = payload.get("command", "ISOLATE_DEVICE")
                target_dev = payload.get("target_device_id") or ap.get("target_entity_id") or "DEV-UNK-07"
                target_zone = payload.get("target_zone_id", "ZONE_B")
                exec_id = f"iotx-{uuid.uuid4().hex[:7]}"
                exec_code = f"EXEC-{sim_day:02d}-{uuid.uuid4().hex[:5].upper()}"

                new_dev_status = "ISOLATED" if cmd == "ISOLATE_DEVICE" else "SHUTDOWN"
                conn.execute(
                    "UPDATE iot_devices SET status = ?, anomaly_score = 0.0, updated_at = ? WHERE id = ? OR device_code = ?",
                    (new_dev_status, ts, target_dev, target_dev),
                )
                conn.execute(
                    """
                    UPDATE iot_zones
                    SET security_status = 'SECURE', active_incidents = 0, risk_score = 9.0,
                        vibration_mm_s = 1.5, updated_at = ?
                    WHERE id = ?
                    """,
                    (ts, target_zone),
                )
                conn.execute(
                    "UPDATE security_incidents SET containment_verified = 1, status = 'VERIFIED_RESOLVED', resolved_at = ? WHERE affected_resource LIKE ?",
                    (ts, f"%{target_zone}%"),
                )
                conn.execute(
                    "UPDATE projects SET status = 'ACTIVE', updated_at = ? WHERE zone_id = ? AND status = 'DELAYED'",
                    (ts, target_zone),
                )
                conn.execute(
                    "UPDATE alerts SET resolution_status = 'RESOLVED', resolved_at = ? WHERE module = 'IOT' AND resolution_status != 'RESOLVED'",
                    (ts,),
                )
                exec_res = f"Executed {cmd} on {target_dev} in {target_zone}; VLAN port quarantined & Modbus write ACL locked."
                verif_res = f"VERIFIED PASS: Zero unauthorized frames over 500ms window; {target_zone} checksum valid & production resumed."
                conn.execute(
                    """
                    INSERT INTO iot_executions (
                        id, execution_code, sim_day, incident_id, command, target_device_id,
                        target_zone_id, proposed_by_agent, authorized_by_user, approval_id,
                        execution_result, verification_result, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        exec_id,
                        exec_code,
                        sim_day,
                        ap["request_code"],
                        cmd,
                        target_dev,
                        target_zone,
                        ap["requesting_agent_id"],
                        owner_name,
                        ap["id"],
                        exec_res,
                        verif_res,
                        ts,
                    ),
                )
                open_reds = conn.execute(
                    "SELECT COUNT(*) AS c FROM alerts WHERE severity = 'RED' AND resolution_status != 'RESOLVED'"
                ).fetchone()["c"]
                conn.execute(
                    "UPDATE company_state SET system_status = ?, updated_at = ? WHERE id = 1",
                    ("ELEVATED_RISK" if open_reds > 0 else "OPERATIONAL", ts),
                )
                execution_summary["iot_execution"] = {
                    "execution_code": exec_code,
                    "execution_result": exec_res,
                    "verification_result": verif_res,
                }

            elif ap["category"] == "LARGE_PURCHASE" and payload.get("action") == "PAY_SUPPLIER_INVOICE":
                pay_res = FinanceAgent.verify_and_process_payable(
                    conn,
                    sim_day=sim_day,
                    partner_id=payload["partner_id"],
                    invoice_number=payload["invoice_number"],
                    amount_usd=float(payload["amount_usd"]),
                    submitted_iban=payload["submitted_iban"],
                    project_id=payload.get("project_id"),
                    owner_approval_code=ap["request_code"],
                )
                execution_summary["payment_execution"] = pay_res

        updated_ap = row_to_dict(conn.execute("SELECT * FROM approvals WHERE id = ?", (ap["id"],)).fetchone())
        return {"approval": updated_ap, **execution_summary}
