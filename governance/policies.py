"""Written Company Policies, Simulation Tax Handbook, and 8-Agent Authority Matrix for AUTOGEt."""

from __future__ import annotations

import json
import sqlite3
from typing import Any, Dict, List

from database.db import append_audit_ledger, row_to_dict, rows_to_dicts, utc_now_iso

# Official Simulation Tax & Policy Handbook (Used by TAX-001 TaxGuard & FINANCE-001)
SIMULATION_TAX_HANDBOOK: Dict[str, Dict[str, Any]] = {
    "DOMESTIC_STANDARD": {
        "rule_ref": "SIM-TAX-HB-101",
        "vat_rate_pct": 20.0,
        "description": "Domestic B2B/B2C sales within home jurisdiction (France) or cross-border EU sales lacking a verified EU VAT ID.",
        "mandatory_fields": ["invoice_number", "partner_name", "subtotal_usd", "vat_rate_pct", "vat_amount_usd", "submitted_iban"],
        "filing_period_days": 15,
    },
    "EU_REVERSE_CHARGE": {
        "rule_ref": "SIM-TAX-HB-202",
        "vat_rate_pct": 0.0,
        "description": "Cross-border intra-EU B2B supply with a verified 2-letter EU VAT registration ID (e.g., DE, DK, NL, BE, EE).",
        "mandatory_fields": ["invoice_number", "partner_name", "vat_id", "subtotal_usd", "submitted_iban"],
        "filing_period_days": 15,
    },
    "EXPORT_ZERO_RATED": {
        "rule_ref": "SIM-TAX-HB-303",
        "vat_rate_pct": 0.0,
        "description": "Verified non-EU export or Swiss (CHE) cross-border B2B supply accompanied by customs/export commercial reference.",
        "mandatory_fields": ["invoice_number", "partner_name", "vat_id", "subtotal_usd", "submitted_iban"],
        "filing_period_days": 30,
    },
}

DEFAULT_POLICIES: Dict[str, Dict[str, Any]] = {
    "MAX_AUTONOMOUS_PURCHASE_USD": {
        "title": "Max Autonomous Procurement Limit",
        "category": "FINANCE",
        "value": 12000.0,
        "description": "Maximum supplier payment or PO commitment FINANCE-001 / RESOURCE-001 may execute without Owner escalation.",
    },
    "MAX_RESOURCE_SMALL_PO_USD": {
        "title": "Resource Agent Direct PO Limit",
        "category": "PROCUREMENT",
        "value": 4500.0,
        "description": "Maximum small replenishment order RESOURCE-001 may initiate directly before FINANCE-001 co-sign.",
    },
    "MAX_AUTONOMOUS_DISCOUNT_PCT": {
        "title": "Max Autonomous Commercial Discount",
        "category": "SALES",
        "value": 10.0,
        "description": "Maximum discount GROWTH-001 can offer without FINANCE-001 + CEO-001 review. Above 18% requires Owner approval.",
    },
    "MAX_ESCALATION_DISCOUNT_PCT": {
        "title": "Board Escalation Discount Threshold",
        "category": "SALES",
        "value": 18.0,
        "description": "Any customer discount above this percentage must be escalated to the Human Owner.",
    },
    "MIN_PROJECT_GROSS_MARGIN_PCT": {
        "title": "Minimum Gross Margin Policy",
        "category": "FINANCE",
        "value": 22.0,
        "description": "Minimum acceptable project gross margin. FINANCE-001 vetoes quotations below this floor.",
    },
    "MAX_AUTONOMOUS_REFUND_USD": {
        "title": "Max Autonomous Refund Authority",
        "category": "FINANCE",
        "value": 2500.0,
        "description": "Refunds above $2,500 or lacking verified QA defect evidence require Human Owner authorization.",
    },
    "REQUIRE_DUAL_VERIFICATION_BANK_CHANGE": {
        "title": "Zero-Trust Supplier Bank Detail Verification",
        "category": "SECURITY",
        "value": True,
        "description": "Blocks invoices or emails requesting IBAN/bank changes unless matched in verified KYB registry or approved by Owner.",
    },
    "IOT_CRITICAL_ACTUATOR_REQUIRES_HUMAN": {
        "title": "Human-in-the-Loop Industrial Actuator Gate",
        "category": "IOT_SAFETY",
        "value": True,
        "description": "Requires explicit Owner authorization before executing ISOLATE_DEVICE, EMERGENCY_SHUTDOWN, FIRE_SUPPRESSION, or PERIMETER_LOCK.",
    },
    "AML_STRUCTURING_THRESHOLD_USD": {
        "title": "AML Reporting & Structuring Threshold",
        "category": "COMPLIANCE",
        "value": 10000.0,
        "description": "Monitors split transfers ($8,000-$9,999) across linked accounts and refund layering loops; drafts SAR without tipping off.",
    },
    "STANDARD_VAT_RATE_PCT": {
        "title": "Simulation Handbook Domestic VAT Rate",
        "category": "TAX_COMPLIANCE",
        "value": 20.0,
        "description": "Official Simulation Tax Handbook standard VAT rate (SIM-TAX-HB-101); TAX-001 blocks non-compliant invoices.",
    },
    "AGENT_DAILY_TOKEN_COST_CAP_USD": {
        "title": "Daily Per-Agent Model Spend Circuit Breaker",
        "category": "GOVERNANCE",
        "value": 85.0,
        "description": "Halts runaway retry loops if an agent's daily simulated model/tool spend exceeds this cap.",
    },
}

DEFAULT_PERMISSION_MATRIX: List[Dict[str, Any]] = [
    {"action_key": "CREATE_LEADS", "action_label": "Create leads", "ceo_perm": "DELEGATE", "growth_perm": "YES", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "NO", "security_perm": "NO", "intelligence_perm": "RECOMMEND", "tax_perm": "NO", "owner_required": 0},
    {"action_key": "GENERATE_QUOTES", "action_label": "Generate quotes", "ceo_perm": "COORDINATE", "growth_perm": "YES", "delivery_perm": "ESTIMATE", "resource_perm": "NO", "finance_perm": "VALIDATE", "security_perm": "SCREEN", "intelligence_perm": "ANALYZE", "tax_perm": "VALIDATE_TAX", "owner_required": 0},
    {"action_key": "CREATE_PROJECTS", "action_label": "Create projects", "ceo_perm": "YES", "growth_perm": "REQUEST", "delivery_perm": "YES", "resource_perm": "SUPPORT", "finance_perm": "VALIDATE", "security_perm": "SCREEN", "intelligence_perm": "ANALYZE", "tax_perm": "NO", "owner_required": 0},
    {"action_key": "RESERVE_INVENTORY", "action_label": "Reserve inventory", "ceo_perm": "COORDINATE", "growth_perm": "NO", "delivery_perm": "REQUEST", "resource_perm": "YES", "finance_perm": "BUDGET_CHECK", "security_perm": "SCREEN", "intelligence_perm": "ANALYZE", "tax_perm": "NO", "owner_required": 0},
    {"action_key": "CREATE_PURCHASE_REQUESTS", "action_label": "Create purchase requests", "ceo_perm": "COORDINATE", "growth_perm": "NO", "delivery_perm": "REQUEST", "resource_perm": "YES", "finance_perm": "VALIDATE", "security_perm": "SCREEN", "intelligence_perm": "RECOMMEND", "tax_perm": "VALIDATE_VAT", "owner_required": 0},
    {"action_key": "RECORD_PAYMENTS", "action_label": "Record payments", "ceo_perm": "NO", "growth_perm": "NO", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "YES", "security_perm": "SCREEN", "intelligence_perm": "NO", "tax_perm": "RECONCILE", "owner_required": 0},
    {"action_key": "BLOCK_SUSPICIOUS_PAYMENTS", "action_label": "Block suspicious payments", "ceo_perm": "NO", "growth_perm": "NO", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "POLICY", "security_perm": "FLAG_BLOCK", "intelligence_perm": "ALERT", "tax_perm": "BLOCK_TAX", "owner_required": 0},
    {"action_key": "CHANGE_BANK_DETAILS", "action_label": "Change bank details", "ceo_perm": "NO", "growth_perm": "NO", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "NO", "security_perm": "VERIFY_ONLY", "intelligence_perm": "NO", "tax_perm": "NO", "owner_required": 1},
    {"action_key": "EXECUTE_SENSITIVE_IOT", "action_label": "Execute sensitive IoT actions", "ceo_perm": "REQUEST", "growth_perm": "NO", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "NO", "security_perm": "RECOMMEND", "intelligence_perm": "NO", "tax_perm": "NO", "owner_required": 1},
    {"action_key": "GENERATE_FORECASTS", "action_label": "Generate forecasts", "ceo_perm": "ANALYZE", "growth_perm": "SALES", "delivery_perm": "PROJECTS", "resource_perm": "STOCK", "finance_perm": "FINANCE", "security_perm": "RISK", "intelligence_perm": "YES", "tax_perm": "FILINGS", "owner_required": 0},
    {"action_key": "VALIDATE_TAX_COMPLIANCE", "action_label": "Validate tax & VAT compliance", "ceo_perm": "MONITOR", "growth_perm": "NO", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "CONSULT", "security_perm": "NO", "intelligence_perm": "NO", "tax_perm": "YES", "owner_required": 0},
    {"action_key": "CHANGE_POLICIES", "action_label": "Change written policies", "ceo_perm": "REQUEST", "growth_perm": "NO", "delivery_perm": "NO", "resource_perm": "NO", "finance_perm": "NO", "security_perm": "RECOMMEND", "intelligence_perm": "NO", "tax_perm": "RECOMMEND", "owner_required": 1},
]

# Complete Dedicated Tool Registry & Spending Limits across all 8 Specialized Agents (AGENT 0..AGENT 7)
AGENT_AUTHORITY_MATRIX: Dict[str, Dict[str, Any]] = {
    "CEO-001": {
        "allowed_tools": [
            "get_company_overview",
            "get_cash_position",
            "get_revenue_summary",
            "get_expense_summary",
            "get_active_projects",
            "get_agent_status",
            "get_pending_tasks",
            "create_task",
            "assign_task",
            "update_task_priority",
            "request_agent_analysis",
            "compare_agent_recommendations",
            "resolve_agent_conflict",
            "create_escalation",
            "generate_executive_report",
            "update_company_strategy",
            "create_company_alert",
            "get_policy",
            # Legacy compatibility aliases
            "delegate_task",
            "resolve_conflict",
            "approve_internal_proposal",
            "escalate_to_owner",
            "update_company_priority",
        ],
        "max_spend_usd": 0.0,
        "budget_limit_usd": 400.0,
    },
    "GROWTH-001": {
        "allowed_tools": [
            "get_customer_list",
            "get_customer_profile",
            "search_crm",
            "create_lead",
            "score_lead",
            "classify_customer_request",
            "extract_customer_requirements",
            "request_feasibility_check",
            "request_cost_estimate",
            "calculate_quotation",
            "generate_quotation",
            "apply_authorized_discount",
            "send_simulated_message",
            "schedule_follow_up",
            "record_customer_feedback",
            "create_sales_opportunity",
            "get_sales_pipeline",
            "generate_sales_report",
            # Aliases
            "scan_market_leads",
            "analyze_customer_need",
            "draft_quotation",
            "propose_discount",
            "send_customer_communication",
        ],
        "max_spend_usd": 0.0,
        "budget_limit_usd": 350.0,
    },
    "DELIVERY-001": {
        "allowed_tools": [
            "create_project",
            "get_project",
            "break_project_into_tasks",
            "create_project_milestone",
            "evaluate_project_feasibility",
            "calculate_project_duration",
            "request_inventory_check",
            "reserve_resource",
            "release_resource",
            "create_execution_task",
            "update_project_progress",
            "record_task_completion",
            "detect_project_delay",
            "recalculate_delivery_estimate",
            "perform_quality_check",
            "create_defect_report",
            "verify_project_completion",
            "create_delivery_certificate",
            "generate_project_report",
            # Aliases
            "check_resource_feasibility",
            "allocate_project_resources",
            "advance_project_stage",
            "run_quality_verification",
            "request_procurement",
            "inspect_iot_telemetry",
        ],
        "max_spend_usd": 0.0,
        "budget_limit_usd": 350.0,
    },
    "RESOURCE-001": {
        "allowed_tools": [
            "get_inventory",
            "get_inventory_item",
            "get_available_stock",
            "get_reserved_stock",
            "calculate_stock_valuation",
            "check_resource_availability",
            "predict_resource_shortage",
            "search_suppliers",
            "get_supplier_profile",
            "compare_supplier_offers",
            "calculate_procurement_cost",
            "create_purchase_request",
            "generate_purchase_order",
            "request_procurement_approval",
            "record_supplier_delivery",
            "verify_received_goods",
            "update_inventory",
            "evaluate_supplier_performance",
            "generate_inventory_report",
        ],
        "max_spend_usd": 4500.0,
        "budget_limit_usd": 300.0,
    },
    "FINANCE-001": {
        "allowed_tools": [
            "get_financial_overview",
            "get_cash_balance",
            "get_reserved_cash",
            "get_receivables",
            "get_payables",
            "calculate_cash_runway",
            "calculate_project_profitability",
            "calculate_profit_margin",
            "validate_expense",
            "approve_authorized_expense",
            "create_invoice",
            "validate_invoice",
            "verify_payment",
            "record_simulated_payment",
            "detect_duplicate_payment",
            "create_ledger_entry",
            "reconcile_invoice",
            "reconcile_account",
            "calculate_simulated_vat",
            "check_tax_deadlines",
            "generate_tax_report",
            "forecast_cash_flow",
            "generate_income_statement",
            "generate_balance_sheet",
            "generate_financial_report",
            # Aliases
            "evaluate_profitability",
            "issue_invoice",
            "verify_and_pay_invoice",
            "record_incoming_payment",
            "execute_procurement_order",
            "process_refund",
            "run_aml_compliance_scan",
            "file_tax_compliance_check",
            "escalate_to_owner",
        ],
        "max_spend_usd": 12000.0,
        "budget_limit_usd": 380.0,
    },
    "SECURITY-001": {
        "allowed_tools": [
            "scan_untrusted_content",
            "detect_prompt_injection",
            "verify_approval",
            "validate_agent_identity",
            "check_tool_permission",
            "detect_privilege_escalation",
            "inspect_invoice",
            "compare_supplier_bank_details",
            "detect_duplicate_invoice",
            "analyze_transaction_anomaly",
            "monitor_agent_behavior",
            "calculate_threat_score",
            "create_security_incident",
            "classify_security_incident",
            "recommend_containment",
            "request_device_isolation",
            "verify_incident_resolution",
            "record_security_event",
            "generate_security_report",
            # Aliases
            "inspect_content_provenance",
            "verify_ledger_authority",
            "block_suspicious_transaction",
            "triage_iot_intrusion",
            "propose_iot_actuator_command",
            "generate_security_incident_report",
            "escalate_to_owner",
        ],
        "max_spend_usd": 0.0,
        "budget_limit_usd": 350.0,
    },
    "INTELLIGENCE-001": {
        "allowed_tools": [
            "get_historical_revenue",
            "get_historical_expenses",
            "get_project_performance",
            "get_customer_demand",
            "get_supplier_performance",
            "forecast_daily_revenue",
            "forecast_monthly_revenue",
            "forecast_cash_flow",
            "predict_cash_shortage",
            "forecast_resource_demand",
            "calculate_project_delay_risk",
            "calculate_project_overrun_risk",
            "evaluate_agent_performance",
            "detect_operational_anomaly",
            "compare_prediction_with_actual",
            "create_business_recommendation",
            "generate_intelligence_report",
            # Aliases
            "forecast_revenue_and_cashflow",
            "evaluate_partner_reliability",
            "detect_agent_drift",
            "generate_strategic_insight",
        ],
        "max_spend_usd": 0.0,
        "budget_limit_usd": 280.0,
    },
    "TAX-001": {
        "allowed_tools": [
            "classify_tax_transaction",
            "get_applicable_tax_rule",
            "calculate_vat",
            "validate_tax_invoice",
            "verify_invoice_requirements",
            "detect_tax_inconsistency",
            "check_filing_deadlines",
            "prepare_tax_declaration",
            "reconcile_tax_records",
            "generate_tax_compliance_report",
            "create_compliance_alert",
        ],
        "max_spend_usd": 0.0,
        "budget_limit_usd": 280.0,
    },
}


def get_policies_dict(conn: sqlite3.Connection) -> Dict[str, Any]:
    rows = rows_to_dicts(conn.execute("SELECT * FROM policies ORDER BY category, policy_key").fetchall())
    result: Dict[str, Any] = {}
    for r in rows:
        result[r["policy_key"]] = r.get("value", json.loads(r["value_json"]))
    for k, meta in DEFAULT_POLICIES.items():
        if k not in result:
            result[k] = meta["value"]
    return result


def list_policies_detailed(conn: sqlite3.Connection) -> list[Dict[str, Any]]:
    return rows_to_dicts(conn.execute("SELECT * FROM policies ORDER BY category, policy_key").fetchall())


def list_permission_matrix(conn: sqlite3.Connection) -> List[Dict[str, Any]]:
    return rows_to_dicts(conn.execute("SELECT * FROM permission_matrix ORDER BY action_key").fetchall())


def check_matrix_permission(conn: sqlite3.Connection, agent_id: str, action_key: str) -> Dict[str, Any]:
    """Evaluate configurable database-backed permission matrix for an agent and action."""
    row = row_to_dict(conn.execute("SELECT * FROM permission_matrix WHERE action_key = ?", (action_key,)).fetchone())
    if not row:
        return {"allowed": False, "level": "UNKNOWN_ACTION", "owner_required": True}
    col_map = {
        "CEO-001": "ceo_perm",
        "GROWTH-001": "growth_perm",
        "DELIVERY-001": "delivery_perm",
        "RESOURCE-001": "resource_perm",
        "FINANCE-001": "finance_perm",
        "SECURITY-001": "security_perm",
        "INTELLIGENCE-001": "intelligence_perm",
        "TAX-001": "tax_perm",
    }
    col = col_map.get(agent_id)
    if not col:
        return {"allowed": False, "level": "UNKNOWN_AGENT", "owner_required": True}
    perm = str(row.get(col, "NO")).upper()
    owner_req = bool(row.get("owner_required", 0))
    # Direct execution requires YES, POLICY, FLAG_BLOCK, BLOCK_TAX, VALIDATE, VALIDATE_TAX, RECONCILE, etc.
    direct_exec = perm not in {"NO"} and not owner_req
    return {
        "action_key": action_key,
        "agent_id": agent_id,
        "level": perm,
        "owner_required": owner_req,
        "allowed_without_owner": direct_exec,
    }


def update_policy(
    conn: sqlite3.Connection,
    *,
    policy_key: str,
    new_value: Any,
    actor_name: str,
) -> Dict[str, Any]:
    existing = row_to_dict(conn.execute("SELECT * FROM policies WHERE policy_key = ?", (policy_key,)).fetchone())
    if not existing:
        raise KeyError(f"Unknown policy key: {policy_key}")

    state = conn.execute("SELECT current_day FROM company_state WHERE id = 1").fetchone()
    sim_day = int(state["current_day"]) if state else 1
    old_val = existing.get("value")
    ts = utc_now_iso()
    conn.execute(
        "UPDATE policies SET value_json = ?, updated_by = ?, updated_at = ? WHERE policy_key = ?",
        (json.dumps(new_value), actor_name, ts, policy_key),
    )
    append_audit_ledger(
        conn,
        sim_day=sim_day,
        module="GOVERNANCE",
        actor=actor_name,
        action="POLICY_UPDATED",
        entity_id=policy_key,
        policy_reference=policy_key,
        previous_state=f"{policy_key}={json.dumps(old_val)}",
        new_state=f"{policy_key}={json.dumps(new_value)}",
        reason=f"Owner board updated written policy '{existing['title']}'",
        outcome="APPLIED",
        permission_check="OWNER_BOARD_VERIFIED",
        cost_usd=0.0,
        created_at=ts,
    )
    updated = row_to_dict(conn.execute("SELECT * FROM policies WHERE policy_key = ?", (policy_key,)).fetchone())
    return updated or {}
