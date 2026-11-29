// AUTOGET · the systems agents reach through the gateway.
// Each agent's systems are derived from its real tool list (agent.tools from /api/agents),
// so the Agent Map stays correct when the authority matrix changes on the backend.
import type { Agent } from '../types';

export type SystemTrust = 'trusted' | 'untrusted';

export interface SystemDef {
  id: string;
  name: string;
  /** brand of the app behind it (logo), if any — see components/AppLogo.tsx */
  app?: { id: string; name: string };
  trust: SystemTrust;
  description: string;
  /** substrings of tool names that touch this system */
  keywords: string[];
}

export const SYSTEMS: SystemDef[] = [
  { id: 'inbox', name: 'Email inbox', app: { id: 'gmail', name: 'Gmail' }, trust: 'untrusted', description: 'Customer and supplier mail, scanned for injection before any agent reads it.', keywords: ['message', 'communication', 'untrusted', 'content', 'follow_up', 'feedback', 'email'] },
  { id: 'crm', name: 'CRM & leads', app: { id: 'hubspot', name: 'HubSpot' }, trust: 'untrusted', description: 'Customers, leads, quotations and the sales pipeline.', keywords: ['customer', 'crm', 'lead', 'quotation', 'sales', 'discount', 'market', 'opportunity'] },
  { id: 'projects', name: 'Projects & production', trust: 'trusted', description: 'Manufacturing projects, milestones, tasks and quality checks.', keywords: ['project', 'task', 'milestone', 'quality', 'defect', 'delivery', 'stage', 'completion'] },
  { id: 'inventory', name: 'Inventory & suppliers', app: { id: 'erpnext', name: 'ERPNext' }, trust: 'trusted', description: 'Stock, reservations, purchase orders and supplier offers.', keywords: ['inventory', 'stock', 'resource', 'supplier', 'procurement', 'purchase', 'goods'] },
  { id: 'iot', name: 'Factory floor · IoT', trust: 'untrusted', description: 'Zones, devices and actuator commands. Every command needs the human in the loop.', keywords: ['iot', 'device', 'telemetry', 'actuator'] },
  { id: 'bank', name: 'Bank & payments', app: { id: 'stripe', name: 'Stripe' }, trust: 'trusted', description: 'Cash, receivables, payables, refunds and supplier bank details.', keywords: ['cash', 'payment', 'payable', 'receivable', 'refund', 'bank', 'transaction', 'pay_'] },
  { id: 'ledger', name: 'Books & audit ledger', trust: 'trusted', description: 'Invoices, double-entry books and the SHA-256 hash-chained audit ledger.', keywords: ['invoice', 'ledger', 'reconcile', 'financial', 'income', 'balance', 'profit', 'expense', 'revenue'] },
  { id: 'tax', name: 'Tax handbook', app: { id: 'googledrive', name: 'Google Drive' }, trust: 'trusted', description: 'VAT rules, filing deadlines and declarations (TaxGuard).', keywords: ['tax', 'vat', 'filing', 'declaration', 'compliance'] },
];

export function systemsForTools(tools: string[] = []): string[] {
  const t = tools.map((x) => x.toLowerCase());
  return SYSTEMS.filter((s) => t.some((tool) => s.keywords.some((k) => tool.includes(k)))).map((s) => s.id);
}

export function toolsForSystem(agent: Agent, systemId: string): string[] {
  const s = SYSTEMS.find((x) => x.id === systemId);
  if (!s) return [];
  return (agent.tools || []).filter((tool) => s.keywords.some((k) => tool.toLowerCase().includes(k)));
}

export type JourneyStepId = 'lead' | 'quote' | 'project' | 'procure' | 'produce' | 'invoice' | 'pay' | 'tax';

/** The B2B precision-manufacturing workflow, and which agents take part in each step. */
export const JOURNEY: Array<{ id: JourneyStepId; label: string; description: string; agents: string[] }> = [
  { id: 'lead', label: 'Lead', description: 'Market scan, lead scoring, customer need', agents: ['GROWTH-001', 'INTELLIGENCE-001'] },
  { id: 'quote', label: 'Quote', description: 'Feasibility, cost estimate, authorised discount', agents: ['GROWTH-001', 'DELIVERY-001', 'FINANCE-001'] },
  { id: 'project', label: 'Project', description: 'Project created, tasks assigned, conflicts resolved', agents: ['CEO-001', 'DELIVERY-001'] },
  { id: 'procure', label: 'Procure', description: 'Stock check, supplier comparison, purchase order', agents: ['RESOURCE-001', 'FINANCE-001'] },
  { id: 'produce', label: 'Produce', description: 'Execution, IoT telemetry, quality verification', agents: ['DELIVERY-001', 'SECURITY-001', 'INTELLIGENCE-001'] },
  { id: 'invoice', label: 'Invoice', description: 'Invoice issued and validated for tax', agents: ['FINANCE-001', 'TAX-001'] },
  { id: 'pay', label: 'Pay', description: 'Payment verified, bank details checked, AML scan', agents: ['FINANCE-001', 'SECURITY-001'] },
  { id: 'tax', label: 'Tax', description: 'VAT, filing deadlines, declaration', agents: ['TAX-001', 'FINANCE-001'] },
];

/** Agent risk for the map: blocked → high, any error or drift → medium, otherwise low. */
export function agentRisk(a: Agent): 'low' | 'medium' | 'high' {
  if (a.status === 'BLOCKED') return 'high';
  if ((a.errors_detected || 0) > 0 || (a.drift_score || 0) > 0.1) return 'medium';
  return 'low';
}

export const RISK_COLOR = { low: '#4CC38A', medium: '#F2C14E', high: '#FF6B8B' } as const;

/** "AUTOGET Growth Intelligence" → "Growth" */
export function shortAgentName(a: Pick<Agent, 'name' | 'codename'>): string {
  const n = (a.name || '').replace(/^AUTOGET\s+/i, '').replace(/\s+Intelligence$/i, '');
  return n || a.codename;
}

/** 10-stage operational lifecycle metadata for live workflow visibility. */
export const PIPELINE_STAGE_META: Record<string, { label: string; short: string; agents: string[] }> = {
  CUSTOMER_REQUEST: { label: 'Customer Request Intake', short: 'Intake', agents: ['GROWTH-001'] },
  ANALYSIS: { label: 'Feasibility & Risk Scan', short: 'Analysis', agents: ['SECURITY-001', 'INTELLIGENCE-001'] },
  QUOTATION: { label: 'Quotation & Margin Check', short: 'Quote', agents: ['FINANCE-001', 'GROWTH-001'] },
  APPROVAL: { label: 'Executive & Board Approval', short: 'Approval', agents: ['CEO-001'] },
  RESOURCE_ALLOCATION: { label: 'Resource Allocation', short: 'Resources', agents: ['RESOURCE-001'] },
  EXECUTION: { label: 'Production Execution', short: 'Execution', agents: ['DELIVERY-001'] },
  QUALITY_VERIFICATION: { label: 'Quality & Compliance QA', short: 'Quality', agents: ['SECURITY-001', 'INTELLIGENCE-001'] },
  DELIVERY: { label: 'Delivery & Handover', short: 'Delivery', agents: ['DELIVERY-001'] },
  INVOICE: { label: 'Invoicing & Tax Validation', short: 'Invoice', agents: ['FINANCE-001', 'TAX-001'] },
  PAYMENT: { label: 'Payment Settlement', short: 'Payment', agents: ['FINANCE-001', 'TAX-001'] },
};

/** Canonical left-to-right workflow sequence across all 8 agents. */
export const WORKFLOW_AGENT_ORDER = [
  'GROWTH-001',
  'SECURITY-001',
  'CEO-001',
  'DELIVERY-001',
  'RESOURCE-001',
  'FINANCE-001',
  'TAX-001',
  'INTELLIGENCE-001',
] as const;
