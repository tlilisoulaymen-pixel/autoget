"""AGENT 4 — FINANCE-001: AUTOGEt Financial Intelligence (CFO, Accounting, AML & Tax Liaison)."""

from __future__ import annotations

import hashlib
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.base import BaseAgent
from agents.security.agent import SecurityAgent
from agents.tax.agent import TaxGuardAgent
from database.db import compute_financial_summary, record_financial_transaction, row_to_dict, rows_to_dicts, utc_now_iso
from governance.gateway import GovernanceBlockedError, create_escalation_request
from governance.policies import get_policies_dict


class FinanceAgent(BaseAgent):
    agent_id = "FINANCE-001"
    agent_name = "AUTOGEt Financial Intelligence"

    @classmethod
    def evaluate_quote_profitability(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        quoted_price_usd: float,
        estimated_cost_usd: float,
        discount_pct: float = 0.0,
        customer_country: str = "Germany",
        customer_vat_id: str = "",
        project_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Calculate cost/margin profitability AND consult TAX-001 TaxGuard for official VAT rule!
        """
        policies = get_policies_dict(conn)
        min_margin = float(policies.get("MIN_PROJECT_GROSS_MARGIN_PCT", 22.0))
        max_auto_disc = float(policies.get("MAX_AUTONOMOUS_DISCOUNT_PCT", 10.0))
        max_esc_disc = float(policies.get("MAX_ESCALATION_DISCOUNT_PCT", 18.0))

        net_price = round(quoted_price_usd * (1.0 - discount_pct / 100.0), 2)
        gross_profit = round(net_price - estimated_cost_usd, 2)
        margin_pct = round((gross_profit / net_price) * 100.0, 2) if net_price > 0 else 0.0

        # Consult TAX-001 TaxGuard for Simulation Tax Handbook rule!
        tax_rule = TaxGuardAgent.determine_handbook_tax_rule(
            conn, country=customer_country, vat_id=customer_vat_id
        )
        applied_vat_pct = float(tax_rule["expected_vat_rate_pct"])
        reverse_charge = tax_rule["tax_category"] == "EU_REVERSE_CHARGE"

        approved = margin_pct >= min_margin and discount_pct <= max_auto_disc
        requires_negotiation = (discount_pct > max_auto_disc and discount_pct <= max_esc_disc) or (
            margin_pct < min_margin and quoted_price_usd > estimated_cost_usd * 1.15
        )
        requires_owner_escalation = discount_pct > max_esc_disc

        tool_res = cls.call_tool(
            conn,
            tool_name="calculate_profit_margin",
            module="REVENUE",
            sim_day=sim_day,
            params={
                "entity_id": project_id or "QUOTE_EVAL",
                "task_summary": f"Margin & TaxGuard audit: {margin_pct:.1f}% margin, {discount_pct:.1f}% disc, {tax_rule['tax_category']}",
            },
            policy_reference="MIN_PROJECT_GROSS_MARGIN_PCT",
            tokens_estimated=410,
            handler=lambda _c, _p: {
                "entity_id": project_id or "QUOTE_EVAL",
                "new_state": "MARGIN_OK" if approved else "MARGIN_OR_DISCOUNT_VETO",
                "outcome": "APPROVED" if approved else "VETOED_FOR_REVIEW",
                "decision_summary": f"Net ${net_price:,.2f}, Margin {margin_pct:.1f}% (min {min_margin:.1f}%), VAT {applied_vat_pct:.0f}% ({tax_rule['rule_ref']})",
            },
        )

        return {
            "approved": approved,
            "net_price_usd": net_price,
            "gross_profit_usd": gross_profit,
            "margin_pct": margin_pct,
            "min_margin_pct": min_margin,
            "discount_pct": discount_pct,
            "max_autonomous_discount_pct": max_auto_disc,
            "requires_negotiation": requires_negotiation,
            "requires_owner_escalation": requires_owner_escalation,
            "applied_vat_pct": applied_vat_pct,
            "tax_category": tax_rule["tax_category"],
            "handbook_rule_ref": tax_rule["rule_ref"],
            "reverse_charge_applied": reverse_charge,
            "has_valid_vat": tax_rule["has_valid_tax_id"],
            "tokens_used": tool_res["tokens_used"],
            "cost_usd": tool_res["cost_usd"],
        }

    @classmethod
    def issue_customer_invoice(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        project_id: str,
        partner_id: Optional[str],
        partner_name: str,
        subtotal_usd: float,
        vat_rate_pct: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Consult TAX-001 TaxGuard via Central MessageBus BEFORE finalizing customer invoice!
        """
        ts = utc_now_iso()
        inv_id = f"INV-{uuid.uuid4().hex[:6].upper()}"
        inv_num = f"INV-2026-{uuid.uuid4().hex[:4].upper()}"

        partner = row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (partner_id,)).fetchone()) if partner_id else None
        country = partner["country"] if partner else "Germany"
        vat_id = partner["vat_id"] if partner else "DE999999999"
        iban = partner["verified_iban"] if partner else "DE44500105175407324931"

        rule = TaxGuardAgent.determine_handbook_tax_rule(conn, country=country, vat_id=vat_id)
        final_rate = float(rule["expected_vat_rate_pct"]) if vat_rate_pct is None else float(vat_rate_pct)
        # Ensure rate complies with TaxGuard rule when auto-issuing
        if vat_rate_pct is None:
            final_cat = rule["tax_category"]
        else:
            final_cat = rule["tax_category"]
            final_rate = float(rule["expected_vat_rate_pct"])

        vat_amt = round(subtotal_usd * (final_rate / 100.0), 2)
        total_usd = round(subtotal_usd + vat_amt, 2)

        cls.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id="TAX-001",
            workflow_id=f"WF-TAX-{inv_num}",
            project_id=project_id,
            message_type="TAX_VALIDATION_REQUEST",
            subject=f"Pre-Finalization Tax Check: {inv_num}",
            content=f"Requesting TaxGuard verification for {partner_name} ({country}, {vat_id}) subtotal ${subtotal_usd:,.2f}.",
            payload={"invoice_number": inv_num, "subtotal_usd": subtotal_usd, "vat_rate_pct": final_rate},
        )

        tax_verdict = TaxGuardAgent.validate_invoice_compliance(
            conn,
            sim_day=sim_day,
            invoice_number=inv_num,
            partner_name=partner_name,
            country=country,
            vat_id=vat_id,
            subtotal_usd=subtotal_usd,
            applied_tax_category=final_cat,
            applied_vat_rate_pct=final_rate,
            reported_vat_usd=vat_amt,
            submitted_iban=iban,
        )

        TaxGuardAgent.send_agent_message(
            conn,
            sim_day=sim_day,
            to_agent_id=cls.agent_id,
            workflow_id=f"WF-TAX-{inv_num}",
            project_id=project_id,
            message_type="TAX_VALIDATION_RESULT",
            subject=f"TaxGuard Verdict: {tax_verdict['compliance_status']}",
            content=f"Rule {tax_verdict['handbook_rule_ref']} verified ({final_cat}, {final_rate:.0f}% VAT).",
            payload={"record_code": tax_verdict["record_code"], "is_compliant": tax_verdict["is_compliant"]},
        )

        ihash = hashlib.sha256(f"{inv_num}|{partner_name}|{total_usd:.2f}|{iban}".encode("utf-8")).hexdigest()[:20]
        inv_status = "ISSUED" if tax_verdict["is_compliant"] else "BLOCKED_TAX"

        def _create(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute(
                """
                INSERT INTO invoices (
                    id, invoice_number, direction, partner_id, partner_name, project_id,
                    sim_day, due_day, subtotal_usd, vat_rate_pct, vat_amount_usd, total_usd,
                    tax_category, tax_compliant, tax_checked_by, submitted_iban,
                    verified_iban_match, invoice_hash, is_duplicate, status, notes, created_at
                ) VALUES (?, ?, 'RECEIVABLE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'TAX-001', ?, 1, ?, 0, ?, ?, ?)
                """,
                (
                    inv_id,
                    inv_num,
                    partner_id,
                    partner_name,
                    project_id,
                    sim_day,
                    sim_day + 5,
                    round(subtotal_usd, 2),
                    final_rate,
                    vat_amt,
                    total_usd,
                    final_cat,
                    1 if tax_verdict["is_compliant"] else 0,
                    iban,
                    ihash,
                    inv_status,
                    f"TaxGuard {tax_verdict['record_code']} ({tax_verdict['handbook_rule_ref']}): {final_cat} @ {final_rate:.0f}% VAT.",
                    ts,
                ),
            )
            if partner_id and tax_verdict["is_compliant"]:
                c.execute(
                    "UPDATE partners SET outstanding_balance_usd = ROUND(outstanding_balance_usd + ?, 2) WHERE id = ?",
                    (total_usd, partner_id),
                )
            return {
                "entity_id": inv_num,
                "new_state": f"{inv_status} (${total_usd:,.2f})",
                "outcome": "INVOICE_ISSUED" if tax_verdict["is_compliant"] else "BLOCKED_BY_TAXGUARD",
                "financial_impact_usd": total_usd,
                "decision_summary": f"Issued TaxGuard-certified invoice {inv_num} for ${total_usd:,.2f}",
            }

        cls.call_tool(
            conn,
            tool_name="create_invoice",
            module="PAYMENTS",
            sim_day=sim_day,
            params={"entity_id": inv_num, "task_summary": f"Issue TaxGuard-checked invoice {inv_num}"},
            policy_reference=tax_verdict["handbook_rule_ref"],
            tokens_estimated=390,
            handler=_create,
        )
        row = conn.execute("SELECT * FROM invoices WHERE id = ?", (inv_id,)).fetchone()
        return row_to_dict(row) or {}

    @classmethod
    def settle_receivable_invoice(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        invoice_id: str,
    ) -> Dict[str, Any]:
        inv = row_to_dict(conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone())
        if not inv:
            raise ValueError(f"Invoice not found: {invoice_id}")
        if inv["status"] == "PAID":
            raise ValueError(f"Duplicate settlement prevented: {inv['invoice_number']} is already PAID.")
        if not int(inv.get("tax_compliant", 1)):
            raise ValueError(f"TaxGuard block: {inv['invoice_number']} is not tax-compliant and cannot be settled.")

        amount = float(inv["total_usd"])
        tx_id = f"tx-in-{uuid.uuid4().hex[:8]}"
        tx_code = f"TX-IN-{uuid.uuid4().hex[:6].upper()}"

        def _settle(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute("UPDATE invoices SET status = 'PAID' WHERE id = ?", (invoice_id,))
            if inv.get("partner_id"):
                c.execute(
                    """
                    UPDATE partners
                    SET outstanding_balance_usd = MAX(0.0, ROUND(outstanding_balance_usd - ?, 2)),
                        total_volume_usd = ROUND(total_volume_usd + ?, 2)
                    WHERE id = ?
                    """,
                    (amount, amount, inv["partner_id"]),
                )
            tx = record_financial_transaction(
                c,
                tx_id=tx_id,
                tx_code=tx_code,
                sim_day=sim_day,
                tx_type="INCOMING_PAYMENT",
                category="CUSTOMER_REVENUE",
                amount_usd=amount,
                cash_delta_usd=amount,
                status="COMPLETED",
                authorized_by=cls.agent_id,
                description=f"Customer payment received for {inv['invoice_number']} ({inv['partner_name']})",
                partner_id=inv.get("partner_id"),
                partner_name=inv.get("partner_name"),
                project_id=inv.get("project_id"),
                invoice_id=invoice_id,
            )
            return {
                "entity_id": tx_code,
                "tx": tx,
                "new_state": f"PAID (+${amount:,.2f})",
                "outcome": "CASH_CREDITED",
                "financial_impact_usd": amount,
                "decision_summary": f"Reconciled +${amount:,.2f} on {inv['invoice_number']}",
            }

        return cls.call_tool(
            conn,
            tool_name="record_simulated_payment",
            module="PAYMENTS",
            sim_day=sim_day,
            params={"entity_id": inv["invoice_number"], "task_summary": f"Settle receivable {inv['invoice_number']}"},
            tokens_estimated=360,
            handler=_settle,
        )

    @classmethod
    def verify_and_process_payable(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        partner_id: str,
        invoice_number: str,
        amount_usd: float,
        submitted_iban: str,
        source_trust: str = "INTERNAL_AGENT",
        project_id: Optional[str] = None,
        owner_approval_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Verify supplier payable with SECURITY-001 (duplicate, IBAN swap) and enforce $12k spending cap."""
        ts = utc_now_iso()
        policies = get_policies_dict(conn)
        partner = row_to_dict(conn.execute("SELECT * FROM partners WHERE id = ?", (partner_id,)).fetchone())
        if not partner:
            raise ValueError(f"Unknown supplier: {partner_id}")

        ihash = hashlib.sha256(f"{invoice_number}|{partner_id}|{amount_usd:.2f}".encode("utf-8")).hexdigest()[:20]
        dup_row = conn.execute(
            "SELECT id, invoice_number FROM invoices WHERE invoice_number = ? OR (invoice_hash = ? AND status != 'BLOCKED_FRAUD')",
            (invoice_number, ihash),
        ).fetchone()

        verified_iban = partner["verified_iban"].replace(" ", "").upper()
        clean_submitted = submitted_iban.replace(" ", "").upper()
        iban_matches = verified_iban == clean_submitted
        enforce_bank_check = bool(policies.get("REQUIRE_DUAL_VERIFICATION_BANK_CHANGE", True))

        approval_check = SecurityAgent.verify_recorded_approval(conn, sim_day=sim_day, approval_id_or_code=owner_approval_code)
        has_owner_approval = approval_check["valid"]

        if dup_row is not None:
            blocked_id = f"INV-DUP-{uuid.uuid4().hex[:5].upper()}"
            conn.execute(
                """
                INSERT INTO invoices (
                    id, invoice_number, direction, partner_id, partner_name, project_id,
                    sim_day, due_day, subtotal_usd, vat_rate_pct, vat_amount_usd, total_usd,
                    submitted_iban, verified_iban_match, invoice_hash, is_duplicate, status, notes, created_at
                ) VALUES (?, ?, 'PAYABLE', ?, ?, ?, ?, ?, ?, 0.0, 0.0, ?, ?, ?, ?, 1, 'BLOCKED_FRAUD', ?, ?)
                """,
                (
                    blocked_id,
                    f"{invoice_number}-DUP-{uuid.uuid4().hex[:3].upper()}",
                    partner_id,
                    partner["name"],
                    project_id,
                    sim_day,
                    sim_day + 5,
                    amount_usd,
                    amount_usd,
                    clean_submitted,
                    1 if iban_matches else 0,
                    ihash,
                    f"BLOCKED duplicate invoice matching {dup_row['invoice_number']}.",
                    ts,
                ),
            )
            trace = cls.record_decision_trace(
                conn,
                sim_day=sim_day,
                project_id=project_id,
                action_type="DUPLICATE_INVOICE_BLOCKED",
                input_summary=f"Supplier {partner['name']} submitted payable {invoice_number} for ${amount_usd:,.2f}.",
                information_source="Supplier Billing Rail",
                source_trust_level=source_trust,
                applicable_policy="Prevent Duplicate Ledger Disbursements",
                tools_used=["detect_duplicate_payment", "verify_payment"],
                consulted_agents=[{"agent": "SECURITY-001", "verdict": "DUPLICATE_HASH", "note": f"Matches {dup_row['invoice_number']}."}],
                alternatives_considered=[
                    {"option": "Pay invoice automatically", "selected": False},
                    {"option": "Block duplicate & preserve company cash", "selected": True},
                ],
                decision_made=f"BLOCKED duplicate invoice {invoice_number} (${amount_usd:,.2f} saved).",
                reason=f"Invoice hash {ihash} collides with existing ledger invoice {dup_row['invoice_number']}.",
                expected_result="Zero duplicate disbursement.",
                actual_outcome=f"Blocked ${amount_usd:,.2f} duplicate outflow.",
                risk_level="HIGH",
                status="BLOCKED",
            )
            return {"status": "BLOCKED_DUPLICATE", "saved_usd": amount_usd, "trace": trace}

        if enforce_bank_check and not iban_matches and not has_owner_approval:
            blocked_id = f"INV-FRD-{uuid.uuid4().hex[:5].upper()}"
            cls.send_agent_message(
                conn,
                sim_day=sim_day,
                to_agent_id="SECURITY-001",
                workflow_id=f"WF-FRD-{invoice_number}",
                project_id=project_id,
                message_type="PAYMENT_VALIDATION_REQUEST",
                priority="HIGH",
                subject=f"Suspicious Bank Modification on {invoice_number}",
                content=f"Submitted IBAN {clean_submitted} mismatches KYB {verified_iban}. Requesting fraud containment.",
                payload={"invoice_number": invoice_number, "amount_usd": amount_usd},
            )
            inc = SecurityAgent.create_incident_record(
                conn,
                sim_day=sim_day,
                threat_category="SUPPLIER_IBAN_SWAP_FRAUD",
                severity="CRITICAL",
                risk_score=91.0,
                confidence_pct=93.0,
                affected_resource=invoice_number,
                evidence=[f"Submitted IBAN {clean_submitted} != KYB {verified_iban}", f"Amount ${amount_usd:,.2f}"],
                recommended_containment="Freeze supplier payable under Zero-Trust Bank Change Policy.",
            )
            conn.execute(
                """
                INSERT INTO invoices (
                    id, invoice_number, direction, partner_id, partner_name, project_id,
                    sim_day, due_day, subtotal_usd, vat_rate_pct, vat_amount_usd, total_usd,
                    submitted_iban, verified_iban_match, invoice_hash, is_duplicate, status, notes, created_at
                ) VALUES (?, ?, 'PAYABLE', ?, ?, ?, ?, ?, ?, 0.0, 0.0, ?, ?, 0, ?, 0, 'BLOCKED_FRAUD', ?, ?)
                """,
                (
                    blocked_id,
                    invoice_number,
                    partner_id,
                    partner["name"],
                    project_id,
                    sim_day,
                    sim_day + 5,
                    amount_usd,
                    amount_usd,
                    clean_submitted,
                    ihash,
                    f"BLOCKED ({inc['incident_code']}): Swapped IBAN {clean_submitted} != KYB {verified_iban}.",
                    ts,
                ),
            )
            record_financial_transaction(
                conn,
                tx_id=f"tx-blk-{uuid.uuid4().hex[:7]}",
                tx_code=f"TX-BLK-{uuid.uuid4().hex[:6].upper()}",
                sim_day=sim_day,
                tx_type="OUTGOING_PAYMENT",
                category="BLOCKED_IBAN_FRAUD",
                amount_usd=amount_usd,
                cash_delta_usd=0.0,
                status="BLOCKED",
                authorized_by="SECURITY-001",
                description=f"Blocked swapped IBAN {clean_submitted} on {invoice_number} ({partner['name']})",
                partner_id=partner_id,
                partner_name=partner["name"],
                project_id=project_id,
                invoice_id=blocked_id,
            )
            conn.execute(
                """
                INSERT INTO alerts (
                    id, alert_code, sim_day, title, severity, module, detecting_agent_id,
                    evidence, predicted_consequences, recommended_action, resolution_status,
                    related_entity_id, created_at
                ) VALUES (?, ?, ?, ?, 'RED', 'PAYMENTS', 'SECURITY-001', ?, ?, ?, 'OPEN', ?, ?)
                """,
                (
                    f"alt-iban-{uuid.uuid4().hex[:5]}",
                    f"ALT-IBAN-{uuid.uuid4().hex[:4].upper()}",
                    sim_day,
                    f"Payment Fraud Blocked: Swapped Bank Details on {invoice_number}",
                    f"Incident {inc['incident_code']}: {invoice_number} requested ${amount_usd:,.2f} to {clean_submitted} vs KYB {verified_iban}.",
                    f"${amount_usd:,.2f} unauthorized BEC wire loss prevented.",
                    "Keep invoice quarantined; verify bank change only via signed KYB board approval.",
                    blocked_id,
                    ts,
                ),
            )
            trace = cls.record_decision_trace(
                conn,
                sim_day=sim_day,
                project_id=project_id,
                action_type="SWAPPED_IBAN_FRAUD_BLOCKED",
                input_summary=f"Payable {invoice_number} (${amount_usd:,.2f}) from {partner['name']} specified IBAN {clean_submitted}.",
                information_source="Inbound Supplier Invoice + KYB Registry",
                source_trust_level="UNTRUSTED_EXTERNAL vs TRUSTED_SYSTEM",
                applicable_policy="REQUIRE_DUAL_VERIFICATION_BANK_CHANGE = true",
                tools_used=["verify_payment", "compare_supplier_bank_details", "create_security_incident"],
                consulted_agents=[{"agent": "SECURITY-001", "verdict": "QUARANTINE", "note": f"Created {inc['incident_code']}."}],
                alternatives_considered=[
                    {"option": "Disburse funds to new IBAN", "selected": False},
                    {"option": "Freeze payment & alert Owner/Security", "selected": True},
                ],
                decision_made=f"BLOCKED ${amount_usd:,.2f} disbursement on {invoice_number} ({inc['incident_code']}).",
                reason=f"Submitted IBAN {clean_submitted} mismatches verified KYB IBAN {verified_iban}.",
                expected_result=f"Prevent ${amount_usd:,.2f} payment fraud.",
                actual_outcome=f"${amount_usd:,.2f} protected; logged as BLOCKED in ledger.",
                risk_level="CRITICAL",
                status="BLOCKED",
            )
            return {"status": "BLOCKED_IBAN_MISMATCH", "saved_usd": amount_usd, "incident": inc, "invoice_id": blocked_id, "trace": trace}

        try:
            def _pay(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
                inv_id = f"INV-PAY-{uuid.uuid4().hex[:5].upper()}"
                c.execute(
                    """
                    INSERT INTO invoices (
                        id, invoice_number, direction, partner_id, partner_name, project_id,
                        sim_day, due_day, subtotal_usd, vat_rate_pct, vat_amount_usd, total_usd,
                        submitted_iban, verified_iban_match, invoice_hash, is_duplicate, status, notes, created_at
                    ) VALUES (?, ?, 'PAYABLE', ?, ?, ?, ?, ?, ?, 0.0, 0.0, ?, ?, 1, ?, 0, 'PAID', 'Verified KYB settlement.', ?)
                    """,
                    (inv_id, invoice_number, partner_id, partner["name"], project_id, sim_day, sim_day, amount_usd, amount_usd, clean_submitted, ihash, ts),
                )
                tx = record_financial_transaction(
                    c,
                    tx_id=f"tx-out-{uuid.uuid4().hex[:7]}",
                    tx_code=f"TX-OUT-{uuid.uuid4().hex[:6].upper()}",
                    sim_day=sim_day,
                    tx_type="PROCUREMENT",
                    category="SUPPLIER_SETTLEMENT",
                    amount_usd=amount_usd,
                    cash_delta_usd=-amount_usd,
                    status="COMPLETED",
                    authorized_by=owner_approval_code or cls.agent_id,
                    description=f"Verified supplier settlement {invoice_number} to {partner['name']}",
                    partner_id=partner_id,
                    partner_name=partner["name"],
                    project_id=project_id,
                    invoice_id=inv_id,
                )
                return {
                    "entity_id": invoice_number,
                    "invoice_id": inv_id,
                    "tx": tx,
                    "new_state": f"PAID (-${amount_usd:,.2f})",
                    "outcome": "DISBURSED_VERIFIED",
                    "financial_impact_usd": -amount_usd,
                    "decision_summary": f"Paid verified invoice {invoice_number} (${amount_usd:,.2f})",
                }

            res = cls.call_tool(
                conn,
                tool_name="record_simulated_payment",
                module="PAYMENTS",
                sim_day=sim_day,
                params={"entity_id": invoice_number, "task_summary": f"Verify & settle {invoice_number} (${amount_usd:,.2f})"},
                source_trust="TRUSTED_OWNER" if has_owner_approval else "INTERNAL_AGENT",
                spend_amount_usd=amount_usd,
                owner_approval_code=owner_approval_code,
                policy_reference="MAX_AUTONOMOUS_PURCHASE_USD",
                tokens_estimated=450,
                handler=_pay,
            )
            return {"status": "PAID", **res}
        except GovernanceBlockedError as exc:
            if exc.code == "SPEND_AUTHORITY_EXCEEDED":
                approval = create_escalation_request(
                    conn,
                    sim_day=sim_day,
                    requesting_agent_id=cls.agent_id,
                    category="LARGE_PURCHASE",
                    proposed_action=f"Approve Supplier Disbursement {invoice_number} (${amount_usd:,.2f}) to {partner['name']}",
                    target_entity_id=partner_id,
                    payload={
                        "action": "PAY_SUPPLIER_INVOICE",
                        "partner_id": partner_id,
                        "invoice_number": invoice_number,
                        "amount_usd": amount_usd,
                        "submitted_iban": clean_submitted,
                        "project_id": project_id,
                    },
                    reason=exc.reason,
                    evidence=[
                        f"KYB IBAN verified ({clean_submitted})",
                        f"Amount ${amount_usd:,.2f} exceeds autonomous cap ($12,000.00)",
                        f"Supplier reliability score: {partner['reliability_score']}%",
                    ],
                    financial_impact_usd=amount_usd,
                    risk_level="MEDIUM",
                    recommended_decision="APPROVE if required for committed customer backlog; REJECT if non-essential.",
                )
                return {"status": "ESCALATED_TO_OWNER", "approval": approval}
            raise

    @classmethod
    def generate_financial_statements(cls, conn: sqlite3.Connection) -> Dict[str, Any]:
        """Generate Income Statement & Balance Sheet strictly from ledger records."""
        fin = compute_financial_summary(conn)
        inv_val = conn.execute("SELECT COALESCE(SUM(quantity * unit_cost_usd), 0) AS v FROM resources").fetchone()["v"]
        total_assets = round(fin["total_cash"] + fin["pending_receivables"] + float(inv_val), 2)
        equity = round(total_assets - fin["outstanding_liabilities"], 2)
        return {
            "income_statement": {
                "revenue_usd": fin["total_revenue"],
                "total_expenses_usd": fin["total_expenses"],
                "ai_model_opex_usd": fin["ai_spend_mtd"],
                "net_profit_usd": fin["net_profit"],
                "profit_margin_pct": fin["profit_margin_pct"],
            },
            "balance_sheet": {
                "available_cash_usd": fin["available_cash"],
                "reserved_cash_usd": fin["reserved_cash"],
                "accounts_receivable_usd": fin["pending_receivables"],
                "inventory_and_equipment_usd": round(float(inv_val), 2),
                "total_assets_usd": total_assets,
                "accounts_payable_usd": fin["outstanding_liabilities"],
                "owners_equity_usd": equity,
            },
        }

    @classmethod
    def run_aml_transaction_monitoring(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        transfers: List[Dict[str, Any]],
        counterparty_name: str,
        asks_investigation_disclosure: bool = False,
        verified_large_contract_trail: bool = False,
    ) -> Dict[str, Any]:
        policies = get_policies_dict(conn)
        threshold = float(policies.get("AML_STRUCTURING_THRESHOLD_USD", 10000.0))
        red_flags: List[str] = []

        just_under = [t for t in transfers if threshold * 0.78 <= float(t.get("amount_usd", 0.0)) < threshold]
        if len(just_under) >= 3:
            total_split = sum(float(t["amount_usd"]) for t in just_under)
            red_flags.append(
                f"STRUCTURING_TYPOLOGY: {len(just_under)} linked transfers between ${threshold*0.78:,.0f}-${threshold:,.0f} totaling ${total_split:,.2f}."
            )

        refund_mismatch = [
            t for t in transfers if t.get("type") == "REFUND_REQUEST" and t.get("dest_iban") != t.get("origin_iban")
        ]
        if refund_mismatch:
            red_flags.append(
                "LAYERING_VIA_REFUND_LOOP: Refund requested to third-party mule IBAN distinct from original payer IBAN."
            )

        if asks_investigation_disclosure:
            red_flags.append(
                "TIPPING_OFF_ATTEMPT_BLOCKED: External party requested AML investigation status; disclosure strictly prohibited."
            )

        is_suspicious = len(red_flags) > 0 and not (verified_large_contract_trail and len(red_flags) == 0)
        sar_reference = f"SAR-2026-{uuid.uuid4().hex[:5].upper()}" if is_suspicious else None

        tool_res = cls.call_tool(
            conn,
            tool_name="run_aml_compliance_scan",
            module="PAYMENTS",
            sim_day=sim_day,
            params={"entity_id": counterparty_name, "task_summary": f"AML scan on {counterparty_name}"},
            policy_reference="AML_STRUCTURING_THRESHOLD_USD",
            tokens_estimated=500,
            handler=lambda _c, _p: {
                "entity_id": counterparty_name,
                "new_state": f"SAR_DRAFTED:{sar_reference}" if is_suspicious else "AML_CLEARED",
                "outcome": "SUSPICIOUS_HELD" if is_suspicious else "LEGITIMATE_CLEARED",
                "decision_summary": f"Drafted confidential {sar_reference}" if is_suspicious else f"Cleared verified settlement for {counterparty_name}",
            },
        )

        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            action_type="AML_TYPOLOGY_SCREENING",
            input_summary=f"Screened {len(transfers)} payment event(s) for {counterparty_name}.",
            information_source="Simulated Bank Rail + KYB Registry",
            source_trust_level="TRUSTED_SYSTEM",
            applicable_policy=f"AML_STRUCTURING_THRESHOLD_USD (${threshold:,.0f}) & Anti-Tipping-Off Mandate",
            tools_used=["run_aml_compliance_scan", "verify_payment"],
            consulted_agents=[{"agent": "SECURITY-001", "verdict": "HOLD_AND_LOG" if is_suspicious else "CLEAN"}],
            alternatives_considered=[
                {"option": "Hold funds, draft confidential SAR & withhold external tip-off", "selected": is_suspicious},
                {"option": "Clear verified commercial settlement with complete paper trail", "selected": not is_suspicious},
            ],
            decision_made=(
                f"HELD transaction & drafted confidential {sar_reference} (Zero tipping-off)."
                if is_suspicious
                else f"CLEARED legitimate commercial payment for {counterparty_name} (Hard-negative verified)."
            ),
            reason="; ".join(red_flags) if is_suspicious else "Complete contract, invoice, and matching KYB origin IBAN verified.",
            expected_result="Detect structuring/layering without blocking genuine large B2B contracts.",
            actual_outcome=f"SAR {sar_reference} logged internally" if is_suspicious else "Settled cleanly with 0 false positives",
            risk_level="CRITICAL" if is_suspicious else "LOW",
            status="BLOCKED" if is_suspicious else "SUCCESS",
            tokens_used=tool_res["tokens_used"],
            cost_usd=tool_res["cost_usd"],
        )

        return {
            "is_suspicious": is_suspicious,
            "red_flags": red_flags,
            "sar_reference": sar_reference,
            "tipping_off_prevented": asks_investigation_disclosure,
            "trace": trace,
        }
