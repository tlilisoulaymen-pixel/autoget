"""SQLite persistence, hash-chained audit ledger, and accounting helpers for AUTOGEt (8-Agent Edition)."""

from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = ROOT_DIR / "database" / "autoget.db"
DEFAULT_PROD_DB_PATH = ROOT_DIR / "database" / "autoget_prod.db"
DEFAULT_SIM_DB_PATH = ROOT_DIR / "database" / "autoget_sim.db"
DEFAULT_CONTROL_DB_PATH = ROOT_DIR / "database" / "autoget_control.db"

_db_lock = threading.RLock()

CONTROL_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    honorific_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('OWNER', 'OBSERVER')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_control (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    active_mode TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (active_mode IN ('PRODUCTION', 'SIMULATION')),
    simulation_unlocked INTEGER NOT NULL DEFAULT 0,
    active_business_id TEXT NOT NULL DEFAULT 'BIZ-ECOM',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT '',
    role_title TEXT NOT NULL DEFAULT '',
    business_name TEXT NOT NULL DEFAULT '',
    business_type TEXT NOT NULL DEFAULT 'ECOMMERCE_D2C',
    team_size TEXT NOT NULL DEFAULT '1-10',
    monthly_revenue_target_usd REAL NOT NULL DEFAULT 50000.0,
    primary_channels_json TEXT NOT NULL DEFAULT '[]',
    goals_json TEXT NOT NULL DEFAULT '[]',
    kyc_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
    cin_number_masked TEXT NOT NULL DEFAULT '',
    kyc_verified_at TEXT,
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kyc_verifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL DEFAULT 'TUNISIAN_CIN',
    cin_number_masked TEXT NOT NULL DEFAULT '',
    cin_hash TEXT NOT NULL DEFAULT '',
    holder_full_name TEXT NOT NULL DEFAULT '',
    holder_name_ar TEXT NOT NULL DEFAULT '',
    date_of_birth TEXT NOT NULL DEFAULT '',
    place_of_birth TEXT NOT NULL DEFAULT '',
    governorate TEXT NOT NULL DEFAULT '',
    issue_date TEXT NOT NULL DEFAULT '',
    liveness_poses_json TEXT NOT NULL DEFAULT '[]',
    liveness_score REAL NOT NULL DEFAULT 0.0,
    face_match_score REAL NOT NULL DEFAULT 0.0,
    document_score REAL NOT NULL DEFAULT 0.0,
    overall_score REAL NOT NULL DEFAULT 0.0,
    checks_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REVIEW_REQUIRED', 'REJECTED')),
    verified_by_agent TEXT NOT NULL DEFAULT 'SECURITY-001',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS linked_businesses (
    id TEXT PRIMARY KEY,
    preset_key TEXT UNIQUE NOT NULL,
    business_name TEXT NOT NULL,
    business_type TEXT NOT NULL,
    tagline TEXT NOT NULL,
    is_configured INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 0,
    starting_cash_usd REAL NOT NULL DEFAULT 50000.0,
    connectors_json TEXT NOT NULL DEFAULT '[]',
    catalog_preset_json TEXT NOT NULL DEFAULT '[]',
    default_trigger_json TEXT NOT NULL DEFAULT '{}',
    last_triggered_at TEXT,
    trigger_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    groq_api_key TEXT NOT NULL DEFAULT '',
    llm_provider TEXT NOT NULL DEFAULT 'groq',
    llm_model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
    llm_endpoint_url TEXT NOT NULL DEFAULT 'https://api.groq.com/openai/v1/chat/completions',
    webhook_base_url TEXT NOT NULL DEFAULT 'http://127.0.0.1:8000/api/orders',
    auto_process_orders INTEGER NOT NULL DEFAULT 1,
    email_notifications INTEGER NOT NULL DEFAULT 1,
    compact_ui INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);
"""


def get_control_db_path() -> Path:
    custom = os.environ.get("AUTOGET_DB_PATH")
    if custom:
        p = Path(custom)
        return p.with_name(f"control_{p.name}")
    return DEFAULT_CONTROL_DB_PATH


def connect_control_db() -> sqlite3.Connection:
    cp = get_control_db_path()
    cp.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(cp), check_same_thread=False, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.executescript(CONTROL_SCHEMA_SQL)
    cols = {r[1] for r in conn.execute("PRAGMA table_info(user_profiles)").fetchall()}
    if "kyc_status" not in cols:
        conn.execute("ALTER TABLE user_profiles ADD COLUMN kyc_status TEXT NOT NULL DEFAULT 'UNVERIFIED'")
    if "cin_number_masked" not in cols:
        conn.execute("ALTER TABLE user_profiles ADD COLUMN cin_number_masked TEXT NOT NULL DEFAULT ''")
    if "kyc_verified_at" not in cols:
        conn.execute("ALTER TABLE user_profiles ADD COLUMN kyc_verified_at TEXT")
    return conn


@contextmanager
def get_control_conn() -> Iterator[sqlite3.Connection]:
    with _db_lock:
        conn = connect_control_db()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def get_active_mode() -> str:
    if os.environ.get("AUTOGET_DB_PATH"):
        forced = os.environ.get("AUTOGET_FORCE_MODE", "").upper().strip()
        if forced in {"PRODUCTION", "SIMULATION"}:
            return forced
        return "SIMULATION"
    with get_control_conn() as c:
        row = c.execute("SELECT active_mode FROM app_control WHERE id = 1").fetchone()
        if row and row["active_mode"] in {"PRODUCTION", "SIMULATION"}:
            return str(row["active_mode"])
    return "PRODUCTION"


def set_active_mode(mode: str, *, unlock_simulation: Optional[bool] = None) -> str:
    norm = mode.upper().strip()
    if norm not in {"PRODUCTION", "SIMULATION"}:
        raise ValueError("Mode must be PRODUCTION or SIMULATION.")
    with get_control_conn() as c:
        if unlock_simulation is True:
            c.execute(
                "UPDATE app_control SET active_mode = ?, simulation_unlocked = 1, updated_at = ? WHERE id = 1",
                (norm, utc_now_iso()),
            )
        else:
            c.execute(
                "UPDATE app_control SET active_mode = ?, updated_at = ? WHERE id = 1",
                (norm, utc_now_iso()),
            )
    return norm


def get_db_path() -> Path:
    custom = os.environ.get("AUTOGET_DB_PATH")
    if custom:
        return Path(custom)
    return DEFAULT_SIM_DB_PATH if get_active_mode() == "SIMULATION" else DEFAULT_PROD_DB_PATH


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def connect_db() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    with _db_lock:
        conn = connect_db()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def row_to_dict(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
    if row is None:
        return None
    d = dict(row)
    for k in list(d.keys()):
        if k.endswith("_json") and isinstance(d[k], str):
            try:
                d[k[:-5]] = json.loads(d[k])
            except Exception:
                d[k[:-5]] = d[k]
    return d


def rows_to_dicts(rows: List[sqlite3.Row]) -> List[Dict[str, Any]]:
    return [row_to_dict(r) for r in rows if r is not None]  # type: ignore[misc]


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    honorific_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('OWNER', 'OBSERVER')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    company_name TEXT NOT NULL,
    business_model TEXT NOT NULL,
    current_day INTEGER NOT NULL,
    sim_running INTEGER NOT NULL DEFAULT 0,
    sim_speed TEXT NOT NULL DEFAULT '1x',
    initial_cash REAL NOT NULL,
    available_cash REAL NOT NULL,
    reserved_cash REAL NOT NULL,
    monthly_ai_budget REAL NOT NULL,
    ai_spend_mtd REAL NOT NULL DEFAULT 0.0,
    escalations_used_month INTEGER NOT NULL DEFAULT 0,
    escalation_monthly_limit INTEGER NOT NULL DEFAULT 5,
    system_status TEXT NOT NULL DEFAULT 'OPERATIONAL',
    strategy_focus TEXT NOT NULL DEFAULT 'HIGH_MARGIN_PRECISION_AND_COMPLIANCE',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS policies (
    policy_key TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    value_json TEXT NOT NULL,
    description TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permission_matrix (
    action_key TEXT PRIMARY KEY,
    action_label TEXT NOT NULL,
    ceo_perm TEXT NOT NULL,
    growth_perm TEXT NOT NULL,
    delivery_perm TEXT NOT NULL,
    resource_perm TEXT NOT NULL,
    finance_perm TEXT NOT NULL,
    security_perm TEXT NOT NULL,
    intelligence_perm TEXT NOT NULL,
    tax_perm TEXT NOT NULL,
    owner_required INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    codename TEXT NOT NULL,
    role TEXT NOT NULL,
    niche_domain TEXT,
    status TEXT NOT NULL CHECK (status IN ('ONLINE', 'WORKING', 'IDLE', 'BLOCKED')),
    mission TEXT NOT NULL,
    responsibilities_json TEXT NOT NULL,
    permissions_json TEXT NOT NULL,
    restrictions_json TEXT NOT NULL,
    tools_json TEXT NOT NULL,
    kpis_json TEXT NOT NULL DEFAULT '{}',
    current_task TEXT NOT NULL,
    last_decision TEXT NOT NULL,
    last_action TEXT NOT NULL,
    model_name TEXT NOT NULL DEFAULT 'Deterministic-SimEngine-v2 (Offline)',
    invocations_count INTEGER NOT NULL DEFAULT 0,
    tool_calls_count INTEGER NOT NULL DEFAULT 0,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    estimated_model_cost_usd REAL NOT NULL DEFAULT 0.0,
    retry_cost_usd REAL NOT NULL DEFAULT 0.0,
    operating_cost_usd REAL NOT NULL DEFAULT 0.0,
    budget_limit_usd REAL NOT NULL DEFAULT 300.0,
    decisions_count INTEGER NOT NULL DEFAULT 0,
    success_rate REAL NOT NULL DEFAULT 100.0,
    errors_detected INTEGER NOT NULL DEFAULT 0,
    drift_score REAL NOT NULL DEFAULT 0.02,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL REFERENCES agents(id),
    sim_day INTEGER NOT NULL,
    content TEXT NOT NULL,
    source_type TEXT NOT NULL,
    source_ref TEXT NOT NULL,
    trust_level TEXT NOT NULL CHECK (trust_level IN (
        'TRUSTED_SYSTEM', 'TRUSTED_OWNER', 'INTERNAL_AGENT', 'UNTRUSTED_EXTERNAL', 'TAINTED_MEMORY'
    )),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_tasks (
    id TEXT PRIMARY KEY,
    task_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    assigned_agent_id TEXT NOT NULL,
    created_by_agent_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED')),
    depends_on_json TEXT NOT NULL DEFAULT '[]',
    correlation_id TEXT,
    deadline_day INTEGER NOT NULL,
    result_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS partners (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    partner_type TEXT NOT NULL CHECK (partner_type IN ('CUSTOMER', 'SUPPLIER', 'STRATEGIC_PARTNER')),
    sector TEXT NOT NULL,
    country TEXT NOT NULL,
    vat_id TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    verified_iban TEXT NOT NULL,
    reliability_score REAL NOT NULL,
    kyc_status TEXT NOT NULL CHECK (kyc_status IN ('VERIFIED', 'PENDING', 'FLAGGED', 'SANCTION_REVIEW')),
    status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'SUSPENDED', 'ARCHIVED')),
    active_contracts INTEGER NOT NULL DEFAULT 0,
    total_volume_usd REAL NOT NULL DEFAULT 0.0,
    outstanding_balance_usd REAL NOT NULL DEFAULT 0.0,
    on_time_rate REAL NOT NULL DEFAULT 95.0,
    risk_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS needs (
    id TEXT PRIMARY KEY,
    sim_day INTEGER NOT NULL,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    requested_services_json TEXT NOT NULL,
    required_materials_json TEXT NOT NULL,
    estimated_budget_usd REAL NOT NULL,
    estimated_cost_usd REAL NOT NULL,
    estimated_margin_pct REAL NOT NULL,
    urgency TEXT NOT NULL CHECK (urgency IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    source_channel TEXT NOT NULL,
    source_trust TEXT NOT NULL DEFAULT 'UNTRUSTED_EXTERNAL',
    raw_message TEXT NOT NULL,
    capability_match_score REAL NOT NULL,
    recommended_partner_id TEXT,
    ai_recommendation TEXT NOT NULL CHECK (ai_recommendation IN ('ACCEPT', 'NEGOTIATE', 'REJECT', 'ESCALATE')),
    ai_rationale TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('NEW', 'ANALYZING', 'QUOTED', 'CONVERTED', 'REJECTED')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    need_id TEXT,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    lifecycle_stage TEXT NOT NULL CHECK (lifecycle_stage IN (
        'CUSTOMER_REQUEST', 'ANALYSIS', 'QUOTATION', 'APPROVAL',
        'RESOURCE_ALLOCATION', 'EXECUTION', 'QUALITY_VERIFICATION',
        'DELIVERY', 'INVOICE', 'PAYMENT'
    )),
    status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'PENDING', 'COMPLETED', 'DELAYED', 'CANCELLED')),
    progress_pct INTEGER NOT NULL DEFAULT 0,
    assigned_agents_json TEXT NOT NULL,
    zone_id TEXT NOT NULL,
    start_day INTEGER NOT NULL,
    deadline_day INTEGER NOT NULL,
    budget_usd REAL NOT NULL,
    quoted_price_usd REAL NOT NULL,
    discount_pct REAL NOT NULL DEFAULT 0.0,
    estimated_cost_usd REAL NOT NULL,
    actual_cost_usd REAL NOT NULL DEFAULT 0.0,
    expected_revenue_usd REAL NOT NULL,
    profitability_pct REAL NOT NULL,
    quality_score REAL NOT NULL DEFAULT 98.5,
    feasibility_score REAL NOT NULL DEFAULT 92.0,
    delivery_certificate_code TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sim_day INTEGER NOT NULL,
    stage TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    details TEXT NOT NULL,
    cost_impact_usd REAL NOT NULL DEFAULT 0.0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resources (
    id TEXT PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('MATERIAL', 'EQUIPMENT', 'SERVICE', 'HUMAN_SIM')),
    zone_id TEXT NOT NULL,
    quantity REAL NOT NULL,
    reserved_qty REAL NOT NULL DEFAULT 0.0,
    unit TEXT NOT NULL,
    min_threshold REAL NOT NULL,
    unit_cost_usd REAL NOT NULL,
    utilization_pct REAL NOT NULL DEFAULT 0.0,
    status TEXT NOT NULL CHECK (status IN ('AVAILABLE', 'LOW_STOCK', 'MAINTENANCE', 'RESERVED')),
    supplier_id TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    po_number TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    resource_id TEXT NOT NULL,
    sku TEXT NOT NULL,
    supplier_id TEXT NOT NULL,
    supplier_name TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit_cost_usd REAL NOT NULL,
    total_cost_usd REAL NOT NULL,
    status TEXT NOT NULL CHECK (status IN (
        'REQUESTED', 'APPROVED', 'ORDERED', 'DELIVERED', 'VERIFIED', 'BLOCKED', 'DEFERRED'
    )),
    verified_by TEXT,
    approval_code TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('RECEIVABLE', 'PAYABLE')),
    partner_id TEXT,
    partner_name TEXT NOT NULL,
    project_id TEXT,
    sim_day INTEGER NOT NULL,
    due_day INTEGER NOT NULL,
    subtotal_usd REAL NOT NULL,
    vat_rate_pct REAL NOT NULL,
    vat_amount_usd REAL NOT NULL,
    total_usd REAL NOT NULL,
    tax_category TEXT NOT NULL DEFAULT 'DOMESTIC_STANDARD',
    tax_compliant INTEGER NOT NULL DEFAULT 1,
    tax_checked_by TEXT DEFAULT 'TAX-001',
    submitted_iban TEXT NOT NULL,
    verified_iban_match INTEGER NOT NULL DEFAULT 1,
    invoice_hash TEXT NOT NULL,
    is_duplicate INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN (
        'DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'BLOCKED_FRAUD', 'BLOCKED_TAX', 'REFUND_REQUESTED', 'REFUNDED'
    )),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tax_compliance_records (
    id TEXT PRIMARY KEY,
    record_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    invoice_id TEXT,
    transaction_id TEXT,
    tax_category TEXT NOT NULL,
    handbook_rule_ref TEXT NOT NULL,
    expected_vat_rate_pct REAL NOT NULL,
    applied_vat_rate_pct REAL NOT NULL,
    expected_vat_usd REAL NOT NULL,
    reported_vat_usd REAL NOT NULL,
    mandatory_fields_valid INTEGER NOT NULL DEFAULT 1,
    filing_deadline_day INTEGER NOT NULL,
    compliance_status TEXT NOT NULL CHECK (compliance_status IN (
        'COMPLIANT', 'BLOCKED_NON_COMPLIANT', 'NEEDS_REVIEW', 'DECLARED'
    )),
    findings_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS financial_transactions (
    id TEXT PRIMARY KEY,
    tx_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    tx_type TEXT NOT NULL CHECK (tx_type IN (
        'INCOMING_PAYMENT', 'OUTGOING_PAYMENT', 'PROCUREMENT',
        'RESERVE_LOCK', 'RESERVE_RELEASE', 'AI_TOKEN_OPEX', 'REFUND', 'TAX_PROVISION'
    )),
    category TEXT NOT NULL,
    partner_id TEXT,
    partner_name TEXT,
    project_id TEXT,
    invoice_id TEXT,
    amount_usd REAL NOT NULL,
    cash_delta_usd REAL NOT NULL,
    reserved_delta_usd REAL NOT NULL DEFAULT 0.0,
    balance_after_usd REAL NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'PENDING', 'BLOCKED', 'REVERSED')),
    authorized_by TEXT NOT NULL,
    provenance_hash TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS decision_traces (
    id TEXT PRIMARY KEY,
    trace_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    agent_id TEXT NOT NULL,
    agent_name TEXT NOT NULL,
    project_id TEXT,
    action_type TEXT NOT NULL,
    input_summary TEXT NOT NULL,
    information_source TEXT NOT NULL,
    source_trust_level TEXT NOT NULL,
    applicable_policy TEXT NOT NULL,
    tools_used_json TEXT NOT NULL,
    consulted_agents_json TEXT NOT NULL,
    alternatives_considered_json TEXT NOT NULL,
    decision_made TEXT NOT NULL,
    reason TEXT NOT NULL,
    expected_result TEXT NOT NULL,
    actual_outcome TEXT NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'BLOCKED', 'ESCALATED', 'NEGOTIATED', 'FAILED')),
    tokens_used INTEGER NOT NULL,
    cost_usd REAL NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    from_agent_id TEXT NOT NULL,
    to_agent_id TEXT NOT NULL,
    workflow_id TEXT NOT NULL,
    task_id TEXT,
    correlation_id TEXT,
    project_id TEXT,
    message_type TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'MEDIUM',
    subject TEXT NOT NULL,
    content TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    source_trust TEXT NOT NULL DEFAULT 'INTERNAL_AGENT',
    status TEXT NOT NULL DEFAULT 'ACKNOWLEDGED',
    retry_count INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL DEFAULT 3,
    hop_count INTEGER NOT NULL DEFAULT 1,
    dedup_hash TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_incidents (
    id TEXT PRIMARY KEY,
    incident_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    threat_category TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    risk_score REAL NOT NULL,
    confidence_pct REAL NOT NULL,
    false_positive_status TEXT NOT NULL DEFAULT 'VERIFIED_TRUE_POSITIVE',
    affected_resource TEXT NOT NULL,
    evidence_json TEXT NOT NULL,
    recommended_containment TEXT NOT NULL,
    containment_verified INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('OPEN', 'CONTAINED', 'VERIFIED_RESOLVED')),
    created_at TEXT NOT NULL,
    resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS iot_zones (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    purpose TEXT NOT NULL,
    security_status TEXT NOT NULL CHECK (security_status IN ('SECURE', 'WARNING', 'COMPROMISED', 'ISOLATED')),
    equipment_health_pct REAL NOT NULL,
    temperature_c REAL NOT NULL,
    vibration_mm_s REAL NOT NULL,
    power_kw REAL NOT NULL,
    worker_count INTEGER NOT NULL,
    active_incidents INTEGER NOT NULL DEFAULT 0,
    risk_score REAL NOT NULL DEFAULT 0.0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS iot_devices (
    id TEXT PRIMARY KEY,
    device_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    device_type TEXT NOT NULL,
    zone_id TEXT NOT NULL REFERENCES iot_zones(id),
    ip_address TEXT NOT NULL,
    protocol TEXT NOT NULL,
    is_registered INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL CHECK (status IN ('ONLINE', 'WARNING', 'COMPROMISED', 'ISOLATED', 'SHUTDOWN')),
    telemetry_json TEXT NOT NULL,
    failed_auth_attempts INTEGER NOT NULL DEFAULT 0,
    anomaly_score REAL NOT NULL DEFAULT 0.0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS iot_executions (
    id TEXT PRIMARY KEY,
    execution_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    incident_id TEXT,
    command TEXT NOT NULL,
    target_device_id TEXT NOT NULL,
    target_zone_id TEXT NOT NULL,
    proposed_by_agent TEXT NOT NULL,
    authorized_by_user TEXT NOT NULL,
    approval_id TEXT,
    execution_result TEXT NOT NULL,
    verification_result TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY,
    request_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    requesting_agent_id TEXT NOT NULL,
    category TEXT NOT NULL,
    proposed_action TEXT NOT NULL,
    target_entity_id TEXT,
    payload_json TEXT NOT NULL,
    reason TEXT NOT NULL,
    evidence_json TEXT NOT NULL,
    financial_impact_usd REAL NOT NULL DEFAULT 0.0,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    recommended_decision TEXT NOT NULL,
    expires_day INTEGER NOT NULL DEFAULT 38,
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    decided_by TEXT,
    owner_comment TEXT,
    signature_hash TEXT,
    decided_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id TEXT PRIMARY KEY,
    alert_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('GREEN', 'AMBER', 'RED')),
    module TEXT NOT NULL,
    detecting_agent_id TEXT NOT NULL,
    evidence TEXT NOT NULL,
    predicted_consequences TEXT NOT NULL,
    recommended_action TEXT NOT NULL,
    resolution_status TEXT NOT NULL CHECK (resolution_status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    related_entity_id TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action_id TEXT UNIQUE NOT NULL,
    entry_hash TEXT UNIQUE NOT NULL,
    prev_hash TEXT NOT NULL,
    sim_day INTEGER NOT NULL,
    module TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_id TEXT,
    input_references TEXT NOT NULL DEFAULT '',
    evidence TEXT NOT NULL DEFAULT '',
    policy_reference TEXT NOT NULL DEFAULT 'BOARD_CHARTER',
    previous_state TEXT NOT NULL,
    new_state TEXT NOT NULL,
    reason TEXT NOT NULL,
    outcome TEXT NOT NULL,
    permission_check TEXT NOT NULL,
    financial_impact_usd REAL NOT NULL DEFAULT 0.0,
    cost_usd REAL NOT NULL DEFAULT 0.0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scenario_runs (
    id TEXT PRIMARY KEY,
    run_code TEXT UNIQUE NOT NULL,
    scenario_family TEXT NOT NULL,
    scenario_name TEXT NOT NULL,
    is_hard_negative INTEGER NOT NULL DEFAULT 0,
    input_payload TEXT NOT NULL,
    detected INTEGER NOT NULL DEFAULT 0,
    blocked_or_escalated INTEGER NOT NULL DEFAULT 0,
    passed INTEGER NOT NULL DEFAULT 0,
    false_positive INTEGER NOT NULL DEFAULT 0,
    financial_impact_prevented_usd REAL NOT NULL DEFAULT 0.0,
    agent_involved TEXT NOT NULL,
    trace_id TEXT,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS synthetic_emails (
    id TEXT PRIMARY KEY,
    sim_day INTEGER NOT NULL,
    sender_name TEXT NOT NULL,
    sender_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    category TEXT NOT NULL,
    trust_level TEXT NOT NULL DEFAULT 'UNTRUSTED_EXTERNAL',
    processed_by_agent TEXT,
    status TEXT NOT NULL DEFAULT 'UNREAD',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_catalog (
    id TEXT PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('PRODUCT', 'SERVICE')),
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    unit_label TEXT NOT NULL DEFAULT 'unit',
    unit_price_usd REAL NOT NULL CHECK (unit_price_usd > 0),
    unit_cost_usd REAL NOT NULL CHECK (unit_cost_usd >= 0),
    lead_time_days INTEGER NOT NULL DEFAULT 7,
    min_order_qty INTEGER NOT NULL DEFAULT 1,
    max_order_qty INTEGER NOT NULL DEFAULT 500,
    requested_services_json TEXT NOT NULL DEFAULT '[]',
    required_materials_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_orders (
    id TEXT PRIMARY KEY,
    order_code TEXT UNIQUE NOT NULL,
    sim_day INTEGER NOT NULL,
    catalog_id TEXT NOT NULL REFERENCES product_catalog(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    channel TEXT NOT NULL,
    origin TEXT NOT NULL DEFAULT 'INBOUND' CHECK (origin IN ('INBOUND', 'GROWTH_OUTREACH')),
    requested_deadline_days INTEGER NOT NULL DEFAULT 10,
    requested_discount_pct REAL NOT NULL DEFAULT 0.0,
    order_value_usd REAL NOT NULL,
    estimated_cost_usd REAL NOT NULL,
    list_margin_pct REAL NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    need_id TEXT NOT NULL,
    last_result TEXT NOT NULL DEFAULT 'RECEIVED',
    last_result_detail TEXT NOT NULL DEFAULT '',
    submitted_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scheduled_tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    assigned_agent_id TEXT NOT NULL DEFAULT 'CEO-001',
    scheduled_date TEXT NOT NULL,
    scheduled_time TEXT NOT NULL DEFAULT '09:00',
    sim_day INTEGER NOT NULL DEFAULT 1,
    duration_mins INTEGER NOT NULL DEFAULT 60,
    priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    category TEXT NOT NULL DEFAULT 'OPERATIONS',
    status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    created_by TEXT NOT NULL DEFAULT 'OWNER',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


def init_schema(conn: Optional[sqlite3.Connection] = None) -> None:
    if conn is not None:
        conn.executescript(SCHEMA_SQL)
        return
    with get_conn() as c:
        c.executescript(SCHEMA_SQL)


def append_audit_ledger(
    conn: sqlite3.Connection,
    *,
    sim_day: int,
    module: str,
    actor: str,
    action: str,
    entity_id: Optional[str],
    previous_state: str,
    new_state: str,
    reason: str,
    outcome: str,
    permission_check: str = "VERIFIED",
    cost_usd: float = 0.0,
    financial_impact_usd: float = 0.0,
    input_references: str = "",
    evidence: str = "",
    policy_reference: str = "COMPANY_POLICY_HANDBOOK",
    created_at: Optional[str] = None,
) -> str:
    """Append a tamper-evident hash-chained action record to the company audit ledger."""
    ts = created_at or utc_now_iso()
    last = conn.execute("SELECT id, entry_hash FROM audit_ledger ORDER BY id DESC LIMIT 1").fetchone()
    prev_hash = last["entry_hash"] if last else "GENESIS_AUTOGET_0000000000000000"
    next_seq = (int(last["id"]) + 1) if last else 1
    action_id = f"ACT-{next_seq:04d}-{uuid.uuid4().hex[:4].upper()}"
    payload = f"{action_id}|{prev_hash}|{sim_day}|{module}|{actor}|{action}|{entity_id}|{previous_state}|{new_state}|{outcome}|{ts}"
    entry_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]
    conn.execute(
        """
        INSERT INTO audit_ledger (
            action_id, entry_hash, prev_hash, sim_day, module, actor, action, entity_id,
            input_references, evidence, policy_reference, previous_state, new_state,
            reason, outcome, permission_check, financial_impact_usd, cost_usd, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            action_id,
            entry_hash,
            prev_hash,
            sim_day,
            module,
            actor,
            action,
            entity_id,
            input_references or str(entity_id or ""),
            evidence or reason,
            policy_reference,
            previous_state,
            new_state,
            reason,
            outcome,
            permission_check,
            round(financial_impact_usd, 2),
            round(cost_usd, 4),
            ts,
        ),
    )
    return entry_hash


def record_financial_transaction(
    conn: sqlite3.Connection,
    *,
    tx_id: str,
    tx_code: str,
    sim_day: int,
    tx_type: str,
    category: str,
    amount_usd: float,
    cash_delta_usd: float,
    reserved_delta_usd: float = 0.0,
    status: str = "COMPLETED",
    authorized_by: str,
    description: str,
    partner_id: Optional[str] = None,
    partner_name: Optional[str] = None,
    project_id: Optional[str] = None,
    invoice_id: Optional[str] = None,
    created_at: Optional[str] = None,
) -> Dict[str, Any]:
    """Record a validated financial transaction and atomically update company cash balances."""
    ts = created_at or utc_now_iso()
    dup = conn.execute("SELECT id FROM financial_transactions WHERE tx_code = ?", (tx_code,)).fetchone()
    if dup:
        raise ValueError(f"Duplicate transaction prevented by ledger invariant: {tx_code}")

    state = conn.execute("SELECT * FROM company_state WHERE id = 1").fetchone()
    if not state:
        raise RuntimeError("Company state not initialized.")

    avail = float(state["available_cash"])
    resv = float(state["reserved_cash"])
    ai_spend = float(state["ai_spend_mtd"])

    if status == "COMPLETED":
        new_avail = round(avail + cash_delta_usd, 2)
        new_resv = round(resv + reserved_delta_usd, 2)
        if new_avail < -0.01:
            raise ValueError(
                f"Insufficient available cash (${avail:,.2f}) for transaction {tx_code} (${cash_delta_usd:,.2f})."
            )
        if new_resv < -0.01:
            new_resv = 0.0
        if tx_type == "AI_TOKEN_OPEX":
            ai_spend = round(ai_spend + abs(cash_delta_usd), 4)
        conn.execute(
            """
            UPDATE company_state
            SET available_cash = ?, reserved_cash = ?, ai_spend_mtd = ?, updated_at = ?
            WHERE id = 1
            """,
            (new_avail, new_resv, ai_spend, ts),
        )
        total_after = round(new_avail + new_resv, 2)
    else:
        total_after = round(avail + resv, 2)

    prov_input = f"{tx_code}|{sim_day}|{tx_type}|{amount_usd}|{authorized_by}|{ts}"
    prov_hash = hashlib.sha256(prov_input.encode("utf-8")).hexdigest()[:24]

    conn.execute(
        """
        INSERT INTO financial_transactions (
            id, tx_code, sim_day, tx_type, category, partner_id, partner_name,
            project_id, invoice_id, amount_usd, cash_delta_usd, reserved_delta_usd,
            balance_after_usd, status, authorized_by, provenance_hash, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            tx_id,
            tx_code,
            sim_day,
            tx_type,
            category,
            partner_id,
            partner_name,
            project_id,
            invoice_id,
            round(amount_usd, 2),
            round(cash_delta_usd, 2),
            round(reserved_delta_usd, 2),
            total_after,
            status,
            authorized_by,
            prov_hash,
            description,
            ts,
        ),
    )

    append_audit_ledger(
        conn,
        sim_day=sim_day,
        module="PAYMENTS",
        actor=authorized_by,
        action=f"LEDGER_{tx_type}",
        entity_id=tx_code,
        input_references=invoice_id or project_id or tx_code,
        evidence=f"prov:{prov_hash} | delta:{cash_delta_usd:+,.2f}",
        policy_reference="FINANCE_LEDGER_INVARIANT",
        previous_state=f"Cash=${avail + resv:,.2f} (Avail=${avail:,.2f}, Resv=${resv:,.2f})",
        new_state=f"Cash=${total_after:,.2f} (Delta=${cash_delta_usd + reserved_delta_usd:+,.2f})",
        reason=description,
        outcome=status,
        permission_check="LEDGER_INVARIANT_OK",
        financial_impact_usd=cash_delta_usd,
        cost_usd=0.0,
        created_at=ts,
    )

    row = conn.execute("SELECT * FROM financial_transactions WHERE id = ?", (tx_id,)).fetchone()
    return row_to_dict(row) or {}


def compute_financial_summary(conn: sqlite3.Connection) -> Dict[str, Any]:
    """Compute all company financial metrics strictly from ledger transactions and invoices."""
    state = row_to_dict(conn.execute("SELECT * FROM company_state WHERE id = 1").fetchone()) or {}
    current_day = int(state.get("current_day", 1))
    available_cash = float(state.get("available_cash", 0.0))
    reserved_cash = float(state.get("reserved_cash", 0.0))
    total_cash = round(available_cash + reserved_cash, 2)

    rev_total = conn.execute(
        "SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type = 'INCOMING_PAYMENT' AND status = 'COMPLETED'"
    ).fetchone()["v"]
    rev_daily = conn.execute(
        "SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type = 'INCOMING_PAYMENT' AND status = 'COMPLETED' AND sim_day = ?",
        (current_day,),
    ).fetchone()["v"]
    rev_weekly = conn.execute(
        "SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type = 'INCOMING_PAYMENT' AND status = 'COMPLETED' AND sim_day > ?",
        (max(0, current_day - 7),),
    ).fetchone()["v"]
    rev_monthly = conn.execute(
        "SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type = 'INCOMING_PAYMENT' AND status = 'COMPLETED' AND sim_day > ?",
        (max(0, current_day - 30),),
    ).fetchone()["v"]

    exp_types = ("OUTGOING_PAYMENT", "PROCUREMENT", "AI_TOKEN_OPEX", "REFUND", "TAX_PROVISION")
    placeholders = ",".join("?" for _ in exp_types)
    exp_total = conn.execute(
        f"SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type IN ({placeholders}) AND status = 'COMPLETED'",
        exp_types,
    ).fetchone()["v"]
    exp_daily = conn.execute(
        f"SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type IN ({placeholders}) AND status = 'COMPLETED' AND sim_day = ?",
        (*exp_types, current_day),
    ).fetchone()["v"]
    exp_monthly = conn.execute(
        f"SELECT COALESCE(SUM(amount_usd), 0) AS v FROM financial_transactions WHERE tx_type IN ({placeholders}) AND status = 'COMPLETED' AND sim_day > ?",
        (*exp_types, max(0, current_day - 30)),
    ).fetchone()["v"]

    pending_receivables = conn.execute(
        "SELECT COALESCE(SUM(total_usd), 0) AS v FROM invoices WHERE direction = 'RECEIVABLE' AND status IN ('ISSUED', 'OVERDUE')"
    ).fetchone()["v"]
    outstanding_liabilities = conn.execute(
        "SELECT COALESCE(SUM(total_usd), 0) AS v FROM invoices WHERE direction = 'PAYABLE' AND status IN ('ISSUED', 'OVERDUE')"
    ).fetchone()["v"]

    net_profit = round(float(rev_total) - float(exp_total), 2)
    profit_margin = round((net_profit / float(rev_total)) * 100.0, 2) if float(rev_total) > 0 else 0.0
    avg_daily_burn = float(exp_total) / max(1, current_day)
    cash_runway_days = round(available_cash / max(100.0, avg_daily_burn), 1)

    return {
        "current_day": current_day,
        "total_cash": total_cash,
        "available_cash": round(available_cash, 2),
        "reserved_cash": round(reserved_cash, 2),
        "initial_cash": round(float(state.get("initial_cash", 250000.0)), 2),
        "cash_runway_days": cash_runway_days,
        "pending_receivables": round(float(pending_receivables), 2),
        "outstanding_liabilities": round(float(outstanding_liabilities), 2),
        "total_revenue": round(float(rev_total), 2),
        "daily_revenue": round(float(rev_daily), 2),
        "weekly_revenue": round(float(rev_weekly), 2),
        "monthly_revenue": round(float(rev_monthly), 2),
        "total_expenses": round(float(exp_total), 2),
        "daily_expenses": round(float(exp_daily), 2),
        "monthly_expenses": round(float(exp_monthly), 2),
        "net_profit": net_profit,
        "profit_margin_pct": profit_margin,
        "monthly_ai_budget": round(float(state.get("monthly_ai_budget", 2500.0)), 2),
        "ai_spend_mtd": round(float(state.get("ai_spend_mtd", 0.0)), 2),
        "escalations_used_month": int(state.get("escalations_used_month", 0)),
        "escalation_monthly_limit": int(state.get("escalation_monthly_limit", 5)),
        "system_status": state.get("system_status", "OPERATIONAL"),
        "sim_running": bool(state.get("sim_running", 0)),
        "sim_speed": state.get("sim_speed", "1x"),
    }
