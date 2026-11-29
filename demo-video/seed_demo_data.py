"""
Prepare clean, realistic demo seed data for AUTOGET screen recording (Step 3).

Usage:
  python demo-video/seed_demo_data.py --mode onboarding # Resets owner@autoget.ai onboarding_completed=0 for Scene 3
  python demo-video/seed_demo_data.py --mode workspace  # Populates Apex Precision Systems (PROD + SIM) for Scenes 4-6
  python demo-video/seed_demo_data.py --mode full       # Seeds workspace first, then resets onboarding toggle for Scene 3
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.order_intake import submit_order
from database.db import (
    DEFAULT_PROD_DB_PATH,
    DEFAULT_SIM_DB_PATH,
    get_conn,
    get_control_conn,
    set_active_mode,
    utc_now_iso,
)
from database.seed import ensure_seeded, seed_catalog_from_items, seed_production_workspace
from governance.gateway import create_escalation_request
from simulation.engine import step_simulation_days
from simulation.scenarios import run_all_failure_scenarios


def _unlink_db_and_sidecars(db_path: Path) -> None:
    for suffix in ("", "-wal", "-shm"):
        p = Path(f"{db_path}{suffix}")
        if p.exists():
            p.unlink()


def reset_for_onboarding() -> None:
    """Prepare clean state so Scene 3 enters the Onboarding Wizard fresh without dummy clutter."""
    ensure_seeded(force_reset=False)
    set_active_mode("PRODUCTION", unlock_simulation=True)
    ts = utc_now_iso()
    with get_control_conn() as conn:
        conn.execute(
            "UPDATE users SET full_name = 'Karim Benali', honorific_name = 'Mr. Benali' WHERE email = 'owner@autoget.ai'"
        )
        conn.execute(
            """
            UPDATE user_profiles
               SET full_name = '',
                   role_title = '',
                   business_name = '',
                   business_type = 'B2B_MANUFACTURING',
                   team_size = '11-50',
                   monthly_revenue_target_usd = 120000.0,
                   onboarding_completed = 0,
                   kyc_status = 'UNVERIFIED',
                   cin_number_masked = '',
                   kyc_verified_at = NULL,
                   updated_at = ?
             WHERE user_id = 'usr-owner-1'
            """,
            (ts,),
        )
    print("[seed] Clean onboarding state ready for Scene 3 (owner@autoget.ai).")


def seed_workspace_for_demo_and_sim() -> None:
    """Activate Apex Precision Systems (BIZ-MFG) across Production & Simulation DBs with realistic data."""
    _unlink_db_and_sidecars(DEFAULT_SIM_DB_PATH)
    _unlink_db_and_sidecars(DEFAULT_PROD_DB_PATH)
    ensure_seeded(force_reset=True)
    ts = utc_now_iso()

    with get_control_conn() as conn:
        conn.execute("UPDATE linked_businesses SET is_active = 0, updated_at = ?", (ts,))
        conn.execute(
            "UPDATE linked_businesses SET is_active = 1, is_configured = 1, updated_at = ? WHERE id = 'BIZ-MFG'",
            (ts,),
        )
        conn.execute("UPDATE app_control SET active_business_id = 'BIZ-MFG', updated_at = ? WHERE id = 1", (ts,))
        conn.execute(
            "UPDATE users SET full_name = 'Karim Benali', honorific_name = 'Mr. Benali' WHERE email = 'owner@autoget.ai'"
        )
        conn.execute(
            """
            UPDATE user_profiles
               SET full_name = 'Karim Benali',
                   role_title = 'Managing Director',
                   business_name = 'Apex Precision Systems',
                   business_type = 'B2B_MANUFACTURING',
                   team_size = '11-50',
                   monthly_revenue_target_usd = 250000.0,
                   onboarding_completed = 1,
                   kyc_status = 'VERIFIED',
                   cin_number_masked = '09****74',
                   updated_at = ?
             WHERE user_id = 'usr-owner-1'
            """,
            (ts,),
        )
        biz_row = conn.execute("SELECT * FROM linked_businesses WHERE id = 'BIZ-MFG'").fetchone()
        catalog_items = json.loads(biz_row["catalog_preset_json"]) if biz_row else []

    # 1) Seed Simulation DB cleanly (without force_reset overwriting app_control mode)
    set_active_mode("SIMULATION", unlock_simulation=True)
    ensure_seeded(force_reset=False)
    with get_conn() as conn:
        conn.execute(
            "UPDATE company_state SET company_name = 'Apex Precision Systems', business_model = 'B2B Precision Manufacturing', updated_at = ? WHERE id = 1",
            (ts,),
        )
        step_simulation_days(conn, days=4)
        run_all_failure_scenarios(conn)

    # 2) Seed Production DB cleanly with realistic active B2B orders + pending HITL approval
    set_active_mode("PRODUCTION", unlock_simulation=True)
    ensure_seeded(force_reset=False)
    with get_conn() as conn:
        if not conn.execute("SELECT id FROM company_state WHERE id = 1").fetchone():
            seed_production_workspace(
                conn,
                business_name="Apex Precision Systems",
                business_model="B2B Precision Manufacturing",
                starting_cash_usd=120000.0,
                catalog_items=catalog_items,
            )
        else:
            conn.execute(
                "UPDATE company_state SET company_name = 'Apex Precision Systems', business_model = 'B2B Precision Manufacturing', updated_at = ? WHERE id = 1",
                (ts,),
            )
            seed_catalog_from_items(conn, catalog_items, replace_if_no_orders=True)

        existing_orders = conn.execute("SELECT COUNT(*) AS c FROM customer_orders").fetchone()["c"]
        if existing_orders == 0:
            submit_order(
                conn,
                catalog_id="CAT-001",
                quantity=6,
                customer_id="PTN-CUST-01",
                customer_name=None,
                channel="MARKETPLACE_RFQ",
                requested_deadline_days=10,
                requested_discount_pct=0.0,
                notes="Odoo SO-2026-412 confirmed: 6 Zero-Backlash Titanium Reducer Housings.",
                submitted_by="ODOO_ERP_WEBHOOK",
                auto_process=True,
            )
            submit_order(
                conn,
                catalog_id="CAT-002",
                quantity=12,
                customer_id="PTN-CUST-02",
                customer_name=None,
                channel="ORDER_FORM",
                requested_deadline_days=8,
                requested_discount_pct=0.0,
                notes="Priority EV Inverter Cold-Plate production run via Stripe B2B Wire.",
                submitted_by="STRIPE_B2B_WIRE",
                auto_process=True,
            )

        pending_cnt = conn.execute("SELECT COUNT(*) AS c FROM approvals WHERE status = 'PENDING'").fetchone()["c"]
        if pending_cnt == 0:
            create_escalation_request(
                conn,
                sim_day=1,
                requesting_agent_id="RESOURCE-001",
                category="HIGH_VALUE_PO",
                proposed_action="Release $14,800 Aerospace Titanium Billet Restock PO (Nordic Alloys AB)",
                target_entity_id="RES-MAT-01",
                payload={"sku": "MAT-TI64-BILLET", "quantity": 20, "supplier_id": "PTN-SUP-01", "amount_usd": 14800.0},
                reason="Order exceeds $12,000 autonomous expenditure cap by $2,800; verified KYB supplier.",
                risk_level="MEDIUM",
                financial_impact_usd=14800.0,
                evidence=[
                    "Supplier Nordic Alloys AB KYB status: VERIFIED (96% on-time)",
                    "Buffer stock for MAT-TI64-BILLET below 14-day threshold",
                    "Order policy FIN-CAP-12K requires owner counter-signature",
                ],
                recommended_decision="APPROVE purchase order to protect CNC Zone A delivery SLA.",
            )

    print("[seed] Clean workspace seeded (Apex Precision Systems, orders + HITL approval + sim + ablation ready).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed realistic demo data for AUTOGET video recording.")
    parser.add_argument("--mode", choices=["onboarding", "workspace", "full"], default="full")
    args = parser.parse_args()

    if args.mode == "onboarding":
        reset_for_onboarding()
    elif args.mode == "workspace":
        seed_workspace_for_demo_and_sim()
    else:
        seed_workspace_for_demo_and_sim()
        reset_for_onboarding()
        print("[seed] Full mode complete: run Scene 3 for onboarding, or `--mode workspace` right before Scenes 4-6.")


if __name__ == "__main__":
    main()
