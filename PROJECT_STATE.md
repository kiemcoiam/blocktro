# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M2.3 — Built-in Debug Overlay, FPS Meter & Deterministic Replay` (Hoàn thành trên nhánh `feat/m2-3-debug-toolkit`, chờ test trên PC/iPhone Safari & merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m2-3-debug-toolkit`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (69/69 pass — 9 files), `npm run build` (pass — ~1.13s, xác nhận strip 100% mã debug khi `VITE_ENABLE_DEBUG=false` và build mặc định)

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
- [x] `M2.2` *(đã merge PR #5 vào `main`)*:
  - Xây `src/render/dragMath.ts` (`TOUCH_OFFSET_Y = 115`, snap mép lưới & hút từ tính), `src/render/dragController.ts` (Zero-GC drag-and-drop + Ghost/Clear Preview), cập nhật `src/render/trayView.ts` & `src/render/app.ts`, thêm `tests/dragMath.test.ts` (11 tests).
- [x] `M2.3` *(nhánh `feat/m2-3-debug-toolkit`)*:
  - Xây `src/debug/replayRecorder.ts` (100% Pure TypeScript): ghi `seed` + danh sách `ReplayCommand` (`PLACE_PIECE`, `REDEAL_TRAY`, `CLEAR_BOARD`, `SPAWN_CORE`), xuất/nhập & validate chặt Replay JSON (`parseReplayJson`), chạy lại 100% xác định (`executeReplay`) kèm `computeSessionHash`.
  - Xây `src/debug/debugOverlay.ts` + `src/debug/debugOverlay.css`: bật/tắt bằng phím `D` trên PC (bỏ qua khi đang nhập liệu) hoặc chạm nhanh 5 lần nhãn `STAGE` trên iPhone (`StageTapDetector`), Zero-GC khi ẩn (1 phép kiểm tra boolean mỗi frame; cập nhật 4 Hz có dirty-check khi mở), hiển thị FPS/FX/MEM meter, Seed hiện tại, Copy/Load Replay JSON (có fallback cho HTTP LAN Safari iPhone), 4 Cheat nền tảng (`Reset Seed`, `Redeal Tray`, `Clear Board`, `Spawn 3 Core`), và chỗ cắm sẵn cho M3–M4 (`Next/Win/Fail Stage`, 6 `ObjectiveType`, 5 `ThemeId`, 6 `BuffId`, `CRT Toggle`).
  - Tích hợp gọn vào `src/render/app.ts` với cờ compile-time `DEBUG_ENABLED` (`VITE_ENABLE_DEBUG=false` hoặc build Production mặc định tự động tree-shake sạch 100% mã & CSS debug), sửa luôn reset RNG & `PieceSpawner` khi chơi lại cùng `seed`, và khai báo `VITE_ENABLE_DEBUG` trong `src/vite-env.d.ts`.
  - Thêm bộ 8 unit tests thuần Node tại `tests/replayRecorder.test.ts` (tổng 69/69 tests pass).

## Đang Làm / Chờ Duyệt
- [ ] Test Debug Overlay (`D` trên PC / chạm 5 lần nhãn `STAGE` trên iPhone Safari qua `npm run dev:lan`) và duyệt merge PR `feat/m2-3-debug-toolkit` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M3.1 — Hệ Thống 6 Loại Mục Tiêu Màn & RunController`
- **Nhánh dự kiến**: `feat/m3-1-objectives-run` (tự động merge PR `M2.3` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M3.1`)
