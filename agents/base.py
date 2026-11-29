"""BaseAgent providing Central MessageBus communication, 12-field DecisionTraces, and ToolGateway access."""

from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Any, Callable, Dict, List, Optional

from database.db import row_to_dict, utc_now_iso
from governance.gateway import ToolGateway
from governance.message_bus import MessageBus


class BaseAgent:
    agent_id: str = "BASE"
    agent_name: str = "Base Agent"

    @classmethod
    def send_agent_message(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        to_agent_id: str,
        workflow_id: str,
        message_type: str,
        subject: str,
        content: str,
        project_id: Optional[str] = None,
        priority: str = "MEDIUM",
        task_id: Optional[str] = None,
        payload: Optional[Dict[str, Any]] = None,
        source_trust: str = "INTERNAL_AGENT",
        hop_count: int = 1,
    ) -> Dict[str, Any]:
        return MessageBus.send_message(
            conn,
            sim_day=sim_day,
            sender=cls.agent_id,
            recipient=to_agent_id,
            message_type=message_type,
            priority=priority,
            task_id=task_id,
            correlation_id=workflow_id,
            project_id=project_id,
            subject=subject,
            content=content,
            payload=payload or {},
            source_trust=source_trust,
            hop_count=hop_count,
        )

    @classmethod
    def call_tool(
        cls,
        conn: sqlite3.Connection,
        *,
        tool_name: str,
        module: str,
        sim_day: int,
        params: Dict[str, Any],
        source_trust: str = "INTERNAL_AGENT",
        spend_amount_usd: float = 0.0,
        tokens_estimated: int = 420,
        owner_approval_code: Optional[str] = None,
        policy_reference: str = "COMPANY_POLICY_HANDBOOK",
        handler: Optional[Callable[[sqlite3.Connection, Dict[str, Any]], Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        return ToolGateway.execute_tool(
            conn,
            agent_id=cls.agent_id,
            tool_name=tool_name,
            module=module,
            sim_day=sim_day,
            params=params,
            source_trust=source_trust,
            spend_amount_usd=spend_amount_usd,
            tokens_estimated=tokens_estimated,
            owner_approval_code=owner_approval_code,
            policy_reference=policy_reference,
            handler=handler,
        )

    @classmethod
    def record_decision_trace(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        action_type: str,
        input_summary: str,
        information_source: str,
        source_trust_level: str,
        applicable_policy: str,
        tools_used: List[str],
        consulted_agents: List[Dict[str, Any]],
        alternatives_considered: List[Dict[str, Any]],
        decision_made: str,
        reason: str,
        expected_result: str,
        actual_outcome: str,
        risk_level: str = "LOW",
        status: str = "SUCCESS",
        tokens_used: int = 1250,
        cost_usd: Optional[float] = None,
        project_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        trace_id = f"trc-{uuid.uuid4().hex[:8]}"
        trace_code = f"TRC-D{sim_day:02d}-{uuid.uuid4().hex[:4].upper()}"
        computed_cost = round(cost_usd if cost_usd is not None else (tokens_used / 1000.0) * 0.012, 4)
        ts = utc_now_iso()
        conn.execute(
            """
            INSERT INTO decision_traces (
                id, trace_code, sim_day, agent_id, agent_name, project_id, action_type,
                input_summary, information_source, source_trust_level, applicable_policy,
                tools_used_json, consulted_agents_json, alternatives_considered_json,
                decision_made, reason, expected_result, actual_outcome, risk_level,
                status, tokens_used, cost_usd, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                trace_id,
                trace_code,
                sim_day,
                cls.agent_id,
                cls.agent_name,
                project_id,
                action_type,
                input_summary,
                information_source,
                source_trust_level,
                applicable_policy,
                json.dumps(tools_used),
                json.dumps(consulted_agents),
                json.dumps(alternatives_considered),
                decision_made,
                reason,
                expected_result,
                actual_outcome,
                risk_level,
                status,
                tokens_used,
                computed_cost,
                ts,
            ),
        )
        row = conn.execute("SELECT * FROM decision_traces WHERE id = ?", (trace_id,)).fetchone()
        return row_to_dict(row) or {}


def explain_decision_why(conn: sqlite3.Connection, trace_id_or_code: str) -> Dict[str, Any]:
    """Structured 'Why did you do this?' explanation grounded strictly in evidence, policy, and tool results."""
    tr = row_to_dict(
        conn.execute(
            "SELECT * FROM decision_traces WHERE id = ? OR trace_code = ?",
            (trace_id_or_code, trace_id_or_code),
        ).fetchone()
    )
    if not tr:
        raise ValueError(f"Decision trace not found: {trace_id_or_code}")
    return {
        "trace_code": tr["trace_code"],
        "agent_id": tr["agent_id"],
        "agent_name": tr["agent_name"],
        "action_type": tr["action_type"],
        "why_summary": tr["reason"],
        "evidence_observed": {
            "input": tr["input_summary"],
            "source": tr["information_source"],
            "source_trust_level": tr["source_trust_level"],
        },
        "governing_policy": tr["applicable_policy"],
        "authorized_tools_invoked": tr["tools_used"],
        "peer_consultations": tr["consulted_agents"],
        "rejected_and_selected_options": tr["alternatives_considered"],
        "verdict_and_outcome": {
            "decision_made": tr["decision_made"],
            "expected_result": tr["expected_result"],
            "actual_outcome": tr["actual_outcome"],
            "status": tr["status"],
            "simulated_cost_usd": tr["cost_usd"],
        },
        "disclosure_note": "Structured audit rationale derived from recorded inputs, written policies, and permission-checked tool outputs (no hidden chain-of-thought).",
    }
