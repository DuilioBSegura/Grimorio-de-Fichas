import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base, JSONType


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CompendiumEntry(Base):
    __tablename__ = "compendium_entries"
    __table_args__ = (UniqueConstraint("kind", "slug", name="uq_compendium_kind_slug"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(180), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), index=True, nullable=False)
    source: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    edition: Mapped[str] = mapped_column(String(16), default="2024", nullable=False)
    search_meta: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    raw_data: Mapped[dict] = mapped_column(JSONType, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
