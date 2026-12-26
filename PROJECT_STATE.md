# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M3.3 — Full Portrait HUD, Persistence (Best Score) & Game Over / Stage Flow` (Hoàn thành trên nhánh `feat/m3-3-hud-flow`, chờ test trực tiếp Title / Stage Intro / Portrait HUD / Pause & Settings / Run Over + lưu Best Score bền vững trên PC/iPhone & merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m3-3-hud-flow`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (119/119 pass — 14 files), `npm run build` (pass — xác nhận strip 100% mã debug khỏi bản Production)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*: Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5`, CI & khung Portrait Retro CRT đầu tiên (`tests/layout.test.ts`).
- [x] `M1.2` *(đã merge PR #2 vào `main`)*: `src/shared/types.ts`, `src/shared/eventBus.ts`, `src/core/rng.ts`, `src/core/pieces.ts`, `src/core/board.ts` + 4 bộ unit tests.
- [x] `M1.3` *(đã merge PR #3 vào `main`)*: `src/core/spawner.ts` & `src/core/scoring.ts` + simulation 500 ván Smart vs Naive (`tests/spawner.test.ts`, `tests/scoring.test.ts`).
- [x] `M2.1` *(đã merge PR #4 vào `main`)*: `src/render/layout.ts`, `src/themes/tileTextures.ts` (1 `RenderTexture` Atlas 10 ô), `src/render/boardView.ts`, `src/render/trayView.ts`.
- [x] `M2.2` *(đã merge PR #5 vào `main`)*: `src/render/dragMath.ts` (`TOUCH_OFFSET_Y = 115`, snap từ tính) & `src/render/dragController.ts` + `tests/dragMath.test.ts`.
- [x] `M2.3` *(đã merge PR #6 vào `main`)*: `src/debug/replayRecorder.ts`, `src/debug/debugOverlay.ts`, `src/debug/debugOverlay.css` + `tests/replayRecorder.test.ts`.
- [x] `M3.1` *(đã merge PR #7 vào `main`)*: `src/core/objectives.ts` (6 mục tiêu màn), `src/core/runController.ts`, `src/core/runSnapshot.ts`, HUD tiến độ/đồng hồ & 4 nút cheat M3.1 + 22 unit tests.
- [x] `M3.2` *(đã merge PR #8 vào `main`)*: `src/core/buffs.ts` (6 Thẻ Buff / Relic kiểu Balatro), `src/ui/buffPickerOverlay.ts`, `src/render/skillBarView.ts`, `src/render/bombController.ts`, `src/debug/debugBridge.ts` + 15 unit tests mới (`tests/buffs.test.ts` + `tests/runController.test.ts`).
- [x] `M3.3` *(nhánh `feat/m3-3-hud-flow`)*:
  - Xây `src/platform/storage.ts` (281 dòng): lưu bền vững `bestScore` & settings (`crtEnabled`/`sfxMuted`/`bgmMuted`), tầng `StorageAdapter` chuẩn cho `@capacitor/preferences` với tự động dò native plugin -> fallback an toàn `localStorage` (chống lỗi Safari Private Mode/quota) -> fallback memory, kèm cache RAM Zero-GC cho gameplay.
  - Xây `src/ui/hudModel.ts` (222 dòng, 100% Pure TS): tính tỉ lệ thanh tiến độ/đếm ngược 6 mục tiêu, cảnh báo khẩn cấp, `NEW BEST!`, guard kéo-thả & timer theo màn hình UI, `formatMoveHint`, `resolveRunSeed`, `buildStageIntroModel`, `buildRunOverModel`.
  - Xây `src/ui/hudView.ts` (PixiJS v8 Zero-GC): Portrait HUD hoàn chỉnh trong `hudRect` gồm huy hiệu `STAGE N` (5× tap Debug), `SCR`/`TOT`/`BEST` (sáng vàng khi phá kỷ lục), Objective Progress Bar + Countdown Timer Bar nhấp nháy khi `< 10s`, nút `[VOL/MUTE]` & `[II]` Pause/Settings; căn chỉnh `src/render/skillBarView.ts` xếp huy hiệu Buff căn trái không chồng nút.
  - Xây `src/ui/overlays.ts` & `src/ui/overlays.css` (English only, ẩn hoàn toàn khi đang chơi): Title / Start Run (`PLAY`, `BEST SCORE`, ô `SEED` tùy chọn, `SETTINGS`), Stage Intro Banner (~1.35s / chạm bỏ qua ngay), Pause/Settings modal (`CRT SCANLINES` tác động ngay lớp scanlines + `SFX AUDIO` / `BGM MUSIC` lưu bền vững, `RESUME`, `RESTART RUN`, `TITLE SCREEN`) & Run Over summary modal (`FINAL`, `STAGE`, `BEST`, huy hiệu `NEW BEST!`, nút `NEW RUN` 1 chạm).
  - Tinh gọn `src/render/app.ts` xuống <= 290 dòng, quản lý sạch luồng `TITLE -> Stage Intro -> PLAYING -> PAUSED / BUFF_PICKER / RUN_OVER` và tương thích hoàn toàn với Debug Overlay.
  - Thêm 13 unit tests mới (`tests/storage.test.ts` 6 tests + `tests/hudFlow.test.ts` 7 tests) — tổng **119/119 tests pass** (14 files), tất cả file M3.3 đều <= 300 dòng.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp luồng Title -> Stage Intro -> Portrait HUD (Progress Bar & Countdown Timer) -> Pause/Settings (`CRT`/`SFX`/`BGM`) -> Buff Picker -> Run Over (`NEW BEST!`, `NEW RUN`) và reload giữ `BEST` Score trên PC & iPhone Safari qua `npm run dev:lan`, sau đó duyệt merge PR `feat/m3-3-hud-flow` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M4.1 — 5 Chủ Đề Hình Ảnh (Background + Palette + Tile Textures Đổi Mỗi Màn)`
- **Nhánh dự kiến**: `feat/m4-1-themes-backgrounds` (tự động merge PR `M3.3` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M4.1`) & `docs/GAME_DESIGN.md` (Mục 6)
