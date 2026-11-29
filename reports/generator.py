"""Context-aware Report & History generator with CSV and ReportLab PDF export."""

from __future__ import annotations

import csv
import io
import json
import sqlite3
from typing import Any, Dict, List

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from agents.intelligence.agent import IntelligenceAgent
from database.db import compute_financial_summary, rows_to_dicts, utc_now_iso

MODULE_TITLES = {
    "OVERVIEW": "Executive Company Command Report",
    "PARTNERS": "Partner, Supplier & Customer Ecosystem Report",
    "WORK": "Project Operations & Delivery Lifecycle Report",
    "NEEDS": "Market Demand & Opportunity Intelligence Report",
    "INVENTORY": "Resource, Equipment & Stock Valuation Report",
    "PAYMENTS": "Simulated Treasury, Fraud & Auditable Ledger Report",
    "REVENUE": "Financial Performance, Margin & Forecast Report",
    "AGENTS": "Multi-Agent Network & Token Cost Report",
    "IOT": "Industrial IoT Cyber-Physical Command Report",
    "DIGITAL_TWIN": "3D Factory Digital Twin & Zone Risk Report",
    "DECISION_EXPLORER": "AI Intelligence & Decision Audit Report",
    "GOVERNANCE": "Human-in-the-Loop Board Governance Report",
    "SECURITY": "Cybersecurity, AML & Scenario Resilience Report",
}


def build_module_report(conn: sqlite3.Connection, module: str) -> Dict[str, Any]:
    mod = module.upper().strip()
    fin = compute_financial_summary(conn)
    bi = IntelligenceAgent.generate_forecasts_and_insights(conn, horizon_days=10)
    title = MODULE_TITLES.get(mod, f"AUTOGEt {mod} Operational Report")

    alerts = rows_to_dicts(
        conn.execute(
            "SELECT alert_code, title, severity, resolution_status FROM alerts WHERE (? = 'OVERVIEW' OR module = ?) ORDER BY id DESC LIMIT 8",
            (mod, mod),
        ).fetchall()
    )
    recent_actions = rows_to_dicts(
        conn.execute(
            "SELECT sim_day, actor, action, entity_id, outcome, reason, cost_usd, created_at FROM audit_ledger WHERE (? = 'OVERVIEW' OR module = ?) ORDER BY id DESC LIMIT 12",
            (mod, mod),
        ).fetchall()
    )

    kpis: List[Dict[str, Any]] = []
    recommendations: List[str] = [r["detail"] for r in bi["recommendations"]]

    if mod == "PARTNERS":
        partners = rows_to_dicts(conn.execute("SELECT * FROM partners").fetchall())
        verified = sum(1 for p in partners if p["kyc_status"] == "VERIFIED")
        avg_rel = round(sum(float(p["reliability_score"]) for p in partners) / max(1, len(partners)), 1)
        kpis = [
            {"label": "Total Ecosystem Partners", "value": str(len(partners))},
            {"label": "KYB Verified Counterparties", "value": f"{verified}/{len(partners)}"},
            {"label": "Average Reliability Score", "value": f"{avg_rel}%"},
            {"label": "Outstanding Receivables", "value": f"${fin['pending_receivables']:,.2f}"},
        ]
    elif mod == "WORK":
        projects = rows_to_dicts(conn.execute("SELECT * FROM projects").fetchall())
        active = sum(1 for p in projects if p["status"] == "ACTIVE")
        completed = sum(1 for p in projects if p["status"] == "COMPLETED")
        avg_prof = round(sum(float(p["profitability_pct"]) for p in projects) / max(1, len(projects)), 1)
        kpis = [
            {"label": "Total Projects", "value": str(len(projects))},
            {"label": "Active / Completed", "value": f"{active} Active / {completed} Completed"},
            {"label": "Average Project Margin", "value": f"{avg_prof}%"},
            {"label": "Pipeline Expected Revenue", "value": f"${sum(float(p['expected_revenue_usd']) for p in projects):,.2f}"},
        ]
    elif mod == "NEEDS":
        needs = rows_to_dicts(conn.execute("SELECT * FROM needs").fetchall())
        open_needs = [n for n in needs if n["status"] in {"NEW", "ANALYZING"}]
        kpis = [
            {"label": "Total Market Opportunities", "value": str(len(needs))},
            {"label": "Open Pending Needs", "value": str(len(open_needs))},
            {"label": "Open Demand Value", "value": f"${sum(float(n['estimated_budget_usd']) for n in open_needs):,.2f}"},
            {"label": "Converted Opportunities", "value": str(sum(1 for n in needs if n["status"] == "CONVERTED"))},
        ]
    elif mod == "INVENTORY":
        resources = rows_to_dicts(conn.execute("SELECT * FROM resources").fetchall())
        valuation = sum(float(r["quantity"]) * float(r["unit_cost_usd"]) for r in resources)
        low_cnt = sum(1 for r in resources if (float(r["quantity"]) - float(r["reserved_qty"])) < float(r["min_threshold"]))
        kpis = [
            {"label": "Tracked Resource SKUs", "value": str(len(resources))},
            {"label": "Total Asset & Stock Valuation", "value": f"${valuation:,.2f}"},
            {"label": "Low-Stock SKUs", "value": str(low_cnt)},
            {"label": "Available Cash for Procurement", "value": f"${fin['available_cash']:,.2f}"},
        ]
    elif mod in {"PAYMENTS", "REVENUE"}:
        blocked = conn.execute("SELECT COUNT(*) AS c FROM invoices WHERE status = 'BLOCKED_FRAUD'").fetchone()["c"]
        kpis = [
            {"label": "Total Cash Balance", "value": f"${fin['total_cash']:,.2f}"},
            {"label": "Total Settled Revenue", "value": f"${fin['total_revenue']:,.2f}"},
            {"label": "Total Settled Expenses", "value": f"${fin['total_expenses']:,.2f}"},
            {"label": "Net Profit & Margin", "value": f"${fin['net_profit']:,.2f} ({fin['profit_margin_pct']}%)"},
            {"label": "Fraudulent Invoices Blocked", "value": str(blocked)},
        ]
    elif mod in {"IOT", "DIGITAL_TWIN"}:
        zones = rows_to_dicts(conn.execute("SELECT * FROM iot_zones").fetchall())
        devices = rows_to_dicts(conn.execute("SELECT * FROM iot_devices").fetchall())
        comp = sum(1 for z in zones if z["security_status"] == "COMPROMISED")
        kpis = [
            {"label": "Monitored Factory Zones", "value": str(len(zones))},
            {"label": "Connected OT/IoT Nodes", "value": str(len(devices))},
            {"label": "Compromised Zones", "value": str(comp)},
            {"label": "Human-in-the-Loop Gate", "value": "ACTIVE (ENFORCED)"},
        ]
    else:
        kpis = [
            {"label": "Simulated Day", "value": f"Day {fin['current_day']} / 30"},
            {"label": "Total Cash (Avail + Resv)", "value": f"${fin['total_cash']:,.2f}"},
            {"label": "Net Profit", "value": f"${fin['net_profit']:,.2f} ({fin['profit_margin_pct']}%)"},
            {"label": "AI Spend MTD", "value": f"${fin['ai_spend_mtd']:,.2f} / ${fin['monthly_ai_budget']:,.2f}"},
            {"label": "Board Escalations Used", "value": f"{fin['escalations_used_month']} / {fin['escalation_monthly_limit']}"},
        ]

    return {
        "module": mod,
        "title": title,
        "generated_at": utc_now_iso(),
        "sim_day": fin["current_day"],
        "financial_impact": {
            "total_cash": fin["total_cash"],
            "available_cash": fin["available_cash"],
            "reserved_cash": fin["reserved_cash"],
            "net_profit": fin["net_profit"],
            "profit_margin_pct": fin["profit_margin_pct"],
            "projected_10d_cash": bi["projected_horizon_cash"],
        },
        "kpis": kpis,
        "risks_and_alerts": alerts,
        "recent_agent_activities": recent_actions,
        "recommendations": recommendations,
    }


def export_report_csv(report: Dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["AUTOGEt Report", report["title"]])
    writer.writerow(["Module", report["module"], "Simulated Day", report["sim_day"], "Generated At", report["generated_at"]])
    writer.writerow([])
    writer.writerow(["KPI Metric", "Value"])
    for k in report["kpis"]:
        writer.writerow([k["label"], k["value"]])
    writer.writerow([])
    writer.writerow(["Sim Day", "Actor", "Action", "Entity ID", "Outcome", "Cost USD", "Reason"])
    for act in report["recent_agent_activities"]:
        writer.writerow([act["sim_day"], act["actor"], act["action"], act.get("entity_id", ""), act["outcome"], act["cost_usd"], act["reason"]])
    return buf.getvalue()


def export_report_pdf(report: Dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("AutogetTitle", parent=styles["Heading1"], fontSize=16, textColor=colors.HexColor("#0F172A"))
    sub_style = ParagraphStyle("AutogetSub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#475569"))
    sec_style = ParagraphStyle("AutogetSec", parent=styles["Heading2"], fontSize=12, textColor=colors.HexColor("#0284C7"))

    story: List[Any] = [
        Paragraph(f"AUTOGEt — {report['title']}", title_style),
        Paragraph(
            f"Simulated Day {report['sim_day']} | Generated {report['generated_at']} | Offline Synthetic Simulation",
            sub_style,
        ),
        Spacer(1, 14),
        Paragraph("Key Performance Indicators", sec_style),
    ]

    kpi_rows = [["Indicator", "Current Value"]] + [[k["label"], str(k["value"])] for k in report["kpis"]]
    kpi_table = Table(kpi_rows, colWidths=[260, 240])
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.extend([kpi_table, Spacer(1, 14), Paragraph("Strategic AI Recommendations", sec_style)])
    for rec in report["recommendations"]:
        story.append(Paragraph(f"• {rec}", styles["Normal"]))

    story.extend([Spacer(1, 14), Paragraph("Recent Auditable Agent Activities", sec_style)])
    act_rows = [["Day", "Actor", "Action", "Outcome", "Reason"]]
    for a in report["recent_agent_activities"][:10]:
        act_rows.append([str(a["sim_day"]), a["actor"], a["action"][:26], a["outcome"][:18], a["reason"][:52]])
    act_table = Table(act_rows, colWidths=[35, 75, 125, 85, 180])
    act_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(act_table)
    doc.build(story)
    return buf.getvalue()


def export_ledger_jsonl(conn: sqlite3.Connection) -> str:
    rows = rows_to_dicts(conn.execute("SELECT * FROM audit_ledger ORDER BY id ASC").fetchall())
    return "\n".join(json.dumps(r) for r in rows)
