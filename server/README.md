# BLOCKTRO Online Leaderboard API (`server/`)

Lightweight Node 22 + Pure `src/core/` Replay Anti-Cheat API designed for Docker + Traefik v3 (`proxy-net`) + Cloudflare Tunnel.

## Endpoints
- `GET /health` — Service health & record count.
- `POST /api/v1/scores` — Submit run replay (`seed + actions`). Server replays the full game via `src/core/runReplay.ts` and stores only authoritative verified scores.
- `GET /api/v1/leaderboard?board=DAILY|CLASSIC|NORMAL|HARD&scope=GLOBAL|COUNTRY|FRIENDS&country=VN&friends=ID1,ID2&date=YYYYMMDD&playerId=BLK-XXXXXX&limit=100`
- `POST /api/v1/profile` — Update player `nickname` and `countryCode` across ranked records.

## Deploy on VPS (Docker + Traefik + Cloudflare Tunnel)
1. Clone/pull repo to `/opt/apps/blocktro-api/`:
   ```bash
   cp server/.env.example server/.env
   # Edit server/.env and set BLOCKTRO_API_HOST to your public API hostname
   ```
2. Build & start container:
   ```bash
   docker compose -f server/docker-compose.yml --env-file server/.env up -d --build
   ```
3. Add Cloudflare Tunnel DNS route for your `BLOCKTRO_API_HOST` pointing to your tunnel UUID.
   - **Important for Global Leaderboard**: If your Cloudflare zone has a country geo-block rule (e.g., Vietnam-only), add a WAF skip/exception for `BLOCKTRO_API_HOST` so players worldwide can reach the leaderboard API.
4. Set client env var before building web/iOS:
   ```bash
   VITE_LEADERBOARD_API_URL=https://<your-blocktro-api-host>
   ```
