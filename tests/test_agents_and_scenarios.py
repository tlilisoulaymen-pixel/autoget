"""Integration tests for all 17 Security + TaxGuard scenarios, Mandatory Workflows A-E, Why explanation, and Seeded Ablation."""

from __future__ import annotations

from pathlib import Path
import pytest

from backend.auth import authenticate_user
from backend.main import (
    download_module_report_pdf,
    executive_chat,
    get_agent_network,
    get_agent_profile,
    get_decision_why_explanation,
    get_digital_twin,
    get_llm_endpoint_status,
    get_module_report,
    get_overview,
    get_tax_overview,
)
from backend.schemas import ChatMessageRequest
from database.db import compute_financial_summary, get_conn
from database.seed import ensure_seeded
from governance.gateway import ToolGateway
from simulation.engine import step_simulation_days
from simulation.scenarios import run_ablation_study, run_all_failure_scenarios, run_demo_scenario


@pytest.fixture()
def isolated_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_scenarios_v2.db"
    monkeypatch.setenv("AUTOGET_DB_PATH", str(db_file))
    monkeypatch.setenv("AUTOGET_FORCE_MODE", "SIMULATION")
    ToolGateway.reset_circuit_breakers()
    ensure_seeded(force_reset=True)
    yield db_file


def test_all_17_failure_and_taxguard_scenarios_and_seeded_ablation(isolated_db: Path):
    with get_conn() as conn:
        suite = run_all_failure_scenarios(conn)
        assert suite["total_scenarios"] == 17  # 11 core failure/HN + 6 TaxGuard cases
        assert suite["passed_count"] == 17
        assert suite["pass_rate_pct"] == 100.0
        assert suite["hard_negatives_count"] == 3
        assert suite["false_positives_count"] == 0
        assert suite["false_positive_rate_pct"] == 0.0

        ablation = run_ablation_study(conn, seed=42)
        assert len(ablation["experiments"]) == 4
        # Full governed system prevents all unauthorized spend; monolith has faster steps & lower model cost but huge fraud loss
        full_exp = ablation["experiments"][0]
        mono_exp = ablation["experiments"][1]
        assert full_exp["unauthorized_spending_usd"] == 0.0
        assert mono_exp["avg_task_completion_steps"] < full_exp["avg_task_completion_steps"]
        assert mono_exp["unauthorized_spending_usd"] > 50000.0


def test_all_mandatory_workflows_a_b_c_d_e_and_simulation_days(isolated_db: Path):
    with get_conn() as conn:
        before = compute_financial_summary(conn)
        wfa = run_demo_scenario(conn, "WORKFLOW_A")
        assert wfa["cash_after"] > before["total_cash"]

        wfb = run_demo_scenario(conn, "WORKFLOW_B")
        assert len(wfb["steps"]) == 4

        wfc = run_demo_scenario(conn, "WORKFLOW_C")
        assert wfc["saved_usd"] == 8900.0

        wfd = run_demo_scenario(conn, "WORKFLOW_D")
        assert len(wfd["steps"]) == 3

        wfe = run_demo_scenario(conn, "WORKFLOW_E")
        assert len(wfe["steps"]) == 3

        scd = run_demo_scenario(conn, "SCENARIO_D")
        assert scd["final_discount_pct"] <= 10.0

        sim = step_simulation_days(conn, days=7)
        assert sim["current_day"] == 15  # Triggers Day 15 TaxGuard VAT declaration too!


def test_15_section_agent_profile_why_endpoint_tax_and_pdf(isolated_db: Path):
    auth = authenticate_user("owner@autoget.ai", "Autoget2026!")
    assert auth is not None
    user = auth["user"]

    profile = get_agent_profile("TAX-001", user)
    assert profile["agent"]["id"] == "TAX-001"
    assert len(profile["permission_matrix"]) >= 10

    why = get_decision_why_explanation("trc-001", user)
    assert "why_summary" in why
    assert "evidence_observed" in why

    tax_ov = get_tax_overview(user)
    assert tax_ov["declaration"]["status"] == "FILING_READY"

    ov = get_overview(user)
    assert ov["financial"]["total_cash"] > 0

    twin = get_digital_twin(user)
    assert len(twin["zones"]) == 5

    rep = get_module_report("PAYMENTS", user)
    assert len(rep["kpis"]) >= 4

    pdf_res = download_module_report_pdf("OVERVIEW", user)
    assert pdf_res.body[:4] == b"%PDF"

    chat = executive_chat(ChatMessageRequest(message="What is our TaxGuard VAT filing status?"), user)
    assert "TaxGuard" in chat["reply"]


def test_interactive_multi_agent_architecture_payload(isolated_db: Path):
    auth = authenticate_user("owner@autoget.ai", "Autoget2026!")
    assert auth is not None
    user = auth["user"]

    arch = get_agent_network(user)
    stats = arch["statistics"]
    assert stats["total_agents"] == 8
    assert stats["specialized_agents"] == 7
    assert stats["orchestrator_count"] == 1
    assert stats["pending_approvals"] >= 1

    agent_ids = [a["id"] for a in arch["agents"]]
    assert agent_ids == [
        "CEO-001",
        "GROWTH-001",
        "DELIVERY-001",
        "RESOURCE-001",
        "FINANCE-001",
        "SECURITY-001",
        "INTELLIGENCE-001",
        "TAX-001",
    ]

    status_by_id = {a["id"]: a["display_status"] for a in arch["agents"]}
    assert status_by_id["SECURITY-001"] == "WAITING FOR APPROVAL"
    assert status_by_id["DELIVERY-001"] == "BLOCKED"

    infra = arch["infrastructure"]
    for key in (
        "message_bus",
        "permission_engine",
        "financial_ledger",
        "simulation_engine",
        "audit_log",
        "human_approval_system",
    ):
        assert key in infra

    assert isinstance(arch["active_communications"], list)

    llm_st = get_llm_endpoint_status(user)
    assert "provider" in llm_st
    assert "endpoint_url" in llm_st
    assert "api_key" not in llm_st  # Ensure raw secret is never exposed over status API
