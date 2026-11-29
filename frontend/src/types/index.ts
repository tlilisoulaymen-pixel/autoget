export type PageKey =
  | 'overview'
  | 'order-intake'
  | 'growth'
  | 'calendar'
  | 'partners'
  | 'work'
  | 'needs'
  | 'inventory'
  | 'payments'
  | 'revenue'
  | 'agent-network'
  | 'iot'
  | 'decisions'
  | 'governance'
  | 'demo-lab'
  | 'agent-map'
  | 'tracking'
  | 'workflow-3d';

export interface User {
  id: string;
  email: string;
  full_name: string;
  honorific_name: string;
  role: 'OWNER' | 'OBSERVER';
}

export interface FinancialSummary {
  current_day: number;
  total_cash: number;
  available_cash: number;
  reserved_cash: number;
  initial_cash: number;
  cash_runway_days?: number;
  pending_receivables: number;
  outstanding_liabilities: number;
  total_revenue: number;
  daily_revenue: number;
  weekly_revenue: number;
  monthly_revenue: number;
  total_expenses: number;
  daily_expenses: number;
  monthly_expenses: number;
  net_profit: number;
  profit_margin_pct: number;
  monthly_ai_budget: number;
  ai_spend_mtd: number;
  escalations_used_month: number;
  escalation_monthly_limit: number;
  system_status: string;
  sim_running: boolean;
  sim_speed: string;
}

export interface Agent {
  id: string;
  name: string;
  codename: string;
  role: string;
  niche_domain?: string | null;
  status: 'ONLINE' | 'WORKING' | 'IDLE' | 'BLOCKED';
  mission: string;
  responsibilities: string[];
  permissions: string[];
  restrictions: string[];
  tools: string[];
  kpis?: Record<string, any>;
  current_task: string;
  last_decision: string;
  last_action: string;
  model_name?: string;
  invocations_count?: number;
  tool_calls_count?: number;
  input_tokens?: number;
  output_tokens?: number;
  tokens_used: number;
  estimated_model_cost_usd?: number;
  retry_cost_usd?: number;
  operating_cost_usd: number;
  budget_limit_usd?: number;
  decisions_count: number;
  success_rate: number;
  errors_detected: number;
  drift_score: number;
  updated_at: string;
}

export interface AlertItem {
  id: string;
  alert_code: string;
  sim_day: number;
  title: string;
  severity: 'GREEN' | 'AMBER' | 'RED';
  module: string;
  detecting_agent_id: string;
  evidence: string;
  predicted_consequences: string;
  recommended_action: string;
  resolution_status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  related_entity_id?: string | null;
  created_at: string;
}

export interface ApprovalRequest {
  id: string;
  request_code: string;
  sim_day: number;
  requesting_agent_id: string;
  category: string;
  proposed_action: string;
  target_entity_id?: string | null;
  payload: Record<string, any>;
  reason: string;
  evidence: string[];
  financial_impact_usd: number;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  recommended_decision: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decided_by?: string | null;
  owner_comment?: string | null;
  signature_hash?: string | null;
  decided_at?: string | null;
  created_at: string;
}

export interface DecisionTrace {
  id: string;
  trace_code: string;
  sim_day: number;
  agent_id: string;
  agent_name: string;
  project_id?: string | null;
  action_type: string;
  input_summary: string;
  information_source: string;
  source_trust_level: string;
  applicable_policy: string;
  tools_used: string[];
  consulted_agents: Array<{ agent: string; verdict: string; note?: string }>;
  alternatives_considered: Array<{ option: string; selected: boolean; reason?: string; margin_pct?: number }>;
  decision_made: string;
  reason: string;
  expected_result: string;
  actual_outcome: string;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'SUCCESS' | 'BLOCKED' | 'ESCALATED' | 'NEGOTIATED' | 'FAILED';
  tokens_used: number;
  cost_usd: number;
  created_at: string;
}

export interface AgentHandoff {
  from_agent_id: string;
  to_agent_id: string;
  subject: string;
  message_type: string;
  sim_day: number;
}

export interface PipelineStageSummary {
  stages: string[];
  current_stage: string | null;
  stage_index: number;
  total_stages: number;
  active_project: {
    id: string;
    title: string;
    customer_name: string;
    lifecycle_stage: string;
    status: string;
    progress_pct: number;
    deadline_day: number;
    updated_at: string;
  } | null;
  recent_handoffs: AgentHandoff[];
}
