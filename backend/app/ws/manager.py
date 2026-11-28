import json
from collections import defaultdict
from fastapi import WebSocket


class CampaignConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, campaign_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[campaign_id].add(websocket)

    def disconnect(self, campaign_id: str, websocket: WebSocket) -> None:
        conns = self._connections.get(campaign_id)
        if not conns:
            return
        conns.discard(websocket)
        if not conns:
            self._connections.pop(campaign_id, None)

    async def broadcast(self, campaign_id: str, event_type: str, payload: dict) -> None:
        conns = list(self._connections.get(campaign_id, ()))
        if not conns:
            return
        message = json.dumps({"type": event_type, "payload": payload}, default=str)
        dead: list[WebSocket] = []
        for ws in conns:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(campaign_id, ws)


ws_manager = CampaignConnectionManager()
