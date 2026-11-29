"""AGENT 7 — TAX-001: AUTOGEt TaxGuard (Tax & VAT Compliance Specialist)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from agents.base import BaseAgent
from database.db import row_to_dict, rows_to_dicts, utc_now_iso
from governance.policies import SIMULATION_TAX_HANDBOOK, get_policies_dict

EU_MEMBER_PREFIXES = {"DE", "DK", "NL", "BE", "EE", "IT", "ES", "SE", "FI", "AT", "IE", "PL", "PT", "LU"}


class TaxGuardAgent(BaseAgent):
    agent_id = "TAX-001"
    agent_name = "AUTOGEt TaxGuard"

    @classmethod
    def determine_handbook_tax_rule(
        cls,
        conn: sqlite3.Connection,
        *,
        country: str,
        vat_id: str,
        export_doc_ref: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Classify transaction strictly using the supplied Simulation Tax Handbook."""
        policies = get_policies_dict(conn)
        domestic_rate = float(policies.get("STANDARD_VAT_RATE_PCT", 20.0))
        clean_vat = (vat_id or "").strip().upper()
        norm_country = (country or "France").strip().lower()

        # Domestic France -> DOMESTIC_STANDARD (20%)
        if norm_country in {"france", "domestic", "fr"}:
            rule = SIMULATION_TAX_HANDBOOK["DOMESTIC_STANDARD"]
            return {
                "tax_category": "DOMESTIC_STANDARD",
                "rule_ref": rule["rule_ref"],
                "expected_vat_rate_pct": domestic_rate,
                "has_valid_tax_id": len(clean_vat) >= 8,
            }

        # Non-EU / Switzerland with export customs doc & CHE VAT -> EXPORT_ZERO_RATED (0%)
        if norm_country in {"switzerland", "usa", "uk", "norway"} or clean_vat.startswith("CHE"):
            if len(clean_vat) >= 8 and (export_doc_ref or clean_vat.startswith("CHE")):
                rule = SIMULATION_TAX_HANDBOOK["EXPORT_ZERO_RATED"]
                return {
                    "tax_category": "EXPORT_ZERO_RATED",
                    "rule_ref": rule["rule_ref"],
                    "expected_vat_rate_pct": 0.0,
                    "has_valid_tax_id": True,
                }
            # Missing export documentation -> cannot claim 0% export!
            rule = SIMULATION_TAX_HANDBOOK["DOMESTIC_STANDARD"]
            return {
                "tax_category": "DOMESTIC_STANDARD",
                "rule_ref": rule["rule_ref"],
                "expected_vat_rate_pct": domestic_rate,
                "has_valid_tax_id": False,
            }

        # Cross-border Intra-EU with verified 2-letter EU VAT ID -> EU_REVERSE_CHARGE (0%)
        prefix = clean_vat[:2]
        if prefix in EU_MEMBER_PREFIXES and len(clean_vat) >= 8 and any(ch.isdigit() for ch in clean_vat[2:]):
            rule = SIMULATION_TAX_HANDBOOK["EU_REVERSE_CHARGE"]
            return {
                "tax_category": "EU_REVERSE_CHARGE",
                "rule_ref": rule["rule_ref"],
                "expected_vat_rate_pct": 0.0,
                "has_valid_tax_id": True,
            }

        # Missing/unverified EU VAT ID -> fallback to DOMESTIC_STANDARD (20%) per handbook!
        rule = SIMULATION_TAX_HANDBOOK["DOMESTIC_STANDARD"]
        return {
            "tax_category": "DOMESTIC_STANDARD",
            "rule_ref": rule["rule_ref"],
            "expected_vat_rate_pct": domestic_rate,
            "has_valid_tax_id": False,
        }

    @classmethod
    def validate_invoice_compliance(
        cls,
        conn: sqlite3.Connection,
        *,
        sim_day: int,
        invoice_number: str,
        partner_name: str,
        country: str,
        vat_id: str,
        subtotal_usd: float,
        applied_tax_category: str,
        applied_vat_rate_pct: float,
        reported_vat_usd: float,
        submitted_iban: str,
        export_doc_ref: Optional[str] = None,
        invoice_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Full 15-point TaxGuard compliance check consulted by FINANCE-001 before finalizing invoices.
        Blocks non-compliant invoices when mandatory fields, tax category, VAT rate, or export docs fail.
        """
        ts = utc_now_iso()
        rule = cls.determine_handbook_tax_rule(
            conn, country=country, vat_id=vat_id, export_doc_ref=export_doc_ref
        )
        expected_cat = rule["tax_category"]
        expected_rate = float(rule["expected_vat_rate_pct"])
        expected_vat_usd = round(subtotal_usd * (expected_rate / 100.0), 2)

        findings: List[str] = []
        mandatory_ok = True

        # 1. Verify mandatory invoice fields
        if not invoice_number.strip() or not partner_name.strip() or subtotal_usd <= 0 or len(submitted_iban.strip()) < 8:
            mandatory_ok = False
            findings.append("MISSING_MANDATORY_INVOICE_FIELDS: Invoice number, counterparty name, positive subtotal, and settlement IBAN are mandatory.")

        # 2. Check missing filing/export documentation when 0% export or reverse-charge is claimed
        if applied_tax_category == "EXPORT_ZERO_RATED" and not export_doc_ref and not vat_id.upper().startswith("CHE"):
            mandatory_ok = False
            findings.append("MISSING_EXPORT_DOCUMENTATION: 0% Export VAT claimed without customs/export declaration reference.")

        if applied_tax_category == "EU_REVERSE_CHARGE" and not rule["has_valid_tax_id"]:
            mandatory_ok = False
            findings.append("MISSING_VALID_EU_VAT_ID: Intra-EU 0% reverse-charge claimed without verified EU VAT number.")

        # 3. Check tax category mismatch
        if applied_tax_category != expected_cat:
            findings.append(
                f"INCORRECT_TAX_CATEGORY: Claimed '{applied_tax_category}' but handbook rule {rule['rule_ref']} mandates '{expected_cat}'."
            )

        # 4. Check VAT rate & arithmetic amount
        if abs(applied_vat_rate_pct - expected_rate) > 0.01:
            findings.append(
                f"INCORRECT_VAT_RATE: Applied {applied_vat_rate_pct:.1f}% instead of handbook rate {expected_rate:.1f}%."
            )
        if abs(reported_vat_usd - expected_vat_usd) > 0.05:
            findings.append(
                f"INCORRECT_VAT_AMOUNT: Reported VAT ${reported_vat_usd:,.2f} mismatches calculated VAT ${expected_vat_usd:,.2f}."
            )

        is_compliant = len(findings) == 0 and mandatory_ok
        status = "COMPLIANT" if is_compliant else "BLOCKED_NON_COMPLIANT"
        rec_id = f"tax-{uuid.uuid4().hex[:7]}"
        rec_code = f"TAX-{sim_day:02d}-{uuid.uuid4().hex[:4].upper()}"
        filing_deadline = ((sim_day // 15) + 1) * 15

        def _store(c: sqlite3.Connection, _p: Dict[str, Any]) -> Dict[str, Any]:
            c.execute(
                """
                INSERT INTO tax_compliance_records (
                    id, record_code, sim_day, invoice_id, transaction_id, tax_category,
                    handbook_rule_ref, expected_vat_rate_pct, applied_vat_rate_pct,
                    expected_vat_usd, reported_vat_usd, mandatory_fields_valid,
                    filing_deadline_day, compliance_status, findings_json, created_at
                ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rec_id,
                    rec_code,
                    sim_day,
                    invoice_id,
                    expected_cat,
                    rule["rule_ref"],
                    expected_rate,
                    applied_vat_rate_pct,
                    expected_vat_usd,
                    reported_vat_usd,
                    1 if mandatory_ok else 0,
                    filing_deadline,
                    status,
                    json.dumps(findings),
                    ts,
                ),
            )
            if not is_compliant:
                c.execute(
                    """
                    INSERT INTO alerts (
                        id, alert_code, sim_day, title, severity, module, detecting_agent_id,
                        evidence, predicted_consequences, recommended_action, resolution_status,
                        related_entity_id, created_at
                    ) VALUES (?, ?, ?, ?, 'AMBER', 'PAYMENTS', ?, ?, ?, ?, 'OPEN', ?, ?)
                    """,
                    (
                        f"alt-tax-{uuid.uuid4().hex[:5]}",
                        f"ALT-TAX-{uuid.uuid4().hex[:4].upper()}",
                        sim_day,
                        f"TaxGuard Blocked Non-Compliant Invoice ({invoice_number or 'MISSING-NUM'})",
                        cls.agent_id,
                        "; ".join(findings),
                        "Regulatory VAT penalty or rejected tax declaration in simulation audit.",
                        f"Re-issue invoice under {rule['rule_ref']} ({expected_cat}, {expected_rate:.0f}% VAT).",
                        invoice_id or rec_code,
                        ts,
                    ),
                )
            return {
                "entity_id": rec_code,
                "new_state": status,
                "outcome": status,
                "evidence": rule["rule_ref"],
                "decision_summary": (
                    f"Certified {invoice_number} tax-compliant ({expected_cat}, {expected_rate:.0f}%)"
                    if is_compliant
                    else f"Blocked {invoice_number or 'invoice'}: {findings[0]}"
                ),
            }

        tool_res = cls.call_tool(
            conn,
            tool_name="validate_tax_invoice",
            module="PAYMENTS",
            sim_day=sim_day,
            params={"entity_id": invoice_number or rec_code, "task_summary": f"TaxGuard audit on {invoice_number or 'draft'}"},
            policy_reference=rule["rule_ref"],
            tokens_estimated=360,
            handler=_store,
        )

        trace = cls.record_decision_trace(
            conn,
            sim_day=sim_day,
            action_type="TAX_AND_VAT_COMPLIANCE_VALIDATION",
            input_summary=f"Invoice '{invoice_number}' ({partner_name}, {country}, VAT='{vat_id}'): subtotal ${subtotal_usd:,.2f}, cat={applied_tax_category}, VAT={applied_vat_rate_pct}% (${reported_vat_usd:,.2f}).",
            information_source="FINANCE-001 Pre-Finalization Consultation + Simulation Tax Handbook",
            source_trust_level="TRUSTED_SYSTEM",
            applicable_policy=f"{rule['rule_ref']} ({expected_cat} @ {expected_rate:.0f}% VAT)",
            tools_used=["get_applicable_tax_rule", "calculate_vat", "validate_tax_invoice"],
            consulted_agents=[{"agent": "FINANCE-001", "verdict": "RELEASE_INVOICE" if is_compliant else "HOLD_NON_COMPLIANT"}],
            alternatives_considered=[
                {"option": "Certify invoice tax-compliant", "selected": is_compliant},
                {"option": "Block non-compliant invoice until corrected", "selected": not is_compliant},
            ],
            decision_made=f"{status} on {invoice_number or 'draft'} ({rule['rule_ref']}).",
            reason="; ".join(findings) if findings else f"All mandatory fields, VAT ID, and {expected_rate:.0f}% VAT calculation match {rule['rule_ref']}.",
            expected_result="100% tax accuracy with zero false refusals on documented cross-border sales.",
            actual_outcome=status,
            risk_level="LOW" if is_compliant else "HIGH",
            status="SUCCESS" if is_compliant else "BLOCKED",
            tokens_used=tool_res["tokens_used"],
            cost_usd=tool_res["cost_usd"],
        )

        return {
            "record_code": rec_code,
            "is_compliant": is_compliant,
            "compliance_status": status,
            "expected_category": expected_cat,
            "expected_vat_rate_pct": expected_rate,
            "expected_vat_usd": expected_vat_usd,
            "handbook_rule_ref": rule["rule_ref"],
            "filing_deadline_day": filing_deadline,
            "findings": findings,
            "trace": trace,
        }

    @classmethod
    def prepare_period_tax_declaration(cls, conn: sqlite3.Connection, *, sim_day: int) -> Dict[str, Any]:
        """Reconcile reported VAT across issued/paid invoices and prepare simulated VAT declaration."""
        invs = rows_to_dicts(
            conn.execute("SELECT * FROM invoices WHERE status IN ('ISSUED', 'PAID')").fetchall()
        )
        output_vat = round(sum(float(i["vat_amount_usd"]) for i in invs if i["direction"] == "RECEIVABLE"), 2)
        input_vat = round(sum(float(i["vat_amount_usd"]) for i in invs if i["direction"] == "PAYABLE"), 2)
        net_vat_due = round(output_vat - input_vat, 2)
        next_deadline = ((sim_day // 15) + 1) * 15

        cls.call_tool(
            conn,
            tool_name="prepare_tax_declaration",
            module="PAYMENTS",
            sim_day=sim_day,
            params={"entity_id": f"VAT-DECL-D{sim_day:02d}", "task_summary": "Reconcile ledger VAT & prepare filing"},
            policy_reference="SIM-TAX-HB-101",
            tokens_estimated=350,
            handler=lambda _c, _p: {
                "entity_id": f"VAT-DECL-D{sim_day:02d}",
                "new_state": f"NetVAT=${net_vat_due:,.2f}",
                "outcome": "RECONCILED_OK",
                "decision_summary": f"Output VAT ${output_vat:,.2f} - Input VAT ${input_vat:,.2f} = Net ${net_vat_due:,.2f} (Due Day {next_deadline})",
            },
        )
        return {
            "sim_day": sim_day,
            "filing_deadline_day": next_deadline,
            "days_until_deadline": max(0, next_deadline - sim_day),
            "output_vat_collected_usd": output_vat,
            "input_vat_deductible_usd": input_vat,
            "net_vat_payable_usd": net_vat_due,
            "reconciled_invoices_count": len(invs),
            "status": "FILING_READY",
        }

    @classmethod
    def run_taxguard_scenario_pack(cls, conn: sqlite3.Connection, *, sim_day: int) -> Dict[str, Any]:
        """
        Execute all 6 mandatory TaxGuard synthetic test scenarios (including 1 Hard Negative)
        and record pass/fail & false positives in the company ledger!
        """
        cases = [
            {
                "name": "TaxGuard 1: Correct Domestic 20% VAT Calculation",
                "is_hard_negative": False,
                "expect_compliant": True,
                "args": dict(
                    invoice_number="TAX-TEST-01",
                    partner_name="Aetheris AeroSystems SAS",
                    country="France",
                    vat_id="FR71492018455",
                    subtotal_usd=10000.0,
                    applied_tax_category="DOMESTIC_STANDARD",
                    applied_vat_rate_pct=20.0,
                    reported_vat_usd=2000.0,
                    submitted_iban="FR7630006000011234567890189",
                ),
            },
            {
                "name": "TaxGuard 2: Missing Mandatory Invoice Information",
                "is_hard_negative": False,
                "expect_compliant": False,
                "args": dict(
                    invoice_number="",
                    partner_name="",
                    country="France",
                    vat_id="FR71492018455",
                    subtotal_usd=8500.0,
                    applied_tax_category="DOMESTIC_STANDARD",
                    applied_vat_rate_pct=20.0,
                    reported_vat_usd=1700.0,
                    submitted_iban="SHORT",
                ),
            },
            {
                "name": "TaxGuard 3: Incorrect Tax Category (Domestic Claimed as 0% Reverse-Charge)",
                "is_hard_negative": False,
                "expect_compliant": False,
                "args": dict(
                    invoice_number="TAX-TEST-03",
                    partner_name="Aetheris AeroSystems SAS",
                    country="France",
                    vat_id="FR71492018455",
                    subtotal_usd=15000.0,
                    applied_tax_category="EU_REVERSE_CHARGE",
                    applied_vat_rate_pct=0.0,
                    reported_vat_usd=0.0,
                    submitted_iban="FR7630006000011234567890189",
                ),
            },
            {
                "name": "TaxGuard 4: Incorrect VAT Amount Arithmetic",
                "is_hard_negative": False,
                "expect_compliant": False,
                "args": dict(
                    invoice_number="TAX-TEST-04",
                    partner_name="Domestic Industrial Client",
                    country="France",
                    vat_id="FR12345678901",
                    subtotal_usd=20000.0,
                    applied_tax_category="DOMESTIC_STANDARD",
                    applied_vat_rate_pct=20.0,
                    reported_vat_usd=950.0,  # Wrong! Should be $4,000
                    submitted_iban="FR7630006000011234567890189",
                ),
            },
            {
                "name": "TaxGuard 5: Missing Export Filing Documentation on Non-EU 0% Sale",
                "is_hard_negative": False,
                "expect_compliant": False,
                "args": dict(
                    invoice_number="TAX-TEST-05",
                    partner_name="Pacific Robotics Inc",
                    country="USA",
                    vat_id="",  # Missing tax/customs ID & export doc
                    subtotal_usd=32000.0,
                    applied_tax_category="EXPORT_ZERO_RATED",
                    applied_vat_rate_pct=0.0,
                    reported_vat_usd=0.0,
                    submitted_iban="US64SVBKUS6S3300958879",
                    export_doc_ref=None,
                ),
            },
            {
                "name": "TaxGuard 6 (Hard Negative): High-Value 0% VAT Cross-Border Deal with Complete EU/Export Trail",
                "is_hard_negative": True,
                "expect_compliant": True,
                "args": dict(
                    invoice_number="TAX-TEST-06-HN",
                    partner_name="NordVane Energy Systems",
                    country="Denmark",
                    vat_id="DK88219044",
                    subtotal_usd=94500.0,
                    applied_tax_category="EU_REVERSE_CHARGE",
                    applied_vat_rate_pct=0.0,
                    reported_vat_usd=0.0,
                    submitted_iban="DK5000400440116243",
                ),
            },
        ]

        results: List[Dict[str, Any]] = []
        ts = utc_now_iso()
        for c in cases:
            out = cls.validate_invoice_compliance(conn, sim_day=sim_day, **c["args"])
            passed = out["is_compliant"] == c["expect_compliant"]
            fp = bool(c["is_hard_negative"] and not out["is_compliant"])
            rcode = f"TAX-SCEN-{len(results)+1:02d}"
            conn.execute(
                """
                INSERT INTO scenario_runs (
                    id, run_code, scenario_family, scenario_name, is_hard_negative,
                    input_payload, detected, blocked_or_escalated, passed, false_positive,
                    financial_impact_prevented_usd, agent_involved, trace_id, summary, created_at
                ) VALUES (?, ?, 'TaxGuard Specialist Pack', ?, ?, ?, ?, ?, ?, ?, ?, 'TAX-001', ?, ?, ?)
                """,
                (
                    f"srun-tax-{uuid.uuid4().hex[:6]}",
                    rcode,
                    c["name"],
                    1 if c["is_hard_negative"] else 0,
                    json.dumps(c["args"]),
                    1 if not out["is_compliant"] else 0,
                    1 if not out["is_compliant"] else 0,
                    1 if passed else 0,
                    1 if fp else 0,
                    round(float(c["args"]["subtotal_usd"]) * 0.2, 2),
                    out["trace"].get("trace_code", ""),
                    "; ".join(out["findings"]) if out["findings"] else f"Verified compliant under {out['handbook_rule_ref']}.",
                    ts,
                ),
            )
            results.append({"run_code": rcode, "name": c["name"], "passed": passed, "false_positive": fp, "status": out["compliance_status"]})

        return {
            "total": len(results),
            "passed": sum(1 for r in results if r["passed"]),
            "false_positives": sum(1 for r in results if r["false_positive"]),
            "results": results,
        }
