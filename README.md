# Grimório 5.5e — Hub de Fichas D&D 2024

Hub web minimalista para criação, evolução e gerenciamento automático de fichas de **D&D 5.5e (2024)** com compêndio baseado nos JSONs do **5etools**, autenticação por convite, mesas compartilhadas com painel do Mestre e log de rolagens em tempo real via WebSocket.

## Deploy na VPS com Docker (Sem Nginx)

O container `app` compila o frontend React e serve a SPA, API REST (`/api/*`) e WebSockets (`/ws/*`) diretamente via FastAPI/Uvicorn internamente na porta `8000`, exposta na porta configurada no `.env` (`APP_PORT=8095` -> `8000`), pronto para ser conectado ao seu reverse proxy existente na VPS.

1. Copie `.env.example` para `.env` e ajuste as variáveis (`POSTGRES_PASSWORD`, `DATABASE_URL`, `SESSION_SECRET`, `SERVER_INVITE_CODE`, `APP_PORT=8095`, `COOKIE_SECURE=true`).
2. Suba os containers:
   ```bash
   docker compose up -d --build
   ```
3. Importe o compêndio 5.5e (`XPHB`, `XDMG`, `XMM`) do 5etools:
   ```bash
   docker compose exec app python -m app.etl.ingest --fetch-github
   ```
   *(Ou coloque os JSONs em `./data/5etools` e rode sem `--fetch-github`.)*
4. Configure seu reverse proxy da VPS para apontar seu domínio HTTPS para `http://127.0.0.1:8095` (ou a porta definida em `APP_PORT` no `.env`) com suporte a WebSockets habilitado.
