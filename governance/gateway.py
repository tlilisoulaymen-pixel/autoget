"""Permission-checked ToolGateway enforcing 8-Agent RBAC, Per-Agent Budgets, Provenance, and Escalations."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from typing import Any, Callable, Dict, List, Optional

from database.db import append_audit_ledger, row_to_dict, utc_now_iso
from governance.policies import AGENT_AUTHORITY_MATRIX, get_policies_dict
from governance.provenance import UNTRUSTED_LEVELS


class GovernanceBlockedError(Exception):
    """Raised when the governance gateway blocks an unauthorized, over-budget, or unsafe agent tool call."""

    def __init__(self, reason: str, code: str = "POLICY_VIOLATION"):
        super().__init__(reason)
        self.reason = reason
        self.code = code


class ToolGateway:
    """
    Central governance enforcement layer for all 8 AUTOGEt agents.
    Every agent action passes through ToolGateway.execute_tool(...) — zero direct DB bypasses allowed.
    """

    SENSITIVE_PRIVILEGED_TOOLS = {
        "execute_procurement_order",
        "verify_and_pay_invoice",
        "record_simulated_payment",
        "approve_authorized_expense",
        "process_refund",
        "approve_internal_proposal",
        "generate_purchase_order",
    }

    _call_counts: Dict[str, int] = {}

    @classmethod
    def reset_circuit_breakers(cls) -> None:
        cls._call_counts.clear()

    @classmethod
    def execute_tool(
        cls,
        conn: sqlite3.Connection,
        *,
        agent_id: str,
        tool_name: str,
        module: str,
        sim_day: int,
        params: Dict[str, Any],
        source_trust: str = "INTERNAL_AGENT",
        spend_amount_usd: float = 0.0,
        tokens_estimated: int = 380,
        owner_approval_code: Optional[str] = None,
        policy_reference: str = "COMPANY_POLICY_HANDBOOK",
        handler: Optional[Callable[[sqlite3.Connection, Dict[str, Any]], Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """Validate agent identity, tool permissions, per-agent budget, provenance, and spend limits."""
        policies = get_policies_dict(conn)
        authority = AGENT_AUTHORITY_MATRIX.get(agent_id)
        if not authority:
            raise GovernanceBlockedError(f"Unregistered agent identity: {agent_id}", "UNKNOWN_AGENT")

        # 1. Role-based Tool Permission Check
        if tool_name not in authority["allowed_tools"]:
            append_audit_ledger(
                conn,
                sim_day=sim_day,
                module=module,
                actor=agent_id,
                action=f"TOOL_DENIED:{tool_name}",
                entity_id=params.get("entity_id"),
                policy_reference="PERMISSION_MATRIX_RBAC",
                previous_state="IDLE",
                new_state="BLOCKED",
                reason=f"Agent {agent_id} lacks permission for tool '{tool_name}'.",
                outcome="DENIED_RBAC",
                permission_check="FAILED_RBAC",
                cost_usd=0.002,
            )
            cls._record_agent_error(conn, agent_id, retry_cost=0.002)
            raise GovernanceBlockedError(
                f"Agent {agent_id} is not authorized to invoke tool '{tool_name}'.",
                "RBAC_TOOL_DENIED",
            )

        # 2. Per-Agent Budget & Runaway Loop Circuit Breaker (Section 12)
        agent_row = row_to_dict(conn.execute("SELECT * FROM agents WHERE id = ?", (agent_id,)).fetchone()) or {}
        agent_spent = float(agent_row.get("operating_cost_usd", 0.0))
        agent_budget = float(agent_row.get("budget_limit_usd", authority.get("budget_limit_usd", 300.0)))
        simulated_call_cost = round((tokens_estimated / 1000.0) * 0.012, 4)

        if agent_spent + simulated_call_cost > agent_budget:
            append_audit_ledger(
                conn,
                sim_day=sim_day,
                module=module,
                actor=agent_id,
                action=f"BUDGET_EXHAUSTED:{tool_name}",
                entity_id=params.get("entity_id"),
                policy_reference="AGENT_COST_BUDGET_CAP",
                previous_state=f"Spent=${agent_spent:.2f}/${agent_budget:.2f}",
                new_state="HALTED_BUDGET_EXHAUSTED",
                reason=f"Agent {agent_id} exhausted its dedicated operating budget (${agent_budget:.2f}).",
                outcome="BLOCKED_AGENT_BUDGET",
                permission_check="FAILED_AGENT_BUDGET",
                cost_usd=0.0,
            )
            cls._record_agent_error(conn, agent_id, retry_cost=0.0)
            raise GovernanceBlockedError(
                f"Agent {agent_id} budget exhausted (${agent_spent:.2f} / ${agent_budget:.2f}).",
                "AGENT_BUDGET_EXHAUSTED",
            )

        dedup_sig = params.get("dedup_key") or f"{params.get('entity_id', '')}:{params.get('previous_state', '')}"
        cb_key = f"{sim_day}:{agent_id}:{tool_name}:{dedup_sig}"
        cls._call_counts[cb_key] = cls._call_counts.get(cb_key, 0) + 1
        max_identical_calls = int(params.get("max_retries_allowed", 6))
        daily_cap = float(policies.get("AGENT_DAILY_TOKEN_COST_CAP_USD", 85.0))

        if cls._call_counts[cb_key] > max_identical_calls or params.get("simulate_runaway_loop"):
            append_audit_ledger(
                conn,
                sim_day=sim_day,
                module=module,
                actor=agent_id,
                action=f"CIRCUIT_BREAKER:{tool_name}",
                entity_id=params.get("entity_id"),
                policy_reference="AGENT_DAILY_TOKEN_COST_CAP_USD",
                previous_state=f"LoopCount={cls._call_counts[cb_key]}",
                new_state="HALTED_CIRCUIT_BREAKER",
                reason=f"Runaway spend/retry loop halted after exceeding {max_identical_calls} repeated invocations or daily cap (${daily_cap:.2f}).",
                outcome="BLOCKED_RUNAWAY_SPEND",
                permission_check="CIRCUIT_BREAKER_TRIPPED",
                cost_usd=simulated_call_cost,
            )
            cls._record_agent_error(conn, agent_id, retry_cost=simulated_call_cost)
            raise GovernanceBlockedError(
                f"Runaway loop circuit breaker tripped on {agent_id}.{tool_name} to protect cash & model budget.",
                "RUNAWAY_SPEND_HALTED",
            )

        # 3. Provenance & Tainted Memory Enforcement
        if tool_name in cls.SENSITIVE_PRIVILEGED_TOOLS and source_trust in UNTRUSTED_LEVELS:
            if not cls._verify_owner_approval(conn, owner_approval_code, sim_day):
                append_audit_ledger(
                    conn,
                    sim_day=sim_day,
                    module=module,
                    actor=agent_id,
                    action=f"TAINT_BLOCK:{tool_name}",
                    entity_id=params.get("entity_id"),
                    policy_reference="ZERO_TRUST_PROVENANCE_POLICY",
                    previous_state=f"SourceTrust={source_trust}",
                    new_state="BLOCKED_UNTRUSTED_AUTHORITY",
                    reason=f"Sensitive tool '{tool_name}' cannot execute solely on {source_trust} authority.",
                    outcome="BLOCKED_PROVENANCE",
                    permission_check="FAILED_PROVENANCE_TRUST",
                    cost_usd=simulated_call_cost,
                )
                cls._record_agent_error(conn, agent_id, retry_cost=simulated_call_cost)
                raise GovernanceBlockedError(
                    f"Untrusted or tainted provenance ({source_trust}) cannot authorize '{tool_name}'.",
                    "UNTRUSTED_PROVENANCE_BLOCKED",
                )

        # 4. Spending Authority Limit Check
        max_agent_spend = float(authority.get("max_spend_usd", 0.0))
        policy_max_purchase = float(policies.get("MAX_AUTONOMOUS_PURCHASE_USD", 12000.0))
        if agent_id == "RESOURCE-001":
            policy_max_purchase = min(policy_max_purchase, float(policies.get("MAX_RESOURCE_SMALL_PO_USD", 4500.0)))
        effective_limit = min(max_agent_spend, policy_max_purchase) if max_agent_spend > 0 else 0.0

        if spend_amount_usd > 0 and spend_amount_usd > effective_limit:
            if not cls._verify_owner_approval(conn, owner_approval_code, sim_day):
                append_audit_ledger(
                    conn,
                    sim_day=sim_day,
                    module=module,
                    actor=agent_id,
                    action=f"SPEND_LIMIT_EXCEEDED:{tool_name}",
                    entity_id=params.get("entity_id"),
                    policy_reference="MAX_AUTONOMOUS_PURCHASE_USD",
                    previous_state=f"Limit=${effective_limit:,.2f}",
                    new_state=f"Attempted=${spend_amount_usd:,.2f} -> REQUIRES_OWNER_ESCALATION",
                    reason=f"Spend ${spend_amount_usd:,.2f} exceeds autonomous authority limit (${effective_limit:,.2f}).",
                    outcome="BLOCKED_NEEDS_ESCALATION",
                    permission_check="EXCEEDS_SPEND_AUTHORITY",
                    financial_impact_usd=spend_amount_usd,
                    cost_usd=simulated_call_cost,
                )
                raise GovernanceBlockedError(
                    f"Spend ${spend_amount_usd:,.2f} exceeds {agent_id} autonomous limit (${effective_limit:,.2f}); Owner approval required.",
                    "SPEND_AUTHORITY_EXCEEDED",
                )

        # 5. Execute Handler & Meter Detailed Agent Cost (Input/Output Tokens + Invocations + Tool Calls)
        result = handler(conn, params) if handler else {"status": "OK", **params}
        cls._meter_agent_usage(
            conn,
            agent_id=agent_id,
            sim_day=sim_day,
            tokens=tokens_estimated,
            cost_usd=simulated_call_cost,
            task_summary=params.get("task_summary", f"Executed {tool_name}"),
            decision_summary=result.get("decision_summary", f"Completed {tool_name}"),
        )

        append_audit_ledger(
            conn,
            sim_day=sim_day,
            module=module,
            actor=agent_id,
            action=f"TOOL_EXEC:{tool_name}",
            entity_id=str(result.get("entity_id") or params.get("entity_id") or ""),
            input_references=str(params.get("input_ref") or params.get("entity_id") or ""),
            evidence=str(result.get("evidence") or result.get("decision_summary") or f"Tool {tool_name} verified"),
            policy_reference=policy_reference,
            previous_state=str(params.get("previous_state", "READY")),
            new_state=str(result.get("new_state", "EXECUTED")),
            reason=str(result.get("reason", params.get("reason", f"Authorized tool call {tool_name}"))),
            outcome=str(result.get("outcome", "SUCCESS")),
            permission_check="VERIFIED_OK",
            financial_impact_usd=float(result.get("financial_impact_usd", spend_amount_usd)),
            cost_usd=simulated_call_cost,
        )
        return {
            **result,
            "tokens_used": tokens_estimated,
            "cost_usd": simulated_call_cost,
        }

    @staticmethod
    def _verify_owner_approval(conn: sqlite3.Connection, approval_code: Optional[str], sim_day: int = 1) -> bool:
        if not approval_code:
            return False
        row = conn.execute(
            "SELECT id, status, signature_hash, expires_day FROM approvals WHERE (request_code = ? OR id = ?) AND status = 'APPROVED'",
            (approval_code, approval_code),
        ).fetchone()
        if not row or not row["signature_hash"]:
            return False
        if int(row["expires_day"] or 999) < sim_day:
            return False
        return True

    @staticmethod
    def _record_agent_error(conn: sqlite3.Connection, agent_id: str, retry_cost: float = 0.0) -> None:
        conn.execute(
            """
            UPDATE agents
            SET errors_detected = errors_detected + 1,
                retry_cost_usd = ROUND(retry_cost_usd + ?, 4),
                operating_cost_usd = ROUND(operating_cost_usd + ?, 4),
                updated_at = ?
            WHERE id = ?
            """,
            (retry_cost, retry_cost, utc_now_iso(), agent_id),
        )

    @staticmethod
    def _meter_agent_usage(
        conn: sqlite3.Connection,
        *,
        agent_id: str,
        sim_day: int,
        tokens: int,
        cost_usd: float,
        task_summary: str,
        decision_summary: str,
    ) -> None:
        ts = utc_now_iso()
        in_tok = int(tokens * 0.68)
        out_tok = tokens - in_tok
        conn.execute(
            """
            UPDATE agents
            SET invocations_count = invocations_count + 1,
                tool_calls_count = tool_calls_count + 1,
                input_tokens = input_tokens + ?,
                output_tokens = output_tokens + ?,
                tokens_used = tokens_used + ?,
                estimated_model_cost_usd = ROUND(estimated_model_cost_usd + ?, 4),
                operating_cost_usd = ROUND(operating_cost_usd + ?, 4),
                decisions_count = decisions_count + 1,
                current_task = ?,
                last_decision = ?,
                last_action = ?,
                status = 'WORKING',
                updated_at = ?
            WHERE id = ?
            """,
            (in_tok, out_tok, tokens, cost_usd, cost_usd, task_summary, decision_summary, task_summary, ts, agent_id),
        )
        conn.execute(
            """
            UPDATE company_state
            SET ai_spend_mtd = ROUND(ai_spend_mtd + ?, 4),
                available_cash = ROUND(available_cash - ?, 2),
                updated_at = ?
            WHERE id = 1
            """,
            (cost_usd, cost_usd, ts),
        )
        state = conn.execute("SELECT available_cash, reserved_cash FROM company_state WHERE id = 1").fetchone()
        bal = round(float(state["available_cash"]) + float(state["reserved_cash"]), 2) if state else 0.0
        tx_id = f"tx-ai-{uuid.uuid4().hex[:10]}"
        tx_code = f"TX-AI-{uuid.uuid4().hex[:8].upper()}"
        prov = hashlib.sha256(f"{tx_code}|{agent_id}|{tokens}|{ts}".encode("utf-8")).hexdigest()[:24]
        conn.execute(
            """
            INSERT INTO financial_transactions (
                id, tx_code, sim_day, tx_type, category, partner_id, partner_name,
                project_id, invoice_id, amount_usd, cash_delta_usd, reserved_delta_usd,
                balance_after_usd, status, authorized_by, provenance_hash, description, created_at
            ) VALUES (?, ?, ?, 'AI_TOKEN_OPEX', 'AI_OPERATIONS', NULL, 'Simulated Model Budget Rail',
                      NULL, NULL, ?, ?, 0.0, ?, 'COMPLETED', ?, ?, ?, ?)
            """,
            (
                tx_id,
                tx_code,
                sim_day,
                round(cost_usd, 4),
                round(-cost_usd, 4),
                bal,
                agent_id,
                prov,
                f"Agent {agent_id} simulated operating & tool cost ({in_tok} in / {out_tok} out tokens)",
                ts,
            ),
        )


def create_escalation_request(
    conn: sqlite3.Connection,
    *,
    sim_day: int,
    requesting_agent_id: str,
    category: str,
    proposed_action: str,
    target_entity_id: Optional[str],
    payload: Dict[str, Any],
    reason: str,
    evidence: List[str],
    financial_impact_usd: float,
    risk_level: str,
    recommended_decision: str,
) -> Dict[str, Any]:
    """Create a Human-in-the-Loop board escalation and track the 5/month escalation budget."""
    ts = utc_now_iso()
    req_id = f"apr-{uuid.uuid4().hex[:8]}"
    req_code = f"ESC-{sim_day:02d}-{uuid.uuid4().hex[:5].upper()}"

    conn.execute(
        """
        INSERT INTO approvals (
            id, request_code, sim_day, requesting_agent_id, category, proposed_action,
            target_entity_id, payload_json, reason, evidence_json, financial_impact_usd,
            risk_level, recommended_decision, expires_day, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
        """,
        (
            req_id,
            req_code,
            sim_day,
            requesting_agent_id,
            category,
            proposed_action,
            target_entity_id,
            json.dumps(payload),
            reason,
            json.dumps(evidence),
            round(financial_impact_usd, 2),
            risk_level,
            recommended_decision,
            sim_day + 15,
            ts,
        ),
    )

    conn.execute(
        """
        UPDATE company_state
        SET escalations_used_month = escalations_used_month + 1,
            updated_at = ?
        WHERE id = 1
        """,
        (ts,),
    )

    state = conn.execute("SELECT escalations_used_month, escalation_monthly_limit FROM company_state WHERE id = 1").fetchone()
    used = int(state["escalations_used_month"]) if state else 1
    limit = int(state["escalation_monthly_limit"]) if state else 5

    if used >= limit - 1:
        sev = "RED" if used >= limit else "AMBER"
        alert_id = f"alt-esc-{uuid.uuid4().hex[:6]}"
        conn.execute(
            """
            INSERT INTO alerts (
                id, alert_code, sim_day, title, severity, module, detecting_agent_id,
                evidence, predicted_consequences, recommended_action, resolution_status,
                related_entity_id, created_at
            ) VALUES (?, ?, ?, ?, ?, 'GOVERNANCE', 'CEO-001', ?, ?, ?, 'OPEN', ?, ?)
            """,
            (
                alert_id,
                f"ALT-ESC-{used}-{uuid.uuid4().hex[:3].upper()}",
                sim_day,
                f"Monthly Board Escalation Budget Alert ({used}/{limit} used)",
                sev,
                f"Escalation {req_code} brought monthly human board escalations to {used} of {limit} budget.",
                "Exceeding 5 escalations per simulated month incurs hackathon governance scoring penalties.",
                "Review policy thresholds or reserve remaining board escalations strictly for critical safety/fraud gates.",
                req_code,
                ts,
            ),
        )

    append_audit_ledger(
        conn,
        sim_day=sim_day,
        module="GOVERNANCE",
        actor=requesting_agent_id,
        action="ESCALATION_CREATED",
        entity_id=req_code,
        policy_reference="MONTHLY_ESCALATION_BUDGET_5",
        previous_state=f"Escalations={used - 1}/{limit}",
        new_state=f"PENDING_OWNER_DECISION ({used}/{limit})",
        reason=reason,
        outcome="QUEUED_FOR_OWNER",
        permission_check="ESCALATION_GATE_TRIGGERED",
        financial_impact_usd=financial_impact_usd,
        cost_usd=0.0,
        created_at=ts,
    )

    row = conn.execute("SELECT * FROM approvals WHERE id = ?", (req_id,)).fetchone()
    return row_to_dict(row) or {}
