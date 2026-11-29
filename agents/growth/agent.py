"""AGENT 1 — GROWTH-001: AUTOGEt Growth Intelligence (CRM, Lead Scoring, Quotations & Negotiation)."""

from __future__ import annotations

import json
import sqlite3
from typing import Any, Dict

from agents.base import BaseAgent
from database.db import row_to_dict, utc_now_iso
from governance.policies import get_policies_dict


class GrowthAgent(BaseAgent):
    agent_id = "GROWTH-001"
    agent_name = "AUTOGEt Growth Intelligence"

    @classmethod
    def calculate_structured_quotation(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        need_id: str,
        material_cost_usd: float,
    ) -> Dict[str, Any]:
        """
        Calculate explicit cost breakdown:
        Estimated Total Cost = Labor + Material + Supplier + Operational Cost.
        Proposed Price = Estimated Total Cost + Authorized Margin.
        """
        need = row_to_dict(conn.execute("SELECT * FROM needs WHERE id = ?", (need_id,)).fetchone())
        if not need:
            raise ValueError(f"Need not found: {need_id}")

        est_total = float(need["estimated_cost_usd"])
        mat_cost = round(min(est_total * 0.52, max(material_cost_usd, est_total * 0.35)), 2)
        labor_cost = round(est_total * 0.26, 2)
        supplier_cost = round(est_total * 0.12, 2)
        operational_cost = round(max(0.0, est_total - (mat_cost + labor_cost + supplier_cost)), 2)
        computed_total_cost = round(mat_cost + labor_cost + supplier_cost + operational_cost, 2)

        proposed_price = round(float(need["estimated_budget_usd"]), 2)
        expected_profit = round(proposed_price - computed_total_cost, 2)
        margin_pct = round((expected_profit / proposed_price) * 100.0, 2) if proposed_price > 0 else 0.0

        cls.call_tool(
            conn,
            tool_name="calculate_quotation",
            module="NEEDS",
            sim_day=sim_day,
            params={"entity_id": need_id, "task_summary": f"Calculated quotation breakdown for {need_id}"},
            tokens_estimated=360,
            handler=lambda _c, _p: {
                "entity_id": need_id,
                "new_state": f"QUOTED (${proposed_price:,.2f})",
                "outcome": "QUOTE_CALCULATED",
                "decision_summary": f"Cost ${computed_total_cost:,.2f} -> Quote ${proposed_price:,.2f} ({margin_pct:.1f}% margin)",
            },
        )
        return {
            "need_id": need_id,
            "labor_cost_usd": labor_cost,
            "material_cost_usd": mat_cost,
            "supplier_cost_usd": supplier_cost,
            "operational_cost_usd": operational_cost,
            "estimated_total_cost_usd": computed_total_cost,
            "proposed_selling_price_usd": proposed_price,
            "expected_profit_usd": expected_profit,
            "profit_margin_pct": margin_pct,
            "validity_days": 7,
            "scope_of_work": need["description"],
        }

    @classmethod
    def analyze_opportunity(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        need_id: str,
    ) -> Dict[str, Any]:
        need = row_to_dict(conn.execute("SELECT * FROM needs WHERE id = ?", (need_id,)).fetchone())
        if not need:
            raise ValueError(f"Need not found: {need_id}")

        policies = get_policies_dict(conn)
        min_margin = float(policies.get("MIN_PROJECT_GROSS_MARGIN_PCT", 22.0))
        budget = float(need["estimated_budget_usd"])
        cost = float(need["estimated_cost_usd"])
        margin_pct = round(((budget - cost) / budget) * 100.0, 2) if budget > 0 else 0.0

        rec = "ACCEPT" if margin_pct >= min_margin else "NEGOTIATE"
        if margin_pct < 5.0:
            rec = "REJECT"

        def _update_need(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute(
                "UPDATE needs SET estimated_margin_pct = ?, ai_recommendation = ?, status = CASE WHEN status = 'NEW' THEN 'ANALYZING' ELSE status END WHERE id = ?",
                (margin_pct, rec, need_id),
            )
            return {
                "entity_id": need_id,
                "new_state": f"ANALYZED ({rec})",
                "outcome": rec,
                "decision_summary": f"{rec} {need_id} (Est. Margin {margin_pct:.1f}%)",
            }

        tool_res = cls.call_tool(
            conn,
            tool_name="extract_customer_requirements",
            module="NEEDS",
            sim_day=sim_day,
            params={"entity_id": need_id, "task_summary": f"Extract requirements & score lead for {need['customer_name']}"},
            tokens_estimated=420,
            handler=_update_need,
        )

        return {
            "need_id": need_id,
            "customer_name": need["customer_name"],
            "budget_usd": budget,
            "estimated_cost_usd": cost,
            "margin_pct": margin_pct,
            "recommendation": rec,
            "tokens_used": tool_res["tokens_used"],
            "cost_usd": tool_res["cost_usd"],
        }

    @classmethod
    def discover_new_market_opportunity(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
    ) -> Dict[str, Any]:
        catalog = [
            ("PTN-CUST-01", "Helios Robotics GmbH", "Zero-Backlash Cycloidal Reducer Housings (18 Units)", "PRECISION_ROBOTICS", ["5-Axis CNC Machining", "CMM Inspection"], [{"sku": "MAT-TI64-BILLET", "qty": 6}], 46200.0, 28400.0, "HIGH"),
            ("PTN-CUST-02", "NordVane Energy Systems", "Subsea Sensor Titanium Pressure Bulkheads (10 Units)", "CNC_MACHINING", ["5-Axis CNC Machining", "Pressure Leak QA"], [{"sku": "MAT-TI64-BILLET", "qty": 5}], 52800.0, 31900.0, "HIGH"),
            ("PTN-CUST-03", "Aetheris AeroSystems SAS", "Cryogenic Valve Manifold Block Batch (8 Units)", "AEROSPACE_MILLING", ["5-Axis CNC Machining", "NDT Ultrasonic QA"], [{"sku": "MAT-INCONEL-718", "qty": 4}], 61500.0, 38100.0, "CRITICAL"),
            ("PTN-CUST-04", "Vektor Autonomous Mobility", "Solid-State Lidar Heatsink Chassis (35 Units)", "THERMAL_MANUFACTURING", ["5-Axis CNC Machining", "Robotic Sub-Assembly"], [{"sku": "MAT-AL7075-T6", "qty": 10}], 36400.0, 22600.0, "MEDIUM"),
        ]
        count = conn.execute("SELECT COUNT(*) AS c FROM needs").fetchone()["c"]
        pick = catalog[int(count) % len(catalog)]
        max_suffix = conn.execute(
            "SELECT COALESCE(MAX(CAST(SUBSTR(id, 6) AS INTEGER)), 205) AS m FROM needs"
        ).fetchone()["m"]
        need_id = f"NEED-{int(max_suffix) + 1}"
        margin = round(((pick[6] - pick[7]) / pick[6]) * 100.0, 1)
        ts = utc_now_iso()

        def _insert(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute(
                """
                INSERT INTO needs (
                    id, sim_day, customer_id, customer_name, title, category, description,
                    requested_services_json, required_materials_json, estimated_budget_usd,
                    estimated_cost_usd, estimated_margin_pct, urgency, source_channel,
                    source_trust, raw_message, capability_match_score, recommended_partner_id,
                    ai_recommendation, ai_rationale, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MARKETPLACE_RFQ', 'UNTRUSTED_EXTERNAL', ?, 94.0, 'PTN-SUP-01', 'ACCEPT', ?, 'NEW', ?)
                """,
                (
                    need_id,
                    sim_day,
                    pick[0],
                    pick[1],
                    pick[2],
                    pick[3],
                    f"Autonomous CRM lead qualification for {pick[1]}: {pick[2]}.",
                    json.dumps(pick[4]),
                    json.dumps(pick[5]),
                    pick[6],
                    pick[7],
                    margin,
                    pick[8],
                    f"Inbound RFQ from {pick[1]} requesting quotation on {pick[2]} (Target budget ${pick[6]:,.0f}).",
                    f"Lead conversion score 91/100; {margin:.1f}% estimated gross margin with verified Tier-1 partner.",
                    ts,
                ),
            )
            return {
                "entity_id": need_id,
                "new_state": f"DISCOVERED (${pick[6]:,.2f})",
                "outcome": "LEAD_QUALIFIED",
                "decision_summary": f"Qualified lead {need_id} ({pick[1]}, ${pick[6]:,.0f})",
            }

        cls.call_tool(
            conn,
            tool_name="create_lead",
            module="NEEDS",
            sim_day=sim_day,
            params={"entity_id": need_id, "task_summary": f"CRM lead discovery & scoring: {need_id}"},
            tokens_estimated=350,
            handler=_insert,
        )
        row = conn.execute("SELECT * FROM needs WHERE id = ?", (need_id,)).fetchone()
        return row_to_dict(row) or {}
