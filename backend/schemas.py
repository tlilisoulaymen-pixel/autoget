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


class LLMCompletionRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=4000)
    system_prompt: Optional[str] = Field(default=None, max_length=4000)
    agent_id: str = Field(default="CEO-001")
    temperature: float = Field(default=0.2, ge=0.0, le=1.5)
    max_tokens: int = Field(default=900, ge=64, le=4096)
    include_company_context: bool = Field(default=True)
