import asyncio
import json
from typing import Any

from fastapi import WebSocket


class AlertConnectionManager:
    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast_json(self, payload: dict[str, Any]) -> None:
        if not self.active_connections:
            return
        text = json.dumps(payload)
        dead: list[WebSocket] = []
        for conn in list(self.active_connections):
            try:
                await conn.send_text(text)
            except Exception:
                dead.append(conn)
        for conn in dead:
            self.disconnect(conn)


alert_ws_manager = AlertConnectionManager()
