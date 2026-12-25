# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M2.2 — Touch Drag-and-Drop (+65px Offset), Ghost Preview & Line-Clear Highlight` (Hoàn thành trên nhánh `feat/m2-2-touch-drag`, chờ test 1 tay trên iPhone Safari & merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m2-2-touch-drag`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (61/61 pass — 8 files), `npm run build` (pass — ~1.41s)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*:
  - Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5` & GitHub Actions CI.
  - Xây `src/render/layout.ts`, `src/render/app.ts`, `src/main.ts`, `index.html`, `src/styles/main.css` dựng khung Portrait Retro CRT PixiJS v8 Zero-GC đầu tiên + unit tests `tests/layout.test.ts`.
- [x] `M1.2` *(đã merge PR #2 vào `main`)*:
  - Xây `src/shared/types.ts`, `src/shared/eventBus.ts`, `src/core/rng.ts`, `src/core/pieces.ts`, `src/core/board.ts` + 4 bộ unit tests (`rng`, `eventBus`, `pieces`, `board`).
- [x] `M1.3` *(đã merge PR #3 vào `main`)*:
  - Xây `src/core/spawner.ts` (`PieceSpawner`, `spawnSmartTray`, `spawnNaiveTray`) và `src/core/scoring.ts` (`ScoreTracker`, combo multiplier, grace window, All Clear, Gold Tile, Stage Bonus) + simulation 500 ván Smart vs Naive (`tests/spawner.test.ts`, `tests/scoring.test.ts`).
- [x] `M2.1` *(đã merge PR #4 vào `main`)*:
  - Hoàn thiện `src/render/layout.ts`, `src/themes/tileTextures.ts` (1 `RenderTexture` Atlas 10 ô), `src/render/boardView.ts` (Sprite Pool Zero-GC `3×64` + Ghost/Clear Preview), `src/render/trayView.ts` (Sprite Pool Zero-GC `3×9`), và `tests/layout.test.ts`.
- [x] `M2.2` *(nhánh `feat/m2-2-touch-drag`)*:
  - Xây `src/render/dragMath.ts`: toán tọa độ thuần không phụ thuộc Pixi/DOM gồm `TOUCH_OFFSET_Y = 115` cố định trên thiết bị cảm ứng (đã tinh chỉnh theo test thực tế trên iPhone, `0` trên chuột/bút), căn tâm mảnh, dung sai mép lưới (`SNAP_OUTSIDE_TOLERANCE = 0.75`), hút từ tính lân cận (`MAGNETIC_SNAP_RADIUS = 0.85`), và mở rộng vùng nhấc khay cho ngón cái (`findTraySlotForPickup`).
  - Xây `src/render/dragController.ts`: bộ điều khiển kéo-thả Zero-GC PixiJS v8 (`9` shadow + `9` tile sprites dùng chung `TileTextureAtlas`), khóa đơn chạm (`pointerId`), `AbortController` dọn dẹp sạch, lift mượt `75ms` phóng lên đúng `cellSize`, dirty-checked `BoardView.setGhostPreview` (bóng mờ + nhấp nháy toàn bộ hàng/cột sắp ăn trước khi thả tay), và bật về mượt `160ms` khi thả sai chỗ / `pointercancel` / `blur`.
  - Bổ sung `TrayView.clearSlot(slotIndex)` và chốt pop-in khi nhấc vội mảnh trong `src/render/trayView.ts`.
  - Nối vòng chơi hoàn chỉnh trên bàn 8×8 trống trong `src/render/app.ts` (`Board` + `ScoreTracker` + `PieceSpawner` + `EventBus`: đặt mảnh, ăn hàng/cột, tính điểm/combo live, tự chia đợt 3 mảnh mới khi hết 3 mảnh, báo `NO MOVES` khi hết nước, chạm HUD / `Space` / `R` để reset).
  - Thêm bộ 11 unit tests thuần Node tại `tests/dragMath.test.ts` (tổng 61/61 tests pass).

## Đang Làm / Chờ Duyệt
- [ ] Test chơi thử 1 tay trực tiếp trên iPhone Safari qua LAN (`npm run dev:lan`) và duyệt merge PR `feat/m2-2-touch-drag` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M2.3 — Built-in Debug Overlay, FPS Meter & Deterministic Replay`
- **Nhánh dự kiến**: `feat/m2-3-debug-toolkit` (tự động merge PR `M2.2` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M2.3`)
