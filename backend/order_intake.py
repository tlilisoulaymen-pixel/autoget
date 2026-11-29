"""Order intake & growth analytics for AUTOGEt.

Order flow (every step is performed by an existing governed agent, nothing is simulated here):
  Owner/customer order -> GROWTH-001 `create_lead` (ToolGateway, audited) -> `needs` row
  -> CEO-001 orchestration: SECURITY-001 scan -> GROWTH-001 analysis -> DELIVERY-001 feasibility
  -> RESOURCE-001 stock -> FINANCE-001 margin + TAX-001 -> project (RESOURCE_ALLOCATION) -> ... -> PAYMENT.
"""

from __future__ import annotations

import json
import math
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.growth.agent import GrowthAgent
from agents.intelligence.agent import IntelligenceAgent
from agents.orchestrator.agent import OrchestratorAgent
from database.db import (
    append_audit_ledger,
    compute_financial_summary,
    row_to_dict,
    rows_to_dicts,
    utc_now_iso,
)
from governance.policies import get_policies_dict

ORDER_CHANNELS: Dict[str, str] = {
    "ORDER_FORM": "Order form",
    "EMAIL": "Customer email",
    "PHONE": "Phone / call-in",
    "MARKETPLACE_RFQ": "Marketplace RFQ",
    "CRM_INBOUND": "CRM inbound",
    "GROWTH_OUTREACH": "Growth outreach",
}
# Channels that count as "growth-sourced": opportunities GROWTH-001 finds or the CRM/marketplace brings in.
GROWTH_CHANNELS = {"MARKETPLACE_RFQ", "CRM_INBOUND", "GROWTH_OUTREACH"}

PIPELINE_STAGES = [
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


# ---------------------------------------------------------------------------
# Catalog
# ---------------------------------------------------------------------------
def _sim_day(conn: sqlite3.Connection) -> int:
    return int(conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()["current_day"])


def _next_numeric_id(conn: sqlite3.Connection, table: str, prefix: str, start: int) -> int:
    row = conn.execute(
        f"SELECT COALESCE(MAX(CAST(SUBSTR(id, ?) AS INTEGER)), ?) AS m FROM {table} WHERE id LIKE ?",
        (len(prefix) + 1, start - 1, f"{prefix}%"),
    ).fetchone()
    return int(row["m"]) + 1


def list_catalog(conn: sqlite3.Connection) -> List[Dict[str, Any]]:
    items = rows_to_dicts(conn.execute("SELECT * FROM product_catalog ORDER BY kind DESC, id").fetchall())
    resources = {r["sku"]: r for r in rows_to_dicts(conn.execute("SELECT * FROM resources").fetchall())}
    floor = float(get_policies_dict(conn).get("MIN_PROJECT_GROSS_MARGIN_PCT", 22.0))
    stats = {
        r["catalog_id"]: r
        for r in rows_to_dicts(
            conn.execute(
                "SELECT catalog_id, COUNT(*) AS orders, COALESCE(SUM(quantity), 0) AS units, "
                "COALESCE(SUM(order_value_usd), 0) AS value FROM customer_orders GROUP BY catalog_id"
            ).fetchall()
        )
    }
    out: List[Dict[str, Any]] = []
    for it in items:
        price, cost = float(it["unit_price_usd"]), float(it["unit_cost_usd"])
        margin = round((price - cost) / price * 100.0, 1)
        # How many units can the current free stock cover for this item?
        max_units: Optional[int] = None
        limiting: Optional[str] = None
        for m in it.get("required_materials", []):
            res = resources.get(m["sku"])
            per_unit = float(m.get("qty_per_unit", 0) or 0)
            if res is None or per_unit <= 0:
                continue
            free = max(0.0, float(res["quantity"]) - float(res["reserved_qty"]))
            cap = int(free // per_unit)
            if max_units is None or cap < max_units:
                max_units, limiting = cap, m["sku"]
        st = stats.get(it["id"], {})
        out.append(
            {
                **it,
                "margin_pct": margin,
                "below_margin_floor": margin < floor,
                "margin_floor_pct": floor,
                "stock_cover_units": max_units,
                "limiting_material": limiting,
                "orders_count": int(st.get("orders", 0)),
                "units_ordered": int(st.get("units", 0)),
                "ordered_value_usd": round(float(st.get("value", 0.0)), 2),
            }
        )
    return out


def create_catalog_item(
    conn: sqlite3.Connection,
    *,
    sku: str,
    name: str,
    kind: str,
    category: str,
    description: str,
    unit_label: str,
    unit_price_usd: float,
    unit_cost_usd: float,
    lead_time_days: int,
    min_order_qty: int,
    max_order_qty: int,
    requested_services: List[str],
    required_materials: List[Dict[str, Any]],
    actor: str,
) -> Dict[str, Any]:
    sku = sku.strip().upper()
    if conn.execute("SELECT 1 FROM product_catalog WHERE sku = ?", (sku,)).fetchone():
        raise ValueError(f"SKU {sku} already exists in the catalog.")
    if unit_cost_usd >= unit_price_usd:
        raise ValueError("Unit cost must be lower than unit price (this would sell at a loss).")
    if max_order_qty < min_order_qty:
        raise ValueError("Maximum order quantity cannot be lower than the minimum.")
    known = {r["sku"] for r in conn.execute("SELECT sku FROM resources").fetchall()}
    clean_mats: List[Dict[str, Any]] = []
    for m in required_materials:
        if m["sku"] not in known:
            raise ValueError(f"Material {m['sku']} is not in inventory (What I Have).")
        clean_mats.append({"sku": m["sku"], "qty_per_unit": float(m["qty_per_unit"])})

    sim_day = _sim_day(conn)
    cid = f"CAT-{_next_numeric_id(conn, 'product_catalog', 'CAT-', 6):03d}"
    conn.execute(
        """
        INSERT INTO product_catalog (
            id, sku, name, kind, category, description, unit_label, unit_price_usd, unit_cost_usd,
            lead_time_days, min_order_qty, max_order_qty, requested_services_json, required_materials_json,
            status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
        """,
        (
            cid, sku, name.strip(), kind, category.strip().upper().replace(" ", "_"), description.strip(),
            unit_label.strip() or "unit", round(unit_price_usd, 2), round(unit_cost_usd, 2), lead_time_days,
            min_order_qty, max_order_qty, json.dumps(requested_services), json.dumps(clean_mats), utc_now_iso(),
        ),
    )
    append_audit_ledger(
        conn,
        sim_day=sim_day,
        module="ORDERS",
        actor=actor,
        action="CATALOG_ITEM_CREATED",
        entity_id=cid,
        previous_state="NONE",
        new_state=f"ACTIVE ({sku} @ ${unit_price_usd:,.2f})",
        reason=f"Owner added {kind.lower()} '{name}' to the sellable catalog.",
        outcome="CREATED",
        permission_check="OWNER_SIGNATURE_VERIFIED",
    )
    return row_to_dict(conn.execute("SELECT * FROM product_catalog WHERE id = ?", (cid,)).fetchone()) or {}


def update_catalog_item(
    conn: sqlite3.Connection,
    *,
    catalog_id: str,
    status: Optional[str],
    unit_price_usd: Optional[float],
    actor: str,
) -> Dict[str, Any]:
    item = row_to_dict(conn.execute("SELECT * FROM product_catalog WHERE id = ?", (catalog_id,)).fetchone())
    if not item:
        raise LookupError("Catalog item not found.")
    new_price = float(unit_price_usd) if unit_price_usd is not None else float(item["unit_price_usd"])
    if new_price <= float(item["unit_cost_usd"]):
        raise ValueError("New price must stay above unit cost.")
    new_status = status or item["status"]
    conn.execute(
        "UPDATE product_catalog SET status = ?, unit_price_usd = ? WHERE id = ?",
        (new_status, round(new_price, 2), catalog_id),
    )
    append_audit_ledger(
        conn,
        sim_day=_sim_day(conn),
        module="ORDERS",
        actor=actor,
        action="CATALOG_ITEM_UPDATED",
        entity_id=catalog_id,
        previous_state=f"{item['status']} @ ${float(item['unit_price_usd']):,.2f}",
        new_state=f"{new_status} @ ${new_price:,.2f}",
        reason="Owner changed catalog availability or list price.",
        outcome="UPDATED",
        permission_check="OWNER_SIGNATURE_VERIFIED",
    )
    return row_to_dict(conn.execute("SELECT * FROM product_catalog WHERE id = ?", (catalog_id,)).fetchone()) or {}


# ---------------------------------------------------------------------------
# Order intake
# ---------------------------------------------------------------------------
def submit_order(
    conn: sqlite3.Connection,
    *,
    catalog_id: str,
    quantity: int,
    customer_id: Optional[str],
    customer_name: Optional[str],
    channel: str,
    requested_deadline_days: int,
    requested_discount_pct: float,
    notes: str,
    submitted_by: str,
    auto_process: bool,
) -> Dict[str, Any]:
    item = row_to_dict(conn.execute("SELECT * FROM product_catalog WHERE id = ?", (catalog_id,)).fetchone())
    if not item:
        raise LookupError("Catalog item not found.")
    if item["status"] != "ACTIVE":
        raise ValueError(f"{item['name']} is paused and cannot be ordered.")
    if channel not in ORDER_CHANNELS:
        raise ValueError(f"Unknown order channel: {channel}.")
    if not (int(item["min_order_qty"]) <= quantity <= int(item["max_order_qty"])):
        raise ValueError(
            f"Quantity must be between {item['min_order_qty']} and {item['max_order_qty']} for {item['name']}."
        )

    partner: Optional[Dict[str, Any]] = None
    if customer_id:
        partner = row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (customer_id,)).fetchone())
        if not partner or partner["partner_type"] != "CUSTOMER":
            raise ValueError("Selected customer does not exist.")
        if partner["status"] != "ACTIVE" or partner["kyc_status"] in {"FLAGGED", "SANCTION_REVIEW"}:
            raise ValueError(
                f"{partner['name']} cannot place orders (status {partner['status']}, KYB {partner['kyc_status']})."
            )
        cust_name = partner["name"]
    else:
        cust_name = (customer_name or "").strip()
        if len(cust_name) < 2:
            raise ValueError("Enter a customer name or choose an existing customer.")

    sim_day = _sim_day(conn)
    materials = [
        {"sku": m["sku"], "qty": max(1, math.ceil(float(m["qty_per_unit"]) * quantity))}
        for m in item.get("required_materials", [])
    ]
    order_value = round(quantity * float(item["unit_price_usd"]), 2)
    est_cost = round(quantity * float(item["unit_cost_usd"]), 2)
    list_margin = round((order_value - est_cost) / order_value * 100.0, 2)
    lead = int(item["lead_time_days"])
    urgency = "CRITICAL" if requested_deadline_days <= 3 else "HIGH" if requested_deadline_days < lead else "MEDIUM"
    if requested_deadline_days >= lead * 2:
        urgency = "LOW"
    origin = "GROWTH_OUTREACH" if channel == "GROWTH_OUTREACH" else "INBOUND"

    need_no = _next_numeric_id(conn, "needs", "NEED-", 206)
    need_id = f"NEED-{need_no}"
    order_no = _next_numeric_id(conn, "customer_orders", "ORD-", 1001)
    order_id = f"ORD-{order_no}"
    title = f"{item['name']} ({quantity} {item['unit_label']}{'s' if quantity != 1 else ''})"
    raw_message = (
        f"Order {order_id} via {ORDER_CHANNELS[channel]}: {quantity} x {item['name']} for {cust_name}, "
        f"requested delivery in {requested_deadline_days} days."
        + (f" Customer note: {notes.strip()}" if notes.strip() else "")
    )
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
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNTRUSTED_EXTERNAL', ?, 95.0, ?, 'ACCEPT', ?, 'NEW', ?)
            """,
            (
                need_id, sim_day, customer_id, cust_name, title, item["category"],
                f"{item['description']} Catalog SKU {item['sku']} x {quantity}.",
                json.dumps(item["requested_services"]), json.dumps(materials), order_value, est_cost, list_margin,
                urgency, channel, raw_message, "PTN-SUP-01",
                f"Catalog list margin {list_margin:.1f}%; awaiting zero-trust scan and agent analysis.", ts,
            ),
        )
        c.execute(
            """
            INSERT INTO customer_orders (
                id, order_code, sim_day, catalog_id, quantity, customer_id, customer_name, channel, origin,
                requested_deadline_days, requested_discount_pct, order_value_usd, estimated_cost_usd,
                list_margin_pct, notes, need_id, last_result, last_result_detail, submitted_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?, ?, ?)
            """,
            (
                order_id, order_id, sim_day, catalog_id, quantity, customer_id, cust_name, channel, origin,
                requested_deadline_days, requested_discount_pct, order_value, est_cost, list_margin,
                notes.strip(), need_id, "Registered by GROWTH-001; waiting for agent workflow.", submitted_by, ts, ts,
            ),
        )
        return {
            "entity_id": order_id,
            "new_state": f"RECEIVED (${order_value:,.2f})",
            "outcome": "ORDER_REGISTERED",
            "financial_impact_usd": order_value,
            "decision_summary": f"Registered {order_id} -> {need_id} ({cust_name}, ${order_value:,.0f})",
        }

    GrowthAgent.call_tool(
        conn,
        tool_name="create_lead",
        module="ORDERS",
        sim_day=sim_day,
        params={"entity_id": order_id, "task_summary": f"Order intake {order_id}: {title} for {cust_name}"},
        tokens_estimated=300,
        handler=_insert,
    )

    result: Optional[Dict[str, Any]] = None
    if auto_process:
        result = process_order(conn, order_id=order_id)
    return {"order": get_order(conn, order_id), "workflow_result": result}


def process_order(
    conn: sqlite3.Connection,
    *,
    order_id: str,
    requested_discount_pct: Optional[float] = None,
    requested_deadline_days: Optional[int] = None,
) -> Dict[str, Any]:
    order = row_to_dict(conn.execute("SELECT * FROM customer_orders WHERE id = ?", (order_id,)).fetchone())
    if not order:
        raise LookupError("Order not found.")
    need = row_to_dict(conn.execute("SELECT * FROM needs WHERE id = ?", (order["need_id"],)).fetchone())
    if not need:
        raise LookupError("Linked need not found.")
    if need["status"] == "CONVERTED":
        raise ValueError(f"{order_id} already became a project.")
    if need["status"] == "REJECTED":
        raise ValueError(f"{order_id} was rejected and is closed.")

    discount = float(order["requested_discount_pct"] if requested_discount_pct is None else requested_discount_pct)
    deadline = int(order["requested_deadline_days"] if requested_deadline_days is None else requested_deadline_days)
    sim_day = _sim_day(conn)

    result = OrchestratorAgent.coordinate_need_to_project(
        conn,
        sim_day=sim_day,
        need_id=order["need_id"],
        requested_discount_pct=discount,
        requested_deadline_days=deadline,
    )
    status = str(result.get("status", "UNKNOWN"))
    project = result.get("project") or {}
    detail = {
        "PROJECT_CREATED": f"Project {project.get('id')} launched at ${float(project.get('quoted_price_usd', 0)):,.2f}.",
        "BLOCKED_BY_SECURITY": "SECURITY-001 flagged the order text as an injection / forged-authority attempt.",
        "DEADLINE_RENEGOTIATED": "DELIVERY-001 refused the requested date; a realistic lead time was counter-proposed.",
        "REJECTED_LOW_MARGIN": "FINANCE-001 vetoed: the price would break the minimum margin floor.",
        "ESCALATED_TO_OWNER": "Discount above policy: waiting for owner approval in Governance.",
    }.get(status, status)
    conn.execute(
        "UPDATE customer_orders SET last_result = ?, last_result_detail = ?, requested_discount_pct = ?, "
        "requested_deadline_days = ?, updated_at = ? WHERE id = ?",
        (status, detail, discount, deadline, utc_now_iso(), order_id),
    )
    return result


def _flow_stage(order: Dict[str, Any], need: Dict[str, Any], project: Optional[Dict[str, Any]], invoice: Optional[Dict[str, Any]]) -> str:
    if need["status"] == "REJECTED":
        return "BLOCKED_BY_SECURITY" if order["last_result"] == "BLOCKED_BY_SECURITY" else "REJECTED"
    if need["status"] == "CONVERTED" and project:
        if invoice and invoice["status"] == "PAID":
            return "PAYMENT"
        return project["lifecycle_stage"]
    if order["last_result"] == "ESCALATED_TO_OWNER":
        return "APPROVAL"
    if order["last_result"] == "DEADLINE_RENEGOTIATED":
        return "QUOTATION"
    return {"NEW": "CUSTOMER_REQUEST", "ANALYZING": "ANALYSIS", "QUOTED": "QUOTATION"}.get(need["status"], "CUSTOMER_REQUEST")


def _order_view(conn: sqlite3.Connection, order: Dict[str, Any]) -> Dict[str, Any]:
    need = row_to_dict(conn.execute("SELECT * FROM needs WHERE id = ?", (order["need_id"],)).fetchone()) or {}
    project = row_to_dict(conn.execute("SELECT * FROM projects WHERE need_id = ?", (order["need_id"],)).fetchone())
    invoice = None
    if project:
        invoice = row_to_dict(
            conn.execute(
                "SELECT * FROM invoices WHERE project_id = ? AND direction = 'RECEIVABLE' ORDER BY id DESC LIMIT 1",
                (project["id"],),
            ).fetchone()
        )
    item = row_to_dict(conn.execute("SELECT sku, name, kind, unit_label FROM product_catalog WHERE id = ?", (order["catalog_id"],)).fetchone()) or {}
    stage = _flow_stage(order, need, project, invoice) if need else "CUSTOMER_REQUEST"
    closed = stage in {"BLOCKED_BY_SECURITY", "REJECTED"}
    return {
        **order,
        "item": item,
        "flow_stage": stage,
        "closed": closed,
        "need_status": need.get("status"),
        "ai_recommendation": need.get("ai_recommendation"),
        "ai_rationale": need.get("ai_rationale"),
        "agreed_price_usd": project["quoted_price_usd"] if project else None,
        "final_discount_pct": project["discount_pct"] if project else None,
        "final_margin_pct": project["profitability_pct"] if project else None,
        "project": (
            {
                "id": project["id"],
                "status": project["status"],
                "lifecycle_stage": project["lifecycle_stage"],
                "progress_pct": project["progress_pct"],
                "deadline_day": project["deadline_day"],
            }
            if project
            else None
        ),
        "invoice": (
            {"invoice_number": invoice["invoice_number"], "status": invoice["status"], "total_usd": invoice["total_usd"]}
            if invoice
            else None
        ),
        "can_process": (not closed) and need.get("status") in {"NEW", "ANALYZING", "QUOTED"},
    }


def get_order(conn: sqlite3.Connection, order_id: str) -> Dict[str, Any]:
    order = row_to_dict(conn.execute("SELECT * FROM customer_orders WHERE id = ?", (order_id,)).fetchone())
    if not order:
        raise LookupError("Order not found.")
    return _order_view(conn, order)


def list_orders(conn: sqlite3.Connection) -> Dict[str, Any]:
    orders = [
        _order_view(conn, o)
        for o in rows_to_dicts(conn.execute("SELECT * FROM customer_orders ORDER BY CAST(SUBSTR(id, 5) AS INTEGER) DESC").fetchall())
    ]
    stage_counts: Dict[str, int] = {}
    for o in orders:
        stage_counts[o["flow_stage"]] = stage_counts.get(o["flow_stage"], 0) + 1
    open_orders = [o for o in orders if not o["closed"] and o["flow_stage"] != "PAYMENT"]
    customers = rows_to_dicts(
        conn.execute(
            "SELECT id, name, country, kyc_status, status FROM partners WHERE partner_type = 'CUSTOMER' ORDER BY name"
        ).fetchall()
    )
    return {
        "catalog": list_catalog(conn),
        "orders": orders,
        "customers": customers,
        "channels": [{"key": k, "label": v, "growth_sourced": k in GROWTH_CHANNELS} for k, v in ORDER_CHANNELS.items()],
        "stages": PIPELINE_STAGES,
        "summary": {
            "total_orders": len(orders),
            "open_orders": len(open_orders),
            "open_value_usd": round(sum(float(o["order_value_usd"]) for o in open_orders), 2),
            "won_orders": sum(1 for o in orders if o["project"]),
            "closed_orders": sum(1 for o in orders if o["closed"]),
            "stage_counts": stage_counts,
        },
    }


# ---------------------------------------------------------------------------
# Growth generation analytics (everything below is computed from the live database)
# ---------------------------------------------------------------------------
def growth_overview(conn: sqlite3.Connection) -> Dict[str, Any]:
    fin = compute_financial_summary(conn)
    current_day = int(fin["current_day"])
    needs = rows_to_dicts(conn.execute("SELECT * FROM needs").fetchall())
    projects = rows_to_dicts(conn.execute("SELECT * FROM projects WHERE status != 'CANCELLED'").fetchall())
    invoices = rows_to_dicts(conn.execute("SELECT * FROM invoices WHERE direction = 'RECEIVABLE'").fetchall())
    proj_by_need = {p["need_id"]: p for p in projects if p.get("need_id")}
    paid_projects = {i["project_id"] for i in invoices if i["status"] == "PAID" and i.get("project_id")}
    issued_projects = {i["project_id"] for i in invoices if i.get("project_id")}

    open_statuses = {"NEW", "ANALYZING", "QUOTED"}
    open_needs = [n for n in needs if n["status"] in open_statuses]
    converted = [n for n in needs if n["status"] == "CONVERTED"]
    rejected = [n for n in needs if n["status"] == "REJECTED"]
    pipeline_value = round(sum(float(n["estimated_budget_usd"]) for n in open_needs), 2)
    bookings_value = round(sum(float(p["quoted_price_usd"]) for p in projects), 2)
    decided = len(converted) + len(rejected)

    # Funnel: every count is a real row count.
    won_prices = [float(proj_by_need[n["id"]]["quoted_price_usd"]) for n in converted if n["id"] in proj_by_need]
    funnel = [
        {"stage": "Leads captured", "count": len(needs), "value_usd": round(sum(float(n["estimated_budget_usd"]) for n in needs), 2)},
        {
            "stage": "Analyzed by agents",
            "count": sum(1 for n in needs if n["status"] != "NEW"),
            "value_usd": round(sum(float(n["estimated_budget_usd"]) for n in needs if n["status"] != "NEW"), 2),
        },
        {"stage": "Won (project launched)", "count": len(converted), "value_usd": round(sum(won_prices), 2)},
        {
            "stage": "Invoiced",
            "count": sum(1 for n in converted if proj_by_need.get(n["id"], {}).get("id") in issued_projects),
            "value_usd": round(
                sum(float(i["total_usd"]) for i in invoices if i.get("project_id") in {p["id"] for p in proj_by_need.values()}), 2
            ),
        },
        {
            "stage": "Cash collected",
            "count": sum(1 for n in converted if proj_by_need.get(n["id"], {}).get("id") in paid_projects),
            "value_usd": round(
                sum(float(i["total_usd"]) for i in invoices if i["status"] == "PAID" and i.get("project_id") in {p["id"] for p in proj_by_need.values()}), 2
            ),
        },
    ]

    # Channel attribution
    channels: Dict[str, Dict[str, Any]] = {}
    for n in needs:
        ch = channels.setdefault(
            n["source_channel"],
            {"channel": n["source_channel"], "leads": 0, "open": 0, "won": 0, "rejected": 0, "pipeline_usd": 0.0, "won_usd": 0.0},
        )
        ch["leads"] += 1
        if n["status"] in open_statuses:
            ch["open"] += 1
            ch["pipeline_usd"] += float(n["estimated_budget_usd"])
        elif n["status"] == "CONVERTED":
            ch["won"] += 1
            ch["won_usd"] += float(proj_by_need.get(n["id"], {}).get("quoted_price_usd", 0.0))
        elif n["status"] == "REJECTED":
            ch["rejected"] += 1
    channel_rows = []
    for ch in channels.values():
        ch["pipeline_usd"] = round(ch["pipeline_usd"], 2)
        ch["won_usd"] = round(ch["won_usd"], 2)
        ch["label"] = ORDER_CHANNELS.get(ch["channel"], ch["channel"].replace("_", " ").title())
        ch["growth_sourced"] = ch["channel"] in GROWTH_CHANNELS
        ch["win_rate_pct"] = round(ch["won"] / (ch["won"] + ch["rejected"]) * 100.0, 1) if (ch["won"] + ch["rejected"]) else None
        channel_rows.append(ch)
    channel_rows.sort(key=lambda c: (c["won_usd"] + c["pipeline_usd"]), reverse=True)
    growth_sourced_leads = sum(c["leads"] for c in channel_rows if c["growth_sourced"])
    growth_sourced_won = round(sum(c["won_usd"] for c in channel_rows if c["growth_sourced"]), 2)

    # Daily cumulative series (actual figures only)
    forecast = IntelligenceAgent.generate_forecasts_and_insights(conn, horizon_days=14)
    actual_rev_by_day = {h["day"]: h["actual_revenue"] for h in forecast["series"] if not h.get("is_forecast")}
    series: List[Dict[str, Any]] = []
    cum_pipe = cum_book = cum_cash = 0.0
    for d in range(1, current_day + 1):
        new_pipe = sum(float(n["estimated_budget_usd"]) for n in needs if int(n["sim_day"]) == d)
        booked = sum(float(p["quoted_price_usd"]) for p in projects if int(p["start_day"]) == d)
        cash = float(actual_rev_by_day.get(d, 0.0))
        cum_pipe, cum_book, cum_cash = cum_pipe + new_pipe, cum_book + booked, cum_cash + cash
        series.append(
            {
                "day": d,
                "label": f"Day {d}",
                "new_pipeline_usd": round(new_pipe, 2),
                "bookings_usd": round(booked, 2),
                "cash_collected_usd": round(cash, 2),
                "cumulative_leads_usd": round(cum_pipe, 2),
                "cumulative_bookings_usd": round(cum_book, 2),
                "cumulative_cash_usd": round(cum_cash, 2),
            }
        )

    def _window(lo: int, hi: int) -> float:
        return sum(float(p["quoted_price_usd"]) for p in projects if lo <= int(p["start_day"]) <= hi)

    this_w = _window(max(1, current_day - 6), current_day)
    prev_w = _window(max(1, current_day - 13), current_day - 7) if current_day > 7 else 0.0
    wow = round((this_w - prev_w) / prev_w * 100.0, 1) if prev_w > 0 else None

    # Customers
    cust_book: Dict[str, float] = {}
    for p in projects:
        cust_book[p["customer_name"]] = cust_book.get(p["customer_name"], 0.0) + float(p["quoted_price_usd"])
    top_customers = sorted(
        ({"customer": k, "bookings_usd": round(v, 2), "share_pct": round(v / bookings_value * 100.0, 1) if bookings_value else 0.0} for k, v in cust_book.items()),
        key=lambda x: x["bookings_usd"],
        reverse=True,
    )

    # Recommendations (rule-based, each with its evidence)
    recs: List[Dict[str, Any]] = []
    ranked = sorted(
        (n for n in open_needs if n["ai_recommendation"] != "REJECT"),
        key=lambda n: float(n["estimated_budget_usd"]) * float(n["estimated_margin_pct"]) / 100.0,
        reverse=True,
    )
    for n in ranked[:3]:
        profit = float(n["estimated_budget_usd"]) - float(n["estimated_cost_usd"])
        recs.append(
            {
                "kind": "CHASE_LEAD",
                "title": f"Close {n['id']} — {n['customer_name']}",
                "detail": f"{n['title']}: expected gross profit ${profit:,.0f} at {float(n['estimated_margin_pct']):.1f}% margin.",
                "evidence": f"Open lead, agent verdict {n['ai_recommendation']}, urgency {n['urgency']}.",
                "target_page": "needs",
            }
        )
    catalog = list_catalog(conn)
    active_items = [c for c in catalog if c["status"] == "ACTIVE"]
    if active_items:
        best = max(active_items, key=lambda c: c["margin_pct"])
        recs.append(
            {
                "kind": "PROMOTE_PRODUCT",
                "title": f"Lead with {best['name']}",
                "detail": f"Highest list margin in the catalog: {best['margin_pct']:.1f}% (${float(best['unit_price_usd']):,.0f} price vs ${float(best['unit_cost_usd']):,.0f} cost per {best['unit_label']}).",
                "evidence": f"{best['orders_count']} order(s) so far for this item.",
                "target_page": "order-intake",
            }
        )
    for c in active_items:
        if c["stock_cover_units"] is not None and c["stock_cover_units"] < int(c["min_order_qty"]) * 2:
            recs.append(
                {
                    "kind": "FIX_CAPACITY",
                    "title": f"Restock {c['limiting_material']} before selling more {c['sku']}",
                    "detail": f"Free stock covers only {c['stock_cover_units']} {c['unit_label']}(s); minimum order is {c['min_order_qty']}.",
                    "evidence": "Computed from free stock (quantity minus reserved) in What I Have.",
                    "target_page": "inventory",
                }
            )
    if top_customers and bookings_value and top_customers[0]["share_pct"] >= 50.0 and len(top_customers) > 1:
        recs.append(
            {
                "kind": "DIVERSIFY",
                "title": f"{top_customers[0]['customer']} is {top_customers[0]['share_pct']:.0f}% of bookings",
                "detail": "Concentration risk: open more accounts through outreach and marketplace RFQs.",
                "evidence": f"{len(top_customers)} customers have bookings.",
                "target_page": "partners",
            }
        )
    open_customer_ids = {n["customer_id"] for n in open_needs if n.get("customer_id")}
    repeat = [n for n in converted if n.get("customer_id") and n["customer_id"] not in open_customer_ids]
    seen: set = set()
    for n in repeat:
        if n["customer_id"] in seen:
            continue
        seen.add(n["customer_id"])
        recs.append(
            {
                "kind": "REPEAT_ORDER",
                "title": f"Re-engage {n['customer_name']}",
                "detail": "Won customer with no open lead — send a repeat-order proposal.",
                "evidence": f"Previous win: {n['id']}.",
                "target_page": "order-intake",
            }
        )
        if len(seen) >= 2:
            break

    agent = row_to_dict(conn.execute("SELECT * FROM agents WHERE id = 'GROWTH-001'").fetchone()) or {}
    cost = float(agent.get("operating_cost_usd", 0.0))
    recent = rows_to_dicts(
        conn.execute("SELECT * FROM audit_ledger WHERE actor = 'GROWTH-001' ORDER BY id DESC LIMIT 8").fetchall()
    )

    return {
        "current_day": current_day,
        "kpis": {
            "leads_total": len(needs),
            "open_leads": len(open_needs),
            "pipeline_value_usd": pipeline_value,
            "won_count": len(converted),
            "rejected_count": len(rejected),
            "bookings_value_usd": bookings_value,
            "bookings_count": len(projects),
            "cash_collected_usd": float(fin["total_revenue"]),
            "pending_receivables_usd": float(fin["pending_receivables"]),
            "win_rate_pct": round(len(converted) / decided * 100.0, 1) if decided else None,
            "lead_to_win_pct": round(len(converted) / len(needs) * 100.0, 1) if needs else None,
            "avg_won_margin_pct": round(sum(float(p["profitability_pct"]) for p in projects) / len(projects), 1) if projects else None,
            "avg_deal_size_usd": round(bookings_value / len(projects), 2) if projects else None,
            "bookings_last_7d_usd": round(this_w, 2),
            "bookings_prev_7d_usd": round(prev_w, 2),
            "bookings_wow_pct": wow,
            "growth_sourced_leads": growth_sourced_leads,
            "growth_sourced_won_usd": growth_sourced_won,
        },
        "funnel": funnel,
        "channels": channel_rows,
        "series": series,
        "top_customers": top_customers[:6],
        "recommendations": recs,
        "forecast": {
            "is_forecast": True,
            "horizon_days": 14,
            "projected_monthly_revenue_usd": forecast.get("projected_monthly_revenue"),
            "projected_horizon_cash_usd": forecast.get("projected_horizon_cash"),
            "note": "AI estimate from the open pipeline and run-rate. Not a guaranteed figure.",
        },
        "growth_agent": {
            "id": "GROWTH-001",
            "name": agent.get("name"),
            "status": agent.get("status"),
            "current_task": agent.get("current_task"),
            "decisions_count": agent.get("decisions_count"),
            "success_rate": agent.get("success_rate"),
            "tokens_used": agent.get("tokens_used"),
            "operating_cost_usd": cost,
            "bookings_per_usd_of_agent_cost": round(bookings_value / cost, 1) if cost > 0 else None,
        },
        "recent_activity": recent,
    }
