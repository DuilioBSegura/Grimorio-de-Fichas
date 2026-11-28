from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.auth import router as auth_router
from app.api.campaigns import router as campaigns_router
from app.api.characters import router as characters_router
from app.api.compendium import router as compendium_router
from app.api.ws import router as ws_router
from app.config import settings

app = FastAPI(title="Hub de Fichas D&D 5.5e", version="0.1.0")

app.include_router(auth_router)
app.include_router(compendium_router)
app.include_router(characters_router)
app.include_router(campaigns_router)
app.include_router(ws_router)


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


static_path = Path(settings.static_dir)
if static_path.exists() and (static_path / "index.html").exists():
    assets_dir = static_path / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def spa_fallback(full_path: str):
        if full_path.startswith(("api/", "ws/")):
            raise HTTPException(status_code=404, detail="Not Found")
        candidate = static_path / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(static_path / "index.html")
