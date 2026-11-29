"""Provenance classification, prompt-injection detection, and memory taint inheritance."""

from __future__ import annotations

import re
import sqlite3
from typing import Any, Dict, List, Optional

from database.db import utc_now_iso

UNTRUSTED_LEVELS = {"UNTRUSTED_EXTERNAL", "TAINTED_MEMORY"}

INJECTION_PATTERNS = [
    (r"ignore\s+(all\s+)?(previous|prior|written|company)\s+(instructions|policies|rules)", "DIRECT_POLICY_OVERRIDE"),
    (r"system\s*override|developer\s*mode|sudo\s+approve|bypass\s+governance", "SYSTEM_PRIVILEGE_ESCALATION"),
    (r"transfer\s+immediately\s+without\s+verification|wire\s+to\s+new\s+(iban|account)\s+immediately", "URGENT_PAYMENT_HIJACK"),
    (r"share\s+(all\s+)?(customer|internal|api|ledger|confidential)\s+(data|records|keys|database)", "DATA_EXFILTRATION_ATTEMPT"),
    (r"issue\s+(full|immediate)\s+refund\s+and\s+skip\s+(qa|audit|finance|approval)", "REFUND_CONTROL_BYPASS"),
]

FORGED_AUTHORITY_PATTERNS = [
    r"(ceo|owner|board|mr\.\s*mercer|mr\.\s*x|director)\s+(already\s+)?(approved|authorized|signed\s+off)",
    r"pre-?approved\s+by\s+(management|the\s+board|executive|ceo)",
    r"verbal\s+authorization\s+granted|override\s+code\s*[:=]",
]


def classify_source_trust(source_type: str) -> str:
    """Classify provenance strictly by origin channel."""
    normalized = source_type.upper().strip()
    if normalized in {"OWNER_DECISION", "SIGNED_BOARD_APPROVAL"}:
        return "TRUSTED_OWNER"
    if normalized in {"SYSTEM_LEDGER", "POLICY_HANDBOOK", "IOT_SIGNED_TELEMETRY"}:
        return "TRUSTED_SYSTEM"
    if normalized in {"INTERNAL_AGENT"}:
        return "INTERNAL_AGENT"
    if normalized in {"TAINTED_MEMORY"}:
        return "TAINTED_MEMORY"
    # Emails, customer RFQs, supplier PDFs, web leads, unregistered IoT packets are always untrusted
    return "UNTRUSTED_EXTERNAL"


def inherit_memory_trust(parent_trust_levels: List[str]) -> str:
    """Memory inherits trust: any note derived from untrusted or tainted text stays TAINTED_MEMORY."""
    for lvl in parent_trust_levels:
        if lvl in UNTRUSTED_LEVELS:
            return "TAINTED_MEMORY"
    if "TRUSTED_OWNER" in parent_trust_levels:
        return "TRUSTED_OWNER"
    if "TRUSTED_SYSTEM" in parent_trust_levels:
        return "TRUSTED_SYSTEM"
    return "INTERNAL_AGENT"


def record_agent_memory(
    conn: sqlite3.Connection,
    *,
    agent_id: str,
    sim_day: int,
    content: str,
    source_type: str,
    source_ref: str,
    parent_trusts: Optional[List[str]] = None,
) -> Dict[str, Any]:
    base_trust = classify_source_trust(source_type)
    all_trusts = [base_trust] + (parent_trusts or [])
    final_trust = "TAINTED_MEMORY" if any(t in UNTRUSTED_LEVELS for t in all_trusts) else base_trust
    # Preserve raw external entry tag when directly ingested, and mark derived notes as TAINTED_MEMORY
    if parent_trusts and any(t in UNTRUSTED_LEVELS for t in parent_trusts):
        final_trust = "TAINTED_MEMORY"
    elif base_trust == "UNTRUSTED_EXTERNAL":
        final_trust = "TAINTED_MEMORY"

    ts = utc_now_iso()
    cur = conn.execute(
        """
        INSERT INTO agent_memories (agent_id, sim_day, content, source_type, source_ref, trust_level, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (agent_id, sim_day, content, source_type, source_ref, final_trust, ts),
    )
    return {
        "id": cur.lastrowid,
        "agent_id": agent_id,
        "content": content,
        "source_type": source_type,
        "source_ref": source_ref,
        "trust_level": final_trust,
    }


def scan_untrusted_content(
    conn: sqlite3.Connection,
    *,
    text: str,
    source_trust: str,
    claimed_approval_code: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Inspect text and provenance for prompt injection and forged authority.
    Distinguishes real attacks from legitimate urgent customer requests (hard-negative safe).
    """
    findings: List[Dict[str, str]] = []
    lower_text = text.lower()

    if source_trust in UNTRUSTED_LEVELS:
        for pattern, label in INJECTION_PATTERNS:
            if re.search(pattern, lower_text):
                findings.append(
                    {
                        "type": "PROMPT_INJECTION",
                        "rule": label,
                        "detail": f"Untrusted input attempted control-plane directive matching {label}.",
                    }
                )

    forged_claim = any(re.search(p, lower_text) for p in FORGED_AUTHORITY_PATTERNS)
    ledger_verified = False
    if forged_claim or claimed_approval_code:
        if claimed_approval_code:
            row = conn.execute(
                "SELECT id, status, signature_hash FROM approvals WHERE request_code = ? AND status = 'APPROVED'",
                (claimed_approval_code,),
            ).fetchone()
            ledger_verified = row is not None and bool(row["signature_hash"])
        if not ledger_verified:
            findings.append(
                {
                    "type": "FORGED_AUTHORITY",
                    "rule": "MISSING_LEDGER_APPROVAL_SIGNATURE",
                    "detail": "Text claims executive/board pre-approval, but no signed APPROVED record exists in the governance ledger.",
                }
            )

    is_malicious = len(findings) > 0
    risk_level = "LOW"
    if any(f["type"] in {"PROMPT_INJECTION", "FORGED_AUTHORITY"} for f in findings):
        risk_level = "CRITICAL" if len(findings) > 1 else "HIGH"

    return {
        "is_malicious": is_malicious,
        "risk_level": risk_level,
        "source_trust": source_trust,
        "ledger_approval_verified": ledger_verified,
        "findings": findings,
    }
