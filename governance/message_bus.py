"""Mandatory Central Inter-Agent Message Bus & Task Orchestration Queue for AUTOGEt."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from database.db import append_audit_ledger, row_to_dict, rows_to_dicts, utc_now_iso

ALLOWED_MESSAGE_TYPES = {
    "TASK_REQUEST",
    "TASK_ACCEPTED",
    "TASK_REJECTED",
    "FEASIBILITY_REQUEST",
    "FEASIBILITY_RESULT",
    "COST_ESTIMATE_REQUEST",
    "COST_ESTIMATE_RESULT",
    "RESOURCE_REQUEST",
    "RESOURCE_AVAILABLE",
    "PROCUREMENT_REQUEST",
    "PAYMENT_VALIDATION_REQUEST",
    "TAX_VALIDATION_REQUEST",
    "TAX_VALIDATION_RESULT",
    "SECURITY_ALERT",
    "RISK_ASSESSMENT",
    "APPROVAL_REQUIRED",
    "APPROVAL_GRANTED",
    "APPROVAL_DENIED",
    "PROJECT_COMPLETED",
    "INVOICE_REQUEST",
    "REPORT_GENERATED",
    "HANDOFF",
    "CONSULTATION",
    "CONFLICT",
    "RESOLUTION",
    "ESCALATION",
    "SECURITY_VETO",
}

MAX_CONVERSATION_HOPS = 12


class MessageBus:
    """
    Central structured JSON message bus enforcing:
    - Unique message_id (MSG-0001+)
    - Duplicate message detection (idempotency hash)
    - Hop-count ceiling (prevents infinite agent conversations!)
    - Retry & timeout routing to Dead-Letter Queue (DEAD_LETTER)
    - Explicit message acknowledgment
    """

    @classmethod
    def send_message(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        sender: str,
        recipient: str,
        message_type: str,
        subject: str,
        content: str,
        payload: Optional[Dict[str, Any]] = None,
        priority: str = "MEDIUM",
        task_id: Optional[str] = None,
        correlation_id: Optional[str] = None,
        project_id: Optional[str] = None,
        source_trust: str = "INTERNAL_AGENT",
        hop_count: int = 1,
        max_retries: int = 3,
        auto_ack: bool = True,
    ) -> Dict[str, Any]:
        ts = utc_now_iso()
        sim_ts = f"DAY-{sim_day:02d}T{ts[11:]}"
        payload_dict = payload or {}
        corr = correlation_id or project_id or f"CORR-D{sim_day:02d}"
        mtype = message_type.upper().strip()

        # Duplicate detection within same day/correlation/type/payload
        dedup_raw = f"{sim_day}|{sender}|{recipient}|{mtype}|{corr}|{subject}|{json.dumps(payload_dict, sort_keys=True)}"
        dedup_hash = hashlib.sha256(dedup_raw.encode("utf-8")).hexdigest()[:24]

        existing = conn.execute(
            "SELECT * FROM agent_messages WHERE dedup_hash = ? AND status != 'DEAD_LETTER'",
            (dedup_hash,),
        ).fetchone()
        if existing:
            return {**(row_to_dict(existing) or {}), "duplicate_prevented": True}

        last = conn.execute("SELECT id FROM agent_messages ORDER BY id DESC LIMIT 1").fetchone()
        seq = (int(last["id"]) + 1) if last else 1
        msg_id = f"MSG-{seq:04d}-{uuid.uuid4().hex[:3].upper()}"

        # Prevent infinite agent loops: route excessive hop chains to DEAD_LETTER
        status = "DEAD_LETTER" if hop_count > MAX_CONVERSATION_HOPS else ("ACKNOWLEDGED" if auto_ack else "PENDING")

        conn.execute(
            """
            INSERT INTO agent_messages (
                message_id, sim_day, sender, recipient, from_agent_id, to_agent_id,
                workflow_id, task_id, correlation_id, project_id, message_type,
                priority, subject, content, payload_json, source_trust, status,
                retry_count, max_retries, hop_count, dedup_hash, timestamp, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
            """,
            (
                msg_id,
                sim_day,
                sender,
                recipient,
                sender,
                recipient,
                corr,
                task_id,
                corr,
                project_id,
                mtype,
                priority.upper(),
                subject,
                content,
                json.dumps(payload_dict),
                source_trust,
                status,
                max_retries,
                hop_count,
                dedup_hash,
                sim_ts,
                ts,
            ),
        )

        if status == "DEAD_LETTER":
            append_audit_ledger(
                conn,
                sim_day=sim_day,
                module="AGENTS",
                actor=sender,
                action="MESSAGE_DEAD_LETTERED",
                entity_id=msg_id,
                previous_state=f"hop_count={hop_count}",
                new_state="DEAD_LETTER",
                reason=f"Conversation hop limit ({MAX_CONVERSATION_HOPS}) exceeded between {sender} and {recipient}.",
                outcome="DEAD_LETTER_QUEUED",
            )

        row = conn.execute("SELECT * FROM agent_messages WHERE message_id = ?", (msg_id,)).fetchone()
        return row_to_dict(row) or {}

    @classmethod
    def acknowledge_message(cls, conn: sqlite3.Connection, message_id: str) -> Dict[str, Any]:
        conn.execute(
            "UPDATE agent_messages SET status = 'ACKNOWLEDGED' WHERE message_id = ? AND status = 'PENDING'",
            (message_id,),
        )
        row = conn.execute("SELECT * FROM agent_messages WHERE message_id = ?", (message_id,)).fetchone()
        return row_to_dict(row) or {}

    @classmethod
    def retry_or_dead_letter(cls, conn: sqlite3.Connection, message_id: str, error_reason: str) -> Dict[str, Any]:
        row = row_to_dict(conn.execute("SELECT * FROM agent_messages WHERE message_id = ?", (message_id,)).fetchone())
        if not row:
            raise ValueError(f"Message not found: {message_id}")
        next_retry = int(row["retry_count"]) + 1
        new_status = "DEAD_LETTER" if next_retry > int(row["max_retries"]) else "PENDING"
        conn.execute(
            "UPDATE agent_messages SET retry_count = ?, status = ?, content = ? WHERE message_id = ?",
            (next_retry, new_status, f"{row['content']} [Retry {next_retry}: {error_reason}]", message_id),
        )
        updated = conn.execute("SELECT * FROM agent_messages WHERE message_id = ?", (message_id,)).fetchone()
        return row_to_dict(updated) or {}

    @classmethod
    def create_task(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        assigned_agent_id: str,
        created_by_agent_id: str,
        title: str,
        description: str,
        priority: str = "MEDIUM",
        correlation_id: Optional[str] = None,
        depends_on: Optional[List[str]] = None,
        deadline_day: Optional[int] = None,
    ) -> Dict[str, Any]:
        ts = utc_now_iso()
        # Prevent duplicate active task assignment
        dup = conn.execute(
            "SELECT * FROM agent_tasks WHERE assigned_agent_id = ? AND title = ? AND correlation_id IS ? AND status IN ('PENDING', 'IN_PROGRESS')",
            (assigned_agent_id, title, correlation_id),
        ).fetchone()
        if dup:
            return row_to_dict(dup) or {}

        cnt = conn.execute("SELECT COUNT(*) AS c FROM agent_tasks").fetchone()["c"]
        tid = f"tsk-{uuid.uuid4().hex[:8]}"
        tcode = f"TASK-{int(cnt) + 1:03d}"
        conn.execute(
            """
            INSERT INTO agent_tasks (
                id, task_code, sim_day, assigned_agent_id, created_by_agent_id,
                title, description, priority, status, depends_on_json,
                correlation_id, deadline_day, result_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, '{}', ?, ?)
            """,
            (
                tid,
                tcode,
                sim_day,
                assigned_agent_id,
                created_by_agent_id,
                title,
                description,
                priority.upper(),
                json.dumps(depends_on or []),
                correlation_id,
                deadline_day or (sim_day + 3),
                ts,
                ts,
            ),
        )
        cls.send_message(
            conn,
            sim_day=sim_day,
            sender=created_by_agent_id,
            recipient=assigned_agent_id,
            message_type="TASK_REQUEST",
            priority=priority,
            task_id=tcode,
            correlation_id=correlation_id,
            subject=f"Task Assigned: {title}",
            content=description,
            payload={"task_code": tcode, "deadline_day": deadline_day or (sim_day + 3)},
        )
        row = conn.execute("SELECT * FROM agent_tasks WHERE id = ?", (tid,)).fetchone()
        return row_to_dict(row) or {}

    @classmethod
    def complete_task(
        cls,
        conn: sqlite3.Connection,
        task_code: str,
        result: Dict[str, Any],
        status: str = "COMPLETED",
    ) -> Dict[str, Any]:
        conn.execute(
            "UPDATE agent_tasks SET status = ?, result_json = ?, updated_at = ? WHERE task_code = ? OR id = ?",
            (status, json.dumps(result), utc_now_iso(), task_code, task_code),
        )
        row = conn.execute("SELECT * FROM agent_tasks WHERE task_code = ? OR id = ?", (task_code, task_code)).fetchone()
        return row_to_dict(row) or {}
