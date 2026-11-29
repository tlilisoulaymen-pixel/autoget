"""AGENT 3 — RESOURCE-001: AUTOGEt Supply Intelligence (Procurement, Partners & Inventory)."""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.base import BaseAgent
from database.db import row_to_dict, rows_to_dicts, utc_now_iso
from governance.policies import get_policies_dict


class ResourceAgent(BaseAgent):
    agent_id = "RESOURCE-001"
    agent_name = "AUTOGEt Supply Intelligence"

    @classmethod
    def check_and_reserve_inventory(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        requirements: List[Dict[str, Any]],
        reserve: bool = False,
        correlation_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Check available vs reserved stock across SKUs, calculate valuation, and optionally reserve stock."""
        ts = utc_now_iso()
        shortages: List[Dict[str, Any]] = []
        allocated: List[Dict[str, Any]] = []
        total_material_cost = 0.0

        for req in requirements:
            sku = req.get("sku", "")
            needed = float(req.get("qty", 1))
            item = row_to_dict(conn.execute("SELECT * FROM resources WHERE sku = ?", (sku,)).fetchone())
            if not item:
                shortages.append({"sku": sku, "name": sku, "needed": needed, "available": 0.0, "deficit": needed, "est_cost_usd": round(needed * 400.0, 2)})
                continue
            free_qty = max(0.0, float(item["quantity"]) - float(item["reserved_qty"]))
            total_material_cost += needed * float(item["unit_cost_usd"])
            if free_qty < needed:
                deficit = round(needed - free_qty, 2)
                shortages.append(
                    {
                        "resource_id": item["id"],
                        "sku": sku,
                        "name": item["name"],
                        "needed": needed,
                        "available": free_qty,
                        "deficit": deficit,
                        "unit_cost_usd": float(item["unit_cost_usd"]),
                        "procurement_usd": round(deficit * float(item["unit_cost_usd"]), 2),
                    }
                )
            elif reserve:
                allocated.append({"sku": sku, "qty": needed})

        def _exec(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            if reserve and not shortages:
                for al in allocated:
                    c.execute(
                        "UPDATE resources SET reserved_qty = ROUND(reserved_qty + ?, 2), updated_at = ? WHERE sku = ?",
                        (al["qty"], ts, al["sku"]),
                    )
            return {
                "entity_id": correlation_id or "INVENTORY_CHECK",
                "new_state": "RESERVED" if (reserve and not shortages) else ("SHORTAGE_DETECTED" if shortages else "AVAILABLE"),
                "outcome": "STOCK_OK" if not shortages else "SHORTAGE_FLAGGED",
                "decision_summary": (
                    f"All {len(requirements)} SKU(s) available (${total_material_cost:,.2f})"
                    if not shortages
                    else f"Detected {len(shortages)} material shortage(s)"
                ),
            }

        tool_res = cls.call_tool(
            conn,
            tool_name="check_resource_availability",
            module="INVENTORY",
            sim_day=sim_day,
            params={"entity_id": correlation_id or "STOCK_CHECK", "task_summary": f"Inventory check across {len(requirements)} SKU(s)"},
            tokens_estimated=360,
            handler=_exec,
        )

        return {
            "all_available": len(shortages) == 0,
            "shortages": shortages,
            "allocated": allocated,
            "estimated_material_cost_usd": round(total_material_cost, 2),
            "tokens_used": tool_res["tokens_used"],
            "cost_usd": tool_res["cost_usd"],
        }

    @classmethod
    def compare_suppliers_for_sku(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        sku: str,
        quantity: float,
    ) -> Dict[str, Any]:
        """Compare active suppliers by price, lead time, KYB status, and reliability score."""
        suppliers = rows_to_dicts(
            conn.execute("SELECT * FROM partners WHERE partner_type = 'SUPPLIER' AND status = 'ACTIVE' ORDER BY reliability_score DESC").fetchall()
        )
        item = row_to_dict(conn.execute("SELECT * FROM resources WHERE sku = ? OR id = ?", (sku, sku)).fetchone()) or {"unit_cost_usd": 400.0, "sku": sku, "name": sku}
        base_unit = float(item["unit_cost_usd"])

        offers: List[Dict[str, Any]] = []
        for idx, sup in enumerate(suppliers):
            price_mult = 1.0 if idx == 0 else (0.96 if sup["kyc_status"] == "VERIFIED" else 0.89)
            unit_offer = round(base_unit * price_mult, 2)
            lead_days = 2 if sup["reliability_score"] >= 95 else (3 if sup["reliability_score"] >= 85 else 6)
            composite_score = round(
                float(sup["reliability_score"]) * 0.65
                + (25.0 if sup["kyc_status"] == "VERIFIED" else -30.0)
                + max(0.0, 15.0 - lead_days * 2.0),
                1,
            )
            offers.append(
                {
                    "supplier_id": sup["id"],
                    "supplier_name": sup["name"],
                    "kyc_status": sup["kyc_status"],
                    "reliability_score": sup["reliability_score"],
                    "unit_cost_usd": unit_offer,
                    "total_cost_usd": round(unit_offer * quantity, 2),
                    "lead_days": lead_days,
                    "composite_score": composite_score,
                    "verified_iban": sup["verified_iban"],
                }
            )
        offers.sort(key=lambda x: x["composite_score"], reverse=True)
        winner = offers[0] if offers else None

        cls.call_tool(
            conn,
            tool_name="compare_supplier_offers",
            module="PARTNERS",
            sim_day=sim_day,
            params={"entity_id": item["sku"], "task_summary": f"Compared {len(offers)} suppliers for {quantity}x {item['sku']}"},
            tokens_estimated=380,
            handler=lambda _c, _p: {
                "entity_id": item["sku"],
                "new_state": f"SELECTED:{winner['supplier_id']}" if winner else "NO_SUPPLIER",
                "outcome": "SUPPLIER_RANKED",
                "decision_summary": f"Selected {winner['supplier_name']} (${winner['total_cost_usd']:,.2f}, {winner['reliability_score']}% rel)" if winner else "No active suppliers",
            },
        )
        return {"sku": item["sku"], "quantity": quantity, "offers": offers, "recommended_offer": winner}

    @classmethod
    def create_and_receive_purchase_order(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        resource_id_or_sku: str,
        quantity: float,
        supplier_id: Optional[str] = None,
        approval_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Generate PO, record simulated supplier delivery, verify received goods, and update inventory.
        Note: Actual supplier payment is executed exclusively by FINANCE-001 (RESOURCE-001 never pays directly).
        """
        ts = utc_now_iso()
        res = row_to_dict(
            conn.execute("SELECT * FROM resources WHERE id = ? OR sku = ?", (resource_id_or_sku, resource_id_or_sku)).fetchone()
        )
        if not res:
            raise ValueError(f"Resource not found: {resource_id_or_sku}")

        comp = cls.compare_suppliers_for_sku(conn, sim_day=sim_day, sku=res["sku"], quantity=quantity)
        chosen = next((o for o in comp["offers"] if o["supplier_id"] == supplier_id), comp["recommended_offer"])
        if not chosen:
            raise ValueError("No eligible active supplier available.")

        po_id = f"po-{uuid.uuid4().hex[:7]}"
        po_num = f"PO-2026-{uuid.uuid4().hex[:4].upper()}"
        total_cost = float(chosen["total_cost_usd"])
        policies = get_policies_dict(conn)
        small_po_cap = float(policies.get("MAX_RESOURCE_SMALL_PO_USD", 4500.0))

        def _create_po(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute(
                """
                INSERT INTO purchase_orders (
                    id, po_number, sim_day, resource_id, sku, supplier_id, supplier_name,
                    quantity, unit_cost_usd, total_cost_usd, status, verified_by, approval_code, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ORDERED', ?, ?, ?, ?)
                """,
                (
                    po_id,
                    po_num,
                    sim_day,
                    res["id"],
                    res["sku"],
                    chosen["supplier_id"],
                    chosen["supplier_name"],
                    quantity,
                    chosen["unit_cost_usd"],
                    total_cost,
                    cls.agent_id,
                    approval_code,
                    f"Selected via multi-supplier score ({chosen['composite_score']}).",
                    ts,
                ),
            )
            return {
                "entity_id": po_num,
                "new_state": f"ORDERED ({quantity} {res['unit']})",
                "outcome": "PO_GENERATED",
                "decision_summary": f"Generated {po_num} with {chosen['supplier_name']} (${total_cost:,.2f})",
            }

        # Enforce direct small-PO authority unless co-signed / finance-routed
        cls.call_tool(
            conn,
            tool_name="create_purchase_request" if total_cost > small_po_cap else "generate_purchase_order",
            module="INVENTORY",
            sim_day=sim_day,
            params={"entity_id": po_num, "task_summary": f"Prepare {po_num} for {quantity}x {res['sku']}"},
            spend_amount_usd=total_cost if total_cost <= small_po_cap else 0.0,
            owner_approval_code=approval_code,
            tokens_estimated=400,
            handler=_create_po,
        )

        # Verify received delivery & update stock
        def _verify_and_stock(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            new_qty = round(float(res["quantity"]) + quantity, 2)
            free_after = new_qty - float(res["reserved_qty"])
            new_status = "AVAILABLE" if free_after >= float(res["min_threshold"]) else "LOW_STOCK"
            c.execute(
                "UPDATE resources SET quantity = ?, status = ?, updated_at = ? WHERE id = ?",
                (new_qty, new_status, ts, res["id"]),
            )
            c.execute(
                "UPDATE purchase_orders SET status = 'VERIFIED', verified_by = ? WHERE id = ?",
                (cls.agent_id, po_id),
            )
            return {
                "entity_id": res["sku"],
                "new_state": f"Stock={new_qty} ({new_status})",
                "outcome": "GOODS_VERIFIED_AND_STOCKED",
                "decision_summary": f"Verified delivery on {po_num}; {res['sku']} stock updated to {new_qty}",
            }

        cls.call_tool(
            conn,
            tool_name="update_inventory",
            module="INVENTORY",
            sim_day=sim_day,
            params={"entity_id": res["sku"], "task_summary": f"Verify goods & update {res['sku']} (+{quantity})"},
            tokens_estimated=320,
            handler=_verify_and_stock,
        )

        po_row = row_to_dict(conn.execute("SELECT * FROM purchase_orders WHERE id = ?", (po_id,)).fetchone())
        updated_res = row_to_dict(conn.execute("SELECT * FROM resources WHERE id = ?", (res["id"],)).fetchone())
        return {"purchase_order": po_row, "supplier_offer": chosen, "resource": updated_res}
