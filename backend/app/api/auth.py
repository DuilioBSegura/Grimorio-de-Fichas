import hmac
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.auth.security import (
    SESSION_COOKIE_NAME,
    generate_session_token,
    hash_password,
    hash_session_token,
    session_expiry,
    verify_password,
)
from app.config import settings
from app.database import get_db
from app.models.user import User, UserSession
from app.schemas.auth import LoginRequest, RegisterRequest, UserPublic

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.session_ttl_days * 86400,
        path="/",
    )


@router.post("/register", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> User:
    if not hmac.compare_digest(payload.invite_code.strip(), settings.server_invite_code):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Código de convite do servidor inválido")

    existing = (
        await db.execute(
            select(User).where(
                or_(
                    func.lower(User.username) == payload.username.lower(),
                    func.lower(User.email) == payload.email.lower(),
                )
            )
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Usuário ou e-mail já cadastrado")

    user_count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    user = User(
        username=payload.username.strip(),
        email=payload.email.lower().strip(),
        password_hash=hash_password(payload.password),
        is_admin=(user_count == 0),
    )
    db.add(user)
    await db.flush()

    raw_token, token_hash = generate_session_token()
    db.add(UserSession(token_hash=token_hash, user_id=user.id, expires_at=session_expiry()))
    await db.commit()
    await db.refresh(user)

    _set_session_cookie(response, raw_token)
    return user


@router.post("/login", response_model=UserPublic)
async def login(
    payload: LoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> User:
    ident = payload.identifier.strip().lower()
    user = (
        await db.execute(
            select(User).where(
                or_(func.lower(User.username) == ident, func.lower(User.email) == ident)
            )
        )
    ).scalar_one_or_none()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciais inválidas")

    raw_token, token_hash = generate_session_token()
    db.add(UserSession(token_hash=token_hash, user_id=user.id, expires_at=session_expiry()))
    await db.commit()

    _set_session_cookie(response, raw_token)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    response: Response,
    db: AsyncSession = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> None:
    if session_token:
        token_hash = hash_session_token(session_token)
        session_obj = (
            await db.execute(select(UserSession).where(UserSession.token_hash == token_hash))
        ).scalar_one_or_none()
        if session_obj:
            await db.delete(session_obj)
            await db.commit()
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")


@router.get("/me", response_model=UserPublic)
async def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user
