# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M3.1 — Hệ Thống 6 Loại Mục Tiêu Màn & RunController` (Hoàn thành trên nhánh `feat/m3-1-objectives-run`, chờ test trực tiếp 6 mục tiêu qua Debug Overlay trên PC/iPhone & merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m3-1-objectives-run`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (91/91 pass — 11 files), `npm run build` (pass — ~0.85s, xác nhận strip 100% mã debug khỏi bản Production)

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
- [x] `M2.3` *(đã merge PR #6 vào `main`)*:
  - Xây `src/debug/replayRecorder.ts`, `src/debug/debugOverlay.ts`, `src/debug/debugOverlay.css` (bật bằng phím `D` / chạm 5 lần nhãn `STAGE`, Zero-GC khi ẩn, Replay JSON xác định, strip 100% ở Production) + `tests/replayRecorder.test.ts`.
- [x] `M3.1` *(nhánh `feat/m3-1-objectives-run`)*:
  - Mở rộng `src/shared/types.ts` với `RunPhase`, `ObjectiveModifiers`, `ObjectiveConfig`, `ObjectiveProgressState`, `RunCommand`, `RunSnapshot`, `RunStateView` và 2 Domain Events (`RUN_STARTED`, `STAGE_STARTED`).
  - Xây `src/core/objectives.ts` (100% Pure TS, 226 dòng): đủ 6 loại mục tiêu màn (`SCORE_TARGET`, `TIME_ATTACK`, `COMBO_STREAK`, `BIG_BLAST`, `LINE_HUNTER`, `CORE_BREAKER`), bộ chọn không trùng màn liền trước (`selectObjectiveType`) với Boss Stage `CORE_BREAKER` mỗi 4 màn, scaling độ khó theo `stageNumber`, ưu tiên thắng hơn thua, và `formatObjectiveSummary`.
  - Xây `src/core/runController.ts` (100% Pure TS, <= 300 dòng) & `src/core/runSnapshot.ts` (parse/validate snapshot chặt): điều phối trọn vòng đời `Run -> Stage -> Next Stage / Run Over`, xử lý `RunCommand`, phát Domain Events qua `EventBus`, countdown `TIME_ATTACK` Zero-GC, và xuất/nhập `RunSnapshot` xác định theo `seed`.
  - Nối `RunController` vào `src/render/app.ts` & cập nhật `src/debug/debugOverlay.ts`: hiển thị Stage, tiến độ 6 mục tiêu, đồng hồ đếm ngược, `STAGE CLEAR` / `RUN OVER` trên HUD, kích hoạt đủ 4 nút cheat M3.1 (`NEXT STAGE`, `WIN STAGE`, `FAIL RUN`, `SET OBJ`), hỗ trợ nạp cả Replay JSON lẫn Snapshot JSON.
  - Thêm 22 unit tests thuần Node tại `tests/objectives.test.ts` (12 tests) và `tests/runController.test.ts` (10 tests) — tổng 91/91 tests pass.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp 6 loại mục tiêu & 4 nút Debug Cheat M3.1 (`NEXT STAGE`, `WIN STAGE`, `FAIL RUN`, `SET OBJ`) trên PC & iPhone Safari qua `npm run dev:lan`, sau đó duyệt merge PR `feat/m3-1-objectives-run` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M3.2 — Hệ Thống 6 Thẻ Buff / Relic & Màn Hình Chọn Thẻ Kiểu Balatro`
- **Nhánh dự kiến**: `feat/m3-2-buffs-relics` (tự động merge PR `M3.1` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M3.2`)
