"""Tests for app mode, settings panel, business intake JSON conversion, and 30-day simulation run."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.auth import authenticate_user
from backend.main import (
    create_calendar_task,
    delete_calendar_task,
    executive_chat,
    get_app_mode,
    get_overview,
    get_profile,
    get_shell_state,
    get_user_settings,
    intake_custom_business,
    kyc_status,
    list_calendar_tasks,
    run_simulation_mode_30d,
    trigger_business,
    update_calendar_task,
    update_profile,
    update_user_settings,
    verify_kyc_tunisian_cin,
)
from backend.schemas import (
    BusinessIntakeRequest,
    ChatMessageRequest,
    KycTunisianCinRequest,
    ScheduledTaskCreateRequest,
    ScheduledTaskUpdateRequest,
    UserProfileUpdateRequest,
    UserSettingsUpdateRequest,
)
from database.seed import ensure_seeded
from governance.gateway import ToolGateway


@pytest.fixture()
def prod_owner(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AUTOGET_DB_PATH", str(tmp_path / "app_ctrl.db"))
    monkeypatch.setenv("AUTOGET_FORCE_MODE", "PRODUCTION")
    monkeypatch.setenv("AUTOGET_DISABLE_LIVE_LLM", "1")
    ToolGateway.reset_circuit_breakers()
    ensure_seeded(force_reset=True)
    auth = authenticate_user("owner@autoget.ai", "Autoget2026!")
    assert auth is not None
    return auth["user"]


def test_settings_and_profile_lifecycle(prod_owner):
    prof = get_profile(prod_owner)["profile"]
    assert prof["onboarding_completed"] is False

    prof_res = update_profile(
        UserProfileUpdateRequest(
            full_name="Samir Benali",
            role_title="Founder & CEO",
            business_name="Atlas Digital Store",
            business_type="SAAS_AGENCY",
            onboarding_completed=True,
        ),
        prod_owner,
    )
    assert prof_res["user"]["full_name"] == "Samir Benali"
    assert prof_res["user"]["honorific_name"] == "Samir Benali"
    assert prof_res["active_business_id"] == "BIZ-SAAS"
    assert prof_res["profile"]["business_name"] == "Atlas Digital Store"
    assert get_profile(prod_owner)["profile"]["onboarding_completed"] is True

    s0 = get_user_settings(prod_owner)["settings"]
    assert s0["llm_provider"] == "groq"
    assert s0["auto_process_orders"] is True

    s1 = update_user_settings(
        UserSettingsUpdateRequest(
            llm_model="llama-3.1-8b-instant",
            webhook_base_url="http://127.0.0.1:8000/api/orders",
            auto_process_orders=False,
        ),
        prod_owner,
    )["settings"]
    assert s1["llm_model"] == "llama-3.1-8b-instant"
    assert s1["auto_process_orders"] is False


def test_business_intake_converts_to_canonical_json_and_production_starts_clean(prod_owner):
    ov = get_overview(prod_owner)
    assert ov["counts"]["active_projects"] == 0
    assert ov["counts"]["pending_needs"] == 0

    res = intake_custom_business(
        BusinessIntakeRequest(
            business_name="Nova Robotics Lab",
            business_type="Hardware & SaaS",
            raw_description="We sell modular sensor kits and annual cloud telemetry plans.",
            products_input="Modular Sensor Kit, Annual Telemetry SLA",
            connectors_input="Stripe, Shopify, FedEx",
            starting_cash_usd=80000.0,
            activate_immediately=True,
        ),
        prod_owner,
    )
    assert res["ok"] is True
    payload = res["ingested_json"]
    assert payload["schema_version"] == "autoget.business.v1"
    assert payload["business_name"] == "Nova Robotics Lab"
    assert len(payload["catalog_preset"]) == 2
    assert len(payload["connectors"]) == 3


def test_run_simulation_30d_dynamic_step(prod_owner, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AUTOGET_FORCE_MODE", "SIMULATION")
    ensure_seeded(force_reset=True)
    res = run_simulation_mode_30d(reset_first=False, initial_days=3, _user=prod_owner)
    assert res["ok"] is True
    assert res["mode"] == "SIMULATION"
    assert res["financial"]["current_day"] >= 11
    assert len(res["step"]["events"]) > 0


def test_calendar_task_crud(prod_owner):
    initial = list_calendar_tasks(month=None, status=None, _user=prod_owner)
    assert initial["tasks"] == []
    assert len(initial["agents"]) == 8

    created = create_calendar_task(
        ScheduledTaskCreateRequest(
            title="Review Stripe & TaxJar Reconciliation",
            description="Verify VAT output for EU orders.",
            assigned_agent_id="TAX-001",
            scheduled_date="2026-11-30",
            scheduled_time="10:30",
            priority="HIGH",
            category="COMPLIANCE",
        ),
        prod_owner,
    )["task"]
    assert created["status"] == "SCHEDULED"
    assert created["assigned_agent_id"] == "TAX-001"

    updated = update_calendar_task(
        created["id"],
        ScheduledTaskUpdateRequest(status="COMPLETED"),
        prod_owner,
    )["task"]
    assert updated["status"] == "COMPLETED"

    deleted = delete_calendar_task(created["id"], prod_owner)
    assert deleted["ok"] is True
    assert list_calendar_tasks(month=None, status=None, _user=prod_owner)["tasks"] == []


def test_trigger_business_and_shell_pipeline(prod_owner):
    shell_before = get_shell_state(prod_owner)
    assert "pipeline" in shell_before
    assert shell_before["pipeline"]["total_stages"] == 10
    assert shell_before["pipeline"]["current_stage"] is None

    trig = trigger_business("BIZ-ECOM", prod_owner)
    assert trig["ok"] is True
    assert trig["order"]["order"]["catalog_id"]

    shell_after = get_shell_state(prod_owner)
    assert len(shell_after["agents"]) == 8
    assert isinstance(shell_after["pipeline"]["recent_handoffs"], list)


def test_voice_guide_chat_navigation_and_speech_text(prod_owner):
    nav_res = executive_chat(
        ChatMessageRequest(message="Please open calendar", current_page="overview", use_live_llm=False),
        prod_owner,
    )
    assert nav_res["navigate_to"] == "calendar"
    assert nav_res["speech_text"]
    assert "**" not in nav_res["speech_text"]
    assert nav_res["links"][0]["page"] == "calendar"


def test_tunisian_cin_kyc_verification_and_anti_replay(prod_owner):
    import base64
    from fastapi import HTTPException

    def _b64(tag: bytes) -> str:
        raw = b"\x89PNG\r\n\x1a\n" + tag * 8
        return "data:image/png;base64," + base64.b64encode(raw).decode("ascii")

    init = kyc_status(prod_owner)
    assert init["kyc_status"] == "UNVERIFIED"
    assert len(init["governorates"]) == 24

    # Invalid degenerate Tunisian CIN should raise 422
    with pytest.raises(HTTPException):
        verify_kyc_tunisian_cin(
            KycTunisianCinRequest(
                cin_number="12345678",
                holder_full_name="Yassine Trabelsi",
                governorate="Tunis",
                liveness_center_image=_b64(b"CENTER_FRAME_1"),
                liveness_left_image=_b64(b"LEFT_FRAME_2"),
                liveness_right_image=_b64(b"RIGHT_FRAME_3"),
                cin_front_image=_b64(b"CIN_RECTO_4"),
            ),
            prod_owner,
        )

    # Valid Tunisian CIN (Arabic-Indic digits supported) + 3 distinct liveness poses
    res = verify_kyc_tunisian_cin(
        KycTunisianCinRequest(
            cin_number="٠٩٤٥٨٢١٣",
            holder_full_name="Yassine Trabelsi",
            holder_name_ar="ياسين الطرابلسي",
            date_of_birth="1995-04-12",
            governorate="Tunis",
            issue_date="2021-06-15",
            liveness_center_image=_b64(b"CENTER_FRAME_A"),
            liveness_left_image=_b64(b"LEFT_FRAME_B"),
            liveness_right_image=_b64(b"RIGHT_FRAME_C"),
            liveness_blink_image=_b64(b"BLINK_FRAME_D"),
            cin_front_image=_b64(b"CIN_FRONT_RECTO"),
            cin_back_image=_b64(b"CIN_BACK_VERSO"),
            client_metrics={"left_yaw_delta": 0.25, "right_yaw_delta": 0.24, "card_sharpness": 88, "face_centered_score": 94},
        ),
        prod_owner,
    )
    assert res["ok"] is True
    v = res["verification"]
    assert v["status"] == "VERIFIED"
    assert v["cin_number_masked"] == "09****13"
    assert v["liveness_score"] >= 85.0

    after = kyc_status(prod_owner)
    assert after["kyc_status"] == "VERIFIED"
    assert after["cin_number_masked"] == "09****13"
    assert get_profile(prod_owner)["profile"]["kyc_status"] == "VERIFIED"

    # Anti-replay spoof check: submitting identical image for all 3 poses triggers REVIEW_REQUIRED
    spoof = verify_kyc_tunisian_cin(
        KycTunisianCinRequest(
            cin_number="11223344",
            holder_full_name="Test Spoof",
            governorate="Sfax",
            liveness_center_image=_b64(b"SAME_STATIC_PHOTO"),
            liveness_left_image=_b64(b"SAME_STATIC_PHOTO"),
            liveness_right_image=_b64(b"SAME_STATIC_PHOTO"),
            cin_front_image=_b64(b"OTHER_CIN"),
        ),
        prod_owner,
    )["verification"]
    assert spoof["status"] == "REVIEW_REQUIRED"
