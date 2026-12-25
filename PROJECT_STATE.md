# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M1.2 — Core Engine: Deterministic RNG, Board 8×8, Pieces & Line Clear` (Hoàn thành trên nhánh `feat/m1-2-core-board`, chờ merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m1-2-core-board`
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (33/33 pass — 5 files), `npm run build` (pass — 1.14s)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*:
  - Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5` & GitHub Actions CI.
  - Xây `src/render/layout.ts`, `src/render/app.ts`, `src/main.ts`, `index.html`, `src/styles/main.css` dựng khung Portrait Retro CRT PixiJS v8 Zero-GC đầu tiên + 7 unit tests `tests/layout.test.ts`.
- [x] `M1.2` *(nhánh `feat/m1-2-core-board`)*:
  - Xây `src/shared/types.ts` (hằng số `8×8`, mã hóa byte cho `CELL_EMPTY` / `TileColorId 1..6` / `CELL_CORE` / `CELL_GOLD`, kiểu `PieceDefinition`, `ClearPreview`, `PlaceResult`, `DomainEventMap`) và `src/shared/eventBus.ts` (typed zero-dependency EventBus).
  - Xây `src/core/rng.ts` (Mulberry32 deterministic PRNG, FNV-1a string seed, `getState`/`setState`/`clone`, `nextInt`/`pick`/`pickWeighted`/`shuffle`).
  - Xây `src/core/pieces.ts` (37 mảnh Block-Blast chuẩn hóa tọa độ từ ASCII pattern kèm trọng số & phân loại `category`).
  - Xây `src/core/board.ts` (`Uint8Array(64)`, kiểm tra biên `8×8`, `previewPlacement` không mutate, `placePiece` xóa đồng thời nhiều hàng/cột giao nhau, `spawnCoreTiles`, `hasAnyValidMove` / `canFitPiece` / `getValidPlacements`, serialize `toArray`/`fromArray`/`fromPattern`).
  - Hoàn thiện 4 bộ Vitest unit tests mới (`rng`, `eventBus`, `pieces`, `board` — tổng 33/33 pass thuần Node), kiểm chứng 100% pure-TS (không Pixi/DOM/Math.random) và mọi file ≤ 300 dòng.

## Đang Làm / Chờ Duyệt
- [ ] Duyệt & merge PR `feat/m1-2-core-board` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M1.3 — Core Engine: Smart Piece Spawner & Combo Scoring`
- **Nhánh dự kiến**: `feat/m1-3-spawner-scoring` (tách từ `main` sau khi merge PR M1.2)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M1.3`)
