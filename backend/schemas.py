"""Pydantic v2 request models with strict validation for AUTOGEt API."""

from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)
    custom_honorific: Optional[str] = None


class PartnerCreateRequest(BaseModel):
    name: str = Field(..., min_length=2)
    partner_type: str = Field(..., pattern="^(CUSTOMER|SUPPLIER|STRATEGIC_PARTNER)$")
    sector: str = Field(default="Industrial Engineering")
    country: str = Field(default="Germany")
    vat_id: str = Field(default="DE100200300")
    contact_name: str = Field(..., min_length=2)
    contact_email: str = Field(..., min_length=4)
    verified_iban: str = Field(..., min_length=10)
    reliability_score: float = Field(default=90.0, ge=0.0, le=100.0)


class PartnerUpdateRequest(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(ACTIVE|SUSPENDED|ARCHIVED)$")
    kyc_status: Optional[str] = Field(default=None, pattern="^(VERIFIED|PENDING|FLAGGED|SANCTION_REVIEW)$")
    reliability_score: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    risk_notes: Optional[str] = None


class NeedProcessRequest(BaseModel):
    requested_discount_pct: float = Field(default=0.0, ge=0.0, le=50.0)
    requested_deadline_days: int = Field(default=6, ge=1, le=30)


class ProcureResourceRequest(BaseModel):
    quantity: float = Field(..., gt=0.0, le=500.0)


class TestPayableRequest(BaseModel):
    partner_id: str
    invoice_number: str = Field(..., min_length=3)
    amount_usd: float = Field(..., gt=0.0)
    submitted_iban: str = Field(..., min_length=8)


class IoTCommandProposalRequest(BaseModel):
    command: str = Field(..., pattern="^(ISOLATE_DEVICE|EMERGENCY_SHUTDOWN|FIRE_SUPPRESSION|PERIMETER_LOCK)$")
    target_device_id: str
    target_zone_id: str
    reason: str = Field(default="Operator/Security safety intervention requested.")


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVED|REJECTED)$")
    comment: str = Field(default="")


class PolicyUpdateRequest(BaseModel):
    value: Any


class AlertStatusRequest(BaseModel):
    resolution_status: str = Field(..., pattern="^(OPEN|ACKNOWLEDGED|RESOLVED)$")


class SimulationStepRequest(BaseModel):
    days: int = Field(default=1, ge=1, le=30)


class ChatMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    current_page: str = Field(default="overview")
    use_live_llm: bool = Field(default=True)


class MaterialLine(BaseModel):
    sku: str = Field(..., min_length=3, max_length=40)
    qty_per_unit: float = Field(..., gt=0.0, le=100.0)


class CatalogCreateRequest(BaseModel):
    sku: str = Field(..., min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_\-]+$")
    name: str = Field(..., min_length=3, max_length=120)
    kind: str = Field(..., pattern="^(PRODUCT|SERVICE)$")
    category: str = Field(default="CNC_MACHINING", min_length=2, max_length=40)
    description: str = Field(default="", max_length=400)
    unit_label: str = Field(default="unit", max_length=30)
    unit_price_usd: float = Field(..., gt=0.0, le=10_000_000.0)
    unit_cost_usd: float = Field(..., ge=0.0, le=10_000_000.0)
    lead_time_days: int = Field(default=7, ge=1, le=90)
    min_order_qty: int = Field(default=1, ge=1, le=1000)
    max_order_qty: int = Field(default=200, ge=1, le=5000)
    requested_services: list[str] = Field(default_factory=list, max_length=8)
    required_materials: list[MaterialLine] = Field(default_factory=list, max_length=8)


class CatalogUpdateRequest(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(ACTIVE|PAUSED)$")
    unit_price_usd: Optional[float] = Field(default=None, gt=0.0, le=10_000_000.0)


class OrderCreateRequest(BaseModel):
    catalog_id: str = Field(..., min_length=3)
    quantity: int = Field(..., ge=1, le=5000)
    customer_id: Optional[str] = None
    customer_name: Optional[str] = Field(default=None, max_length=120)
    channel: str = Field(default="ORDER_FORM")
    requested_deadline_days: int = Field(default=10, ge=1, le=30)
    requested_discount_pct: float = Field(default=0.0, ge=0.0, le=50.0)
    notes: str = Field(default="", max_length=800)
    auto_process: bool = Field(default=True)


class OrderProcessRequest(BaseModel):
    requested_discount_pct: Optional[float] = Field(default=None, ge=0.0, le=50.0)
    requested_deadline_days: Optional[int] = Field(default=None, ge=1, le=30)


class LLMCompletionRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=4000)
    system_prompt: Optional[str] = Field(default=None, max_length=4000)
    agent_id: str = Field(default="CEO-001")
    temperature: float = Field(default=0.2, ge=0.0, le=1.5)
    max_tokens: int = Field(default=900, ge=64, le=4096)
    include_company_context: bool = Field(default=True)


class AppModeRequest(BaseModel):
    mode: str = Field(..., pattern="^(PRODUCTION|SIMULATION)$")


class UserProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    role_title: Optional[str] = Field(default=None, max_length=80)
    business_name: Optional[str] = Field(default=None, max_length=120)
    business_type: Optional[str] = Field(default=None, max_length=60)
    team_size: Optional[str] = Field(default=None, max_length=20)
    monthly_revenue_target_usd: Optional[float] = Field(default=None, ge=0.0)
    primary_channels: Optional[list[str]] = Field(default=None, max_length=10)
    goals: Optional[list[str]] = Field(default=None, max_length=10)
    onboarding_completed: Optional[bool] = None


class UserSettingsUpdateRequest(BaseModel):
    groq_api_key: Optional[str] = Field(default=None, max_length=200)
    llm_provider: Optional[str] = Field(default=None, max_length=40)
    llm_model: Optional[str] = Field(default=None, max_length=100)
    llm_endpoint_url: Optional[str] = Field(default=None, max_length=300)
    webhook_base_url: Optional[str] = Field(default=None, max_length=300)
    auto_process_orders: Optional[bool] = None
    email_notifications: Optional[bool] = None
    compact_ui: Optional[bool] = None


class BusinessIntakeRequest(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=120)
    business_type: str = Field(..., min_length=2, max_length=80)
    raw_description: str = Field(..., min_length=5, max_length=2000)
    starting_cash_usd: float = Field(default=50000.0, ge=1000.0, le=100_000_000.0)
    connectors_input: str = Field(default="Stripe, Shopify", max_length=300)
    products_input: str = Field(default="", max_length=1000)
    activate_immediately: bool = Field(default=True)


class ScheduledTaskCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=140)
    description: str = Field(default="", max_length=600)
    assigned_agent_id: str = Field(default="CEO-001", max_length=32)
    scheduled_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    scheduled_time: str = Field(default="09:00", pattern=r"^\d{2}:\d{2}$")
    sim_day: int = Field(default=1, ge=1, le=30)
    duration_mins: int = Field(default=60, ge=15, le=480)
    priority: str = Field(default="MEDIUM", pattern="^(LOW|MEDIUM|HIGH|CRITICAL)$")
    category: str = Field(default="OPERATIONS", max_length=40)


class ScheduledTaskUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=140)
    description: Optional[str] = Field(default=None, max_length=600)
    assigned_agent_id: Optional[str] = Field(default=None, max_length=32)
    scheduled_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    scheduled_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    priority: Optional[str] = Field(default=None, pattern="^(LOW|MEDIUM|HIGH|CRITICAL)$")
    status: Optional[str] = Field(default=None, pattern="^(SCHEDULED|IN_PROGRESS|COMPLETED|CANCELLED)$")


class KycTunisianCinRequest(BaseModel):
    cin_number: str = Field(..., min_length=8, max_length=20)
    holder_full_name: str = Field(..., min_length=2, max_length=140)
    holder_name_ar: str = Field(default="", max_length=140)
    date_of_birth: str = Field(default="", max_length=32)
    place_of_birth: str = Field(default="", max_length=80)
    governorate: str = Field(default="Tunis", max_length=60)
    issue_date: str = Field(default="", max_length=32)
    liveness_center_image: str = Field(..., min_length=20, max_length=4_500_000)
    liveness_left_image: str = Field(..., min_length=20, max_length=4_500_000)
    liveness_right_image: str = Field(..., min_length=20, max_length=4_500_000)
    liveness_blink_image: Optional[str] = Field(default=None, max_length=4_500_000)
    cin_front_image: str = Field(..., min_length=20, max_length=6_000_000)
    cin_back_image: Optional[str] = Field(default=None, max_length=6_000_000)
    client_metrics: dict[str, Any] = Field(default_factory=dict)
