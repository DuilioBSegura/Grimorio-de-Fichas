import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class CampaignCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=2000)


class CampaignJoinRequest(BaseModel):
    invite_code: str = Field(min_length=4, max_length=24)


class RollRequest(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    expression: str = Field(min_length=2, max_length=64)
    advantage_mode: str = Field(default="normal", pattern=r"^(normal|advantage|disadvantage)$")
    character_id: uuid.UUID | None = None
    character_name: str = Field(default="", max_length=120)


class DiceRollPublic(BaseModel):
    id: uuid.UUID
    campaign_id: uuid.UUID
    character_id: uuid.UUID | None
    user_id: uuid.UUID
    character_name: str
    username: str
    label: str
    expression: str
    advantage_mode: str
    rolls_detail: dict
    total: int
    created_at: datetime

    model_config = {"from_attributes": True}


class CampaignMemberPublic(BaseModel):
    user_id: uuid.UUID
    username: str
    joined_at: datetime


class CampaignCharacterSummary(BaseModel):
    id: uuid.UUID
    name: str
    owner_id: uuid.UUID
    owner_username: str
    level_total: int
    classes_summary: str
    updated_at: datetime


class CampaignPublic(BaseModel):
    id: uuid.UUID
    name: str
    description: str
    invite_code: str
    dm_user_id: uuid.UUID
    dm_username: str
    is_dm: bool
    member_count: int
    created_at: datetime


class CampaignDetail(CampaignPublic):
    members: list[CampaignMemberPublic]
    characters: list[CampaignCharacterSummary]
    recent_rolls: list[DiceRollPublic]
