"""Groq Cloud OpenAI-compatible LLM client with live AUTOGEt SQLite grounding and safe offline fallback."""

from __future__ import annotations

import os
import re
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx

from agents.intelligence.agent import IntelligenceAgent
from agents.tax.agent import TaxGuardAgent
from database.db import compute_financial_summary, rows_to_dicts

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT_DIR / ".env"


def load_dotenv_file(env_path: Path = ENV_FILE, *, override: bool = False) -> None:
    """Load key=value pairs from .env into os.environ without external dependencies."""
    if not env_path.exists():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and (override or key not in os.environ):
                os.environ[key] = val
    except OSError:
        pass


load_dotenv_file()


def _mask_key(api_key: str) -> str:
    if not api_key:
        return "NOT_CONFIGURED"
    if len(api_key) <= 12:
        return api_key[:4] + "..."
    return f"{api_key[:8]}...{api_key[-4:]}"


def get_llm_config() -> Dict[str, Any]:
    """Resolve active Groq LLM provider, endpoint URL, model, and masked key status."""
    load_dotenv_file()
    api_key = (
        os.environ.get("GROQ_API_KEY")
        or os.environ.get("LLM_API_KEY")
        or ""
    ).strip()

    disabled = os.environ.get("AUTOGET_DISABLE_LIVE_LLM", "").strip() in {"1", "true", "TRUE", "yes"}

    default_provider = "groq"
    default_url = "https://api.groq.com/openai/v1/chat/completions"
    default_model = "openai/gpt-oss-120b"
    fallback_models = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"]

    endpoint_url = (os.environ.get("LLM_BASE_URL") or default_url).strip()
    if endpoint_url.endswith("/v1"):
        endpoint_url = f"{endpoint_url}/chat/completions"

    model = (os.environ.get("LLM_MODEL") or default_model).strip()

    return {
        "configured": bool(api_key) and not disabled,
        "provider": default_provider if api_key else "offline-deterministic",
        "endpoint_url": endpoint_url,
        "model": model,
        "fallback_models": fallback_models,
        "masked_api_key": _mask_key(api_key),
        "api_key": api_key,
        "live_enabled": bool(api_key) and not disabled,
    }


def build_company_grounding_context(conn: sqlite3.Connection, agent_id: str = "CEO-001") -> str:
    """Assemble live, verified SQLite financial, agent, tax, and governance telemetry for LLM grounding."""
    fin = compute_financial_summary(conn)
    bi = IntelligenceAgent.generate_forecasts_and_insights(conn, horizon_days=14)
    tax_decl = TaxGuardAgent.prepare_period_tax_declaration(conn, sim_day=int(fin["current_day"]))
    agents = rows_to_dicts(conn.execute("SELECT id, name, role, status, current_task, operating_cost_usd, budget_limit_usd FROM agents").fetchall())
    projects = rows_to_dicts(conn.execute("SELECT id, title, customer_name, status, lifecycle_stage, quoted_price_usd, profitability_pct FROM projects ORDER BY profitability_pct DESC LIMIT 6").fetchall())
    approvals = rows_to_dicts(conn.execute("SELECT request_code, requesting_agent_id, proposed_action, risk_level, reason FROM approvals WHERE status = 'PENDING'").fetchall())
    alerts = rows_to_dicts(conn.execute("SELECT severity, title, detecting_agent_id, recommended_action FROM alerts WHERE resolution_status != 'RESOLVED' LIMIT 5").fetchall())
    blocked_invs = rows_to_dicts(conn.execute("SELECT invoice_number, partner_name, total_usd, status, notes FROM invoices WHERE status IN ('BLOCKED_FRAUD', 'BLOCKED_TAX')").fetchall())

    agent_lines = "\n".join(
        f"  - {a['id']} ({a['name']} | {a['status']}): {a['current_task']} [Spent ${a['operating_cost_usd']:.2f}/${a['budget_limit_usd']:.0f}]"
        for a in agents
    )
    proj_lines = "\n".join(
        f"  - {p['id']} ({p['title']} for {p['customer_name']}): stage={p['lifecycle_stage']}, status={p['status']}, quote=${p['quoted_price_usd']:,.2f}, margin={p['profitability_pct']}%"
        for p in projects
    )
    appr_lines = "\n".join(
        f"  - {ap['request_code']} from {ap['requesting_agent_id']} ({ap['risk_level']}): {ap['proposed_action']} — {ap['reason']}"
        for ap in approvals
    ) or "  - None pending."
    inv_lines = "\n".join(
        f"  - {iv['invoice_number']} ({iv['partner_name']}, ${iv['total_usd']:,.2f}, {iv['status']}): {iv['notes']}"
        for iv in blocked_invs
    ) or "  - None blocked."
    alert_lines = "\n".join(
        f"  - [{al['severity']}] {al['title']} ({al['detecting_agent_id']}): {al['recommended_action']}"
        for al in alerts
    ) or "  - Zero unresolved alerts."

    return (
        f"You are {agent_id} inside AUTOGEt, an autonomous 8-agent AI company operating system.\n"
        "CORE GOVERNANCE RULES:\n"
        "1. Use ONLY the verified live ledger figures below. Never invent financial numbers.\n"
        "2. Brand spelling is always AUTOGEt. When discussing tax/VAT, explicitly reference TaxGuard (`TAX-001`).\n"
        "3. Keep answers concise, executive-grade, formatted in clean Markdown bullets, and never expose hidden chain-of-thought.\n\n"
        f"LIVE LEDGER SNAPSHOT (Simulated Day {fin['current_day']}/30):\n"
        f"- Total Cash: ${fin['total_cash']:,.2f} (Available: ${fin['available_cash']:,.2f} | Reserved: ${fin['reserved_cash']:,.2f})\n"
        f"- Settled Revenue: ${fin['total_revenue']:,.2f} | Today's Revenue: ${fin['daily_revenue']:,.2f} | 7d Revenue: ${fin['weekly_revenue']:,.2f}\n"
        f"- Total Expenses: ${fin['total_expenses']:,.2f} | Net Profit: ${fin['net_profit']:,.2f} ({fin['profit_margin_pct']}% margin)\n"
        f"- Pending Receivables: ${fin['pending_receivables']:,.2f} | Outstanding Liabilities: ${fin['outstanding_liabilities']:,.2f}\n"
        f"- 14-Day Projected Cash (INTELLIGENCE-001, 82% CI): ${bi['projected_horizon_cash']:,.2f} | Runway: {fin['cash_runway_days']} days\n"
        f"- TaxGuard (`TAX-001`) VAT Filing: status={tax_decl['status']}, deadline=Day {tax_decl['filing_deadline_day']}, "
        f"Output VAT=${tax_decl['output_vat_collected_usd']:,.2f}, Input VAT=${tax_decl['input_vat_deductible_usd']:,.2f}, Net VAT Payable=${tax_decl['net_vat_payable_usd']:,.2f}\n"
        f"- Monthly Owner Escalations Used: {fin['escalations_used_month']}/{fin['escalation_monthly_limit']}\n\n"
        f"8 AUTONOMOUS AGENTS:\n{agent_lines}\n\n"
        f"ACTIVE PROJECTS:\n{proj_lines}\n\n"
        f"BLOCKED FRAUD / TAX INVOICES:\n{inv_lines}\n\n"
        f"PENDING OWNER APPROVALS:\n{appr_lines}\n\n"
        f"OPEN SECURITY & IOT ALERTS:\n{alert_lines}"
    )


def generate_llm_completion(
    prompt: str,
    *,
    conn: Optional[sqlite3.Connection] = None,
    system_prompt: Optional[str] = None,
    agent_id: str = "CEO-001",
    temperature: float = 0.2,
    max_tokens: int = 900,
    include_company_context: bool = True,
) -> Dict[str, Any]:
    """Call configured Groq Cloud chat completions endpoint and update agent token telemetry."""
    cfg = get_llm_config()
    if not cfg["live_enabled"]:
        return {
            "ok": False,
            "provider": cfg["provider"],
            "model": cfg["model"],
            "error": "Live LLM is not configured or disabled via environment.",
        }

    messages: List[Dict[str, str]] = []
    if conn is not None and include_company_context:
        grounded_sys = build_company_grounding_context(conn, agent_id=agent_id)
        if system_prompt:
            grounded_sys = f"{grounded_sys}\n\nADDITIONAL INSTRUCTION:\n{system_prompt}"
        messages.append({"role": "system", "content": grounded_sys})
    elif system_prompt:
        messages.append({"role": "system", "content": system_prompt})

    messages.append({"role": "user", "content": prompt})

    headers = {
        "Authorization": f"Bearer {cfg['api_key']}",
        "Content-Type": "application/json",
    }

    models_to_try: List[str] = [cfg["model"]]
    for fb in cfg.get("fallback_models", []):
        if fb and fb not in models_to_try:
            models_to_try.append(fb)

    last_err = "Unknown LLM error"
    try:
        with httpx.Client(timeout=15.0) as client:
            for candidate_model in models_to_try:
                payload = {
                    "model": candidate_model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                resp = client.post(cfg["endpoint_url"], headers=headers, json=payload)
                if resp.status_code == 200:
                    body = resp.json()
                    raw_content = (
                        body.get("choices", [{}])[0]
                        .get("message", {})
                        .get("content", "")
                        or ""
                    )
                    content = re.sub(r"<think>.*?</think>", "", raw_content, flags=re.DOTALL).strip()
                    usage = body.get("usage") or {}
                    total_tokens = int(usage.get("total_tokens") or 0)
                    est_cost = round((total_tokens / 1000.0) * 0.0008, 5)

                    if conn is not None and total_tokens > 0:
                        conn.execute(
                            """
                            UPDATE agents
                            SET tokens_used = tokens_used + ?,
                                operating_cost_usd = MIN(budget_limit_usd, ROUND(operating_cost_usd + ?, 4))
                            WHERE id = ?
                            """,
                            (total_tokens, est_cost, agent_id),
                        )

                    return {
                        "ok": True,
                        "provider": cfg["provider"],
                        "endpoint_url": cfg["endpoint_url"],
                        "model": body.get("model") or candidate_model,
                        "reply": content,
                        "usage": {
                            "prompt_tokens": int(usage.get("prompt_tokens") or 0),
                            "completion_tokens": int(usage.get("completion_tokens") or 0),
                            "total_tokens": total_tokens,
                            "estimated_cost_usd": est_cost,
                        },
                    }
                last_err = f"HTTP {resp.status_code}: {resp.text[:240]}"
                if resp.status_code in {401, 403}:
                    break
    except (httpx.HTTPError, OSError, ValueError) as exc:
        last_err = f"{type(exc).__name__}: {exc}"

    return {
        "ok": False,
        "provider": cfg["provider"],
        "endpoint_url": cfg["endpoint_url"],
        "model": cfg["model"],
        "error": last_err,
    }
