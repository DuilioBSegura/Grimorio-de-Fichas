import uuid

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user, get_ws_user, is_campaign_member
from app.database import AsyncSessionLocal
from app.engine.dice import roll_expression
from app.models.user import User
from app.schemas.campaign import RollRequest
from app.ws.manager import ws_manager

router = APIRouter(tags=["ws-and-dice"])


@router.post("/api/dice/roll")
async def standalone_roll(
    payload: RollRequest,
    current_user: User = Depends(get_current_user),
) -> dict:
    """Evaluate a dice roll for personal sheets without a linked campaign."""
    try:
        evaluated = roll_expression(payload.expression, payload.advantage_mode)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {
        "label": payload.label,
        "character_name": payload.character_name,
        "username": current_user.username,
        "expression": payload.expression,
        "advantage_mode": payload.advantage_mode,
        "rolls_detail": evaluated,
        "total": evaluated["total"],
    }


@router.websocket("/ws/campaigns/{campaign_id}")
async def campaign_ws(websocket: WebSocket, campaign_id: uuid.UUID) -> None:
    async with AsyncSessionLocal() as db:
        user = await get_ws_user(websocket, db)
        if not user:
            await websocket.close(code=4401)
            return
        campaign = await is_campaign_member(db, campaign_id, user.id)
        if not campaign:
            await websocket.close(code=4403)
            return

    key = str(campaign_id)
    await ws_manager.connect(key, websocket)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(key, websocket)
    except Exception:
        ws_manager.disconnect(key, websocket)
