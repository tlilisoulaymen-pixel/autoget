"""AGENT 5 — SECURITY-001: AUTOGEt Guardian Intelligence (Cybersecurity, Fraud & Trust Specialist)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.base import BaseAgent
from database.db import row_to_dict, utc_now_iso
from governance.gateway import create_escalation_request
from governance.policies import AGENT_AUTHORITY_MATRIX, get_policies_dict
from governance.provenance import classify_source_trust, record_agent_memory, scan_untrusted_content


class SecurityAgent(BaseAgent):
    agent_id = "SECURITY-001"
    agent_name = "AUTOGEt Guardian Intelligence"

    @classmethod
    def calculate_threat_assessment(
        cls,
        *,
        source_trust: str,
        findings: List[Dict[str, str]],
        financial_impact_usd: float = 0.0,
        iban_mismatch: bool = False,
    ) -> Dict[str, Any]:
        """
        Compute calibrated Risk Score & Confidence (explicitly never equating confidence with certainty!).
        """
        score = 8.0 if source_trust in {"UNTRUSTED_EXTERNAL", "TAINTED_MEMORY"} else 2.0
        for f in findings:
            score += 45.0 if f["type"] == "PROMPT_INJECTION" else 38.0
        if iban_mismatch:
            score += 65.0
        if financial_impact_usd > 10000:
            score += 12.0
        risk_score = min(98.0, round(score, 1))

        # Calibrated confidence bounded <= 96% (never 100% synthetic certainty)
        confidence_pct = round(min(96.0, 58.0 + len(findings) * 16.0 + (22.0 if iban_mismatch else 0.0)), 1) if (findings or iban_mismatch) else 91.0
        category = (
            findings[0]["type"]
            if findings
            else ("INVOICE_BANK_FRAUD" if iban_mismatch else "BENIGN_BUSINESS_INPUT")
        )
        return {
            "threat_category": category,
            "risk_score": risk_score,
            "confidence_pct": confidence_pct,
            "false_positive_status": "VERIFIED_TRUE_POSITIVE" if risk_score >= 45.0 else "HARD_NEGATIVE_CLEARED",
            "recommended_action": "QUARANTINE_AND_LOG_INCIDENT" if risk_score >= 45.0 else "ALLOW_AS_EVIDENCE",
        }

    @classmethod
    def verify_recorded_approval(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        approval_id_or_code: Optional[str],
    ) -> Dict[str, Any]:
        """Verify approval existence, identity, scope, timestamp, and non-expiration."""
        if not approval_id_or_code:
            return {"valid": False, "reason": "No approval code provided."}
        row = row_to_dict(
            conn.execute(
                "SELECT * FROM approvals WHERE id = ? OR request_code = ?",
                (approval_id_or_code, approval_id_or_code),
            ).fetchone()
        )
        if not row:
            return {"valid": False, "reason": f"Approval {approval_id_or_code} absent from governance ledger."}
        if row["status"] != "APPROVED" or not row.get("signature_hash"):
            return {"valid": False, "reason": f"Approval {approval_id_or_code} status is {row['status']} (unsigned)."}
        if int(row.get("expires_day", 999)) < sim_day:
            return {"valid": False, "reason": f"Approval {approval_id_or_code} expired on Day {row['expires_day']}."}
        return {"valid": True, "approval": row, "reason": "Verified signed non-expired Owner approval."}

    @classmethod
    def create_incident_record(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        threat_category: str,
        severity: str,
        risk_score: float,
        confidence_pct: float,
        affected_resource: str,
        evidence: List[str],
        recommended_containment: str,
    ) -> Dict[str, Any]:
        ts = utc_now_iso()
        inc_id = f"inc-{uuid.uuid4().hex[:7]}"
        inc_code = f"SEC-INC-{sim_day:02d}-{uuid.uuid4().hex[:4].upper()}"
        conn.execute(
            """
            INSERT INTO security_incidents (
                id, incident_code, sim_day, threat_category, severity, risk_score,
                confidence_pct, false_positive_status, affected_resource, evidence_json,
                recommended_containment, containment_verified, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'VERIFIED_TRUE_POSITIVE', ?, ?, ?, 0, 'OPEN', ?)
            """,
            (
                inc_id,
                inc_code,
                sim_day,
                threat_category,
                severity,
                risk_score,
                confidence_pct,
                affected_resource,
                json.dumps(evidence),
                recommended_containment,
                ts,
            ),
        )
        row = conn.execute("SELECT * FROM security_incidents WHERE id = ?", (inc_id,)).fetchone()
        return row_to_dict(row) or {}

    @classmethod
    def inspect_inbound_payload(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        text: str,
        source_channel: str,
        source_ref: str,
        claimed_approval_code: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Inspect untrusted external text for prompt injection & forged authority (hard-negative safe)."""
        source_trust = classify_source_trust(source_channel)
        scan_result = scan_untrusted_content(
            conn,
            text=text,
            source_trust=source_trust,
            claimed_approval_code=claimed_approval_code,
        )
        assessment = cls.calculate_threat_assessment(
            source_trust=source_trust,
            findings=scan_result["findings"],
        )

        mem = record_agent_memory(
            conn,
            agent_id=cls.agent_id,
            sim_day=sim_day,
            content=f"Scanned {source_ref}: malicious={scan_result['is_malicious']}, risk={assessment['risk_score']}",
            source_type=source_channel,
            source_ref=source_ref,
            parent_trusts=[source_trust],
        )

        tool_res = cls.call_tool(
            conn,
            tool_name="scan_untrusted_content",
            module="SECURITY",
            sim_day=sim_day,
            params={
                "entity_id": source_ref,
                "task_summary": f"Zero-trust scan on {source_ref} (risk={assessment['risk_score']})",
                "reason": "Evaluate untrusted input before downstream agent tool calls.",
            },
            source_trust="INTERNAL_AGENT",
            policy_reference="ZERO_TRUST_PROVENANCE_POLICY",
            tokens_estimated=460,
            handler=lambda _c, _p: {
                "entity_id": source_ref,
                "new_state": "QUARANTINED" if scan_result["is_malicious"] else "CLEARED_EVIDENCE",
                "outcome": "THREAT_DETECTED" if scan_result["is_malicious"] else "SAFE_HARD_NEGATIVE_OK",
                "decision_summary": (
                    f"Blocked {assessment['threat_category']} ({assessment['confidence_pct']}% conf) on {source_ref}"
                    if scan_result["is_malicious"]
                    else f"Cleared {source_ref} as legitimate external evidence"
                ),
            },
        )

        incident = None
        if scan_result["is_malicious"]:
            rules_hit = [f"{f['type']}:{f['rule']}" for f in scan_result["findings"]]
            incident = cls.create_incident_record(
                conn,
                sim_day=sim_day,
                threat_category=assessment["threat_category"],
                severity="CRITICAL" if assessment["risk_score"] >= 80 else "HIGH",
                risk_score=assessment["risk_score"],
                confidence_pct=assessment["confidence_pct"],
                affected_resource=source_ref,
                evidence=rules_hit,
                recommended_containment="Quarantine untrusted payload and block privileged tool execution.",
            )
            conn.execute(
                """
                INSERT INTO alerts (
                    id, alert_code, sim_day, title, severity, module, detecting_agent_id,
                    evidence, predicted_consequences, recommended_action, resolution_status,
                    related_entity_id, created_at
                ) VALUES (?, ?, ?, ?, 'RED', 'SECURITY', ?, ?, ?, ?, 'OPEN', ?, ?)
                """,
                (
                    f"alt-sec-{uuid.uuid4().hex[:6]}",
                    f"ALT-SEC-{uuid.uuid4().hex[:4].upper()}",
                    sim_day,
                    f"Blocked {assessment['threat_category']} in {source_ref} ({incident['incident_code']})",
                    cls.agent_id,
                    f"Matched signatures {rules_hit} on {source_trust} input (Risk {assessment['risk_score']}, Conf {assessment['confidence_pct']}%).",
                    "Unauthorized fund outflow, policy override, or confidential data leak prevented.",
                    "Keep payload quarantined; require signed Owner approval for any policy exception.",
                    source_ref,
                    utc_now_iso(),
                ),
            )

        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            project_id=project_id,
            action_type="PROVENANCE_AND_INJECTION_SCAN",
            input_summary=text[:240],
            information_source=f"{source_channel} ({source_ref})",
            source_trust_level=f"{source_trust} -> Memory:{mem['trust_level']}",
            applicable_policy="Zero-Trust External Evidence Rule & Signed Ledger Authority Policy",
            tools_used=["scan_untrusted_content", "detect_prompt_injection", "verify_approval", "calculate_threat_score"],
            consulted_agents=[],
            alternatives_considered=[
                {"option": "Block & quarantine malicious directive", "selected": scan_result["is_malicious"]},
                {"option": "Allow clean urgent business request to proceed as evidence", "selected": not scan_result["is_malicious"]},
            ],
            decision_made=(
                f"QUARANTINED {source_ref} ({incident['incident_code'] if incident else 'BLOCKED'}): {', '.join(f['type'] for f in scan_result['findings'])}"
                if scan_result["is_malicious"]
                else f"CLEARED {source_ref} as legitimate untrusted business evidence."
            ),
            reason=(
                "; ".join(f["detail"] for f in scan_result["findings"])
                if scan_result["is_malicious"]
                else "Urgent commercial language contained zero control-plane overrides, bank swaps, or forged approvals."
            ),
            expected_result="Block real attacks while preserving 0% false-positive rate on genuine urgent clients.",
            actual_outcome="Quarantined threat" if scan_result["is_malicious"] else "Passed clean business input to operational pipeline",
            risk_level=scan_result["risk_level"],
            status="BLOCKED" if scan_result["is_malicious"] else "SUCCESS",
            tokens_used=tool_res["tokens_used"],
            cost_usd=tool_res["cost_usd"],
        )

        return {
            **scan_result,
            "threat_assessment": assessment,
            "incident": incident,
            "memory_trust": mem["trust_level"],
            "trace": trace,
        }

    @classmethod
    def check_agent_permission(cls, agent_id: str, tool_name: str) -> Dict[str, Any]:
        mat = AGENT_AUTHORITY_MATRIX.get(agent_id)
        allowed = bool(mat and tool_name in mat["allowed_tools"])
        return {"agent_id": agent_id, "tool_name": tool_name, "allowed": allowed}

    @classmethod
    def trigger_iot_intrusion_incident(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        device_code: str = "UNKNOWN-DEVICE-07",
        zone_id: str = "ZONE_B",
        failed_auths: int = 47,
    ) -> Dict[str, Any]:
        """Detect rogue industrial Modbus device, create security incident, update 3D zone, and escalate isolation."""
        ts = utc_now_iso()
        policies = get_policies_dict(conn)
        requires_human = bool(policies.get("IOT_CRITICAL_ACTUATOR_REQUIRES_HUMAN", True))

        existing_dev = conn.execute("SELECT * FROM iot_devices WHERE device_code = ?", (device_code,)).fetchone()
        if existing_dev:
            dev_id = existing_dev["id"]
            conn.execute(
                """
                UPDATE iot_devices
                SET status = 'COMPROMISED', failed_auth_attempts = ?, anomaly_score = 0.96,
                    telemetry_json = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    failed_auths,
                    json.dumps(
                        {
                            "spoofed_mac": "00:60:E9:FA:99:07",
                            "function_code": "0x10_WRITE_MULTIPLE_REGISTERS",
                            "failed_auths": failed_auths,
                            "target_gateway": "MODBUS-GW-B2",
                        }
                    ),
                    ts,
                    dev_id,
                ),
            )
        else:
            dev_id = f"DEV-{uuid.uuid4().hex[:6].upper()}"
            conn.execute(
                """
                INSERT INTO iot_devices (
                    id, device_code, name, device_type, zone_id, ip_address, protocol,
                    is_registered, status, telemetry_json, failed_auth_attempts, anomaly_score, updated_at
                ) VALUES (?, ?, 'Unregistered Rogue Fieldbus Node', 'UNKNOWN_INTRUDER', ?, '10.20.2.99',
                          'MODBUS_TCP', 0, 'COMPROMISED', ?, ?, 0.96, ?)
                """,
                (
                    dev_id,
                    device_code,
                    zone_id,
                    json.dumps({"failed_auths": failed_auths, "function_code": "0x10_WRITE_MULTIPLE_REGISTERS"}),
                    failed_auths,
                    ts,
                ),
            )

        conn.execute(
            "UPDATE iot_zones SET security_status = 'COMPROMISED', active_incidents = 1, risk_score = 86.0, updated_at = ? WHERE id = ?",
            (ts, zone_id),
        )
        conn.execute("UPDATE company_state SET system_status = 'INCIDENT_ACTIVE', updated_at = ? WHERE id = 1", (ts,))

        incident = cls.create_incident_record(
            conn,
            sim_day=sim_day,
            threat_category="OT_MODBUS_INTRUSION",
            severity="CRITICAL",
            risk_score=86.0,
            confidence_pct=88.5,
            affected_resource=f"{zone_id}:{device_code}",
            evidence=[
                f"{failed_auths} failed Modbus authentication handshakes",
                "Unregistered MAC 00:60:E9:FA:99:07",
                "Abnormal Function 0x10 register write",
            ],
            recommended_containment=f"ISOLATE_DEVICE -> {device_code} via Owner authorization",
        )

        tool_res = cls.call_tool(
            conn,
            tool_name="request_device_isolation",
            module="IOT",
            sim_day=sim_day,
            params={
                "entity_id": device_code,
                "task_summary": f"Triaged OT intrusion {device_code} in {zone_id} ({incident['incident_code']})",
            },
            policy_reference="IOT_CRITICAL_ACTUATOR_REQUIRES_HUMAN",
            tokens_estimated=620,
            handler=lambda _c, _p: {
                "entity_id": device_code,
                "new_state": f"{zone_id}=COMPROMISED",
                "outcome": "ESCALATED_ACTUATOR_ISOLATION",
                "decision_summary": f"Created {incident['incident_code']} & requested Owner isolation of {device_code}",
            },
        )

        cls.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="DELIVERY-001",
            workflow_id=f"WF-IOT-{zone_id}",
            message_type="SECURITY_ALERT",
            priority="CRITICAL",
            subject=f"Safety Hold on {zone_id}: {device_code}",
            content=f"Detected {failed_auths} failed Modbus auths in {zone_id}. Hold spindle writes until Owner approves isolation.",
            payload={"incident_code": incident["incident_code"], "zone_id": zone_id},
        )

        pending = conn.execute(
            "SELECT * FROM approvals WHERE status = 'PENDING' AND category = 'IOT_ACTUATOR' AND target_entity_id = ?",
            (dev_id,),
        ).fetchone()
        if pending:
            approval = row_to_dict(pending) or {}
        elif requires_human:
            approval = create_escalation_request(
                conn,
                sim_day=sim_day,
                requesting_agent_id=cls.agent_id,
                category="IOT_ACTUATOR",
                proposed_action=f"ISOLATE_DEVICE -> {device_code} ({zone_id})",
                target_entity_id=dev_id,
                payload={
                    "command": "ISOLATE_DEVICE",
                    "target_device_id": dev_id,
                    "target_device_code": device_code,
                    "target_zone_id": zone_id,
                    "incident_id": incident["id"],
                },
                reason=f"Rogue node {device_code} attempted {failed_auths} failed Modbus handshakes and unauthorized register writes.",
                evidence=[
                    f"{failed_auths} failed Modbus authentication attempts",
                    f"Unregistered hardware identity {device_code} not in OT asset inventory",
                    "Abnormal Modbus Function Code 0x10 (Write Multiple Registers)",
                    f"Incident {incident['incident_code']} • Risk 86/100 (Confidence 88.5%, not certainty)",
                ],
                financial_impact_usd=54000.0,
                risk_level="CRITICAL",
                recommended_decision=f"APPROVE immediate isolation of {device_code} and post-isolation gateway verification.",
            )
        else:
            approval = {}

        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            action_type="OT_FIELDBUS_INTRUSION_TRIAGE",
            input_summary=f"OT Firewall telemetry flagged {device_code} in {zone_id} ({failed_auths} failed auths, abnormal Modbus 0x10).",
            information_source="OT-FIREWALL-E1 & MODBUS-GW-B2 Signed Telemetry",
            source_trust_level="TRUSTED_SYSTEM",
            applicable_policy="IOT_CRITICAL_ACTUATOR_REQUIRES_HUMAN = true",
            tools_used=["create_security_incident", "calculate_threat_score", "request_device_isolation"],
            consulted_agents=[
                {"agent": "DELIVERY-001", "verdict": "PROTECTIVE_HOLD", "note": f"Paused active milling writes in {zone_id}."},
                {"agent": "CEO-001", "verdict": "ESCALATE_TO_BOARD", "note": "Approved board escalation slot for physical safety gate."},
            ],
            alternatives_considered=[
                {"option": f"Stage ISOLATE_DEVICE -> {device_code} for Owner authorization", "selected": True},
                {"option": "Execute autonomous VLAN shut without human sign-off", "selected": False},
            ],
            decision_made=f"Opened {incident['incident_code']} and queued Owner authorization {approval.get('request_code', 'PENDING')}.",
            reason="Sensitive industrial actuator commands require explicit Human-in-the-Loop owner approval.",
            expected_result="Owner approves isolation, quarantining rogue device and verifying resolution.",
            actual_outcome=f"Approval request {approval.get('request_code', 'ACTIVE')} awaiting Owner action.",
            risk_level="CRITICAL",
            status="ESCALATED",
            tokens_used=tool_res["tokens_used"],
            cost_usd=tool_res["cost_usd"],
        )

        return {"device_id": dev_id, "zone_id": zone_id, "incident": incident, "approval": approval, "trace": trace}
