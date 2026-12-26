# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.2 — CRT GLSL Shader & Balatro Juice FX Pool` (Hoàn thành trên nhánh `feat/m4-2-crt-fx-pool`, chờ test trực tiếp hiệu ứng CRT shader, hạt vỡ màu ô, popups EN/VI, rung màn hình & telemetry `FX` 60fps trên iPhone Safari và merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m4-2-crt-fx-pool`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (139/139 pass — 17 files), `npm run build` (pass — xác nhận strip 100% mã debug khỏi bản Production)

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
- [x] `M3.3` *(đã merge PR #9 vào `main`)*: `src/platform/storage.ts`, `src/ui/hudModel.ts`, `src/ui/hudView.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css` + 13 unit tests mới (`tests/storage.test.ts`, `tests/hudFlow.test.ts`).
- [x] `M4.1` *(đã merge PR #10 vào `main`)*: `src/themes/themeRegistry.ts` (5 chủ đề Retro CRT + xoay vòng deterministic không trùng màn trước), `src/themes/tileTextures.ts` (5 kiểu họa tiết gạch + `TileAtlasCache` LRU), `src/render/backgroundArt.ts`, `src/render/backgroundView.ts`, đồng bộ màu HUD/SkillBar/Stage Intro & Debug Cheat `THEME` + `tests/themes.test.ts`.
- [x] `M4.1b` *(đã merge PR #11 vào `main`)*: `src/shared/i18n.ts` song ngữ `EN / VI` toàn bộ UI, lưu bền vững `language` trong `src/platform/storage.ts`, nút `LANGUAGE: EN / VI` trong Pause/Settings, tối ưu dấu tiếng Việt trên Safari iPhone & PixiJS + `tests/i18n.test.ts`.
- [x] `M4.2` *(nhánh `feat/m4-2-crt-fx-pool`)*:
  - Xây `src/render/crtFilter.ts`: custom GLSL ES 3.00 CRT Shader cho PixiJS v8 (scanlines mảnh theo pixel logic, vignette bo tối mượt không bẻ cong chạm, chromatic aberration flash theo biên độ combo/nổ lớn); khi `crtEnabled = false` gỡ hẳn `root.filters = null` & `filterArea = undefined` (0 chi phí GPU), đồng bộ 2 chiều giữa Pause/Settings & Debug Overlay (`CRT: ON/OFF`).
  - Xây `src/render/fxModel.ts` (100% Pure TS Zero-GC) + `src/render/fxPool.ts` (PixiJS v8 View): Object Pool khởi tạo sẵn (160 hạt pixel vỡ gạch theo đúng màu từng ô gồm `CORE`/`GOLD`, 64 cell flash trắng 50ms + board flash, 16 floating score/combo popups nảy lò xo song ngữ `EN / VI` tự tách tầng, screen shake giảm chấn theo số hàng ăn / nổ Bomb 3×3 / All Clear), nối qua 6 Domain Events trên `EventBus` (`PIECE_PLACED`, `LINES_CLEARED`, `COMBO_HIT`, `CORE_BROKEN`, `BOMB_DETONATED`, `STAGE_CLEARED`) — giữ `src/core/` sạch hoàn toàn (0 diff).
  - Báo cáo số hạt FX đang active (`FX`) trực tiếp vào Debug Overlay telemetry (`FPS | FX | MEM`) và bật nút `CRT: ON/OFF` trong Debug Overlay.
  - Cập nhật `docs/ARCHITECTURE_MAP.md` & bổ sung 9 unit tests xác định tại `tests/crtFx.test.ts` — tổng **139/139 tests pass** (17 files), mọi file đều ≤ 299 dòng.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp hiệu ứng CRT GLSL Shader (bật/tắt từ Settings & Debug Overlay), hạt vỡ màu ô, white clear flash 50ms, floating popups EN/VI nảy lò xo, rung màn hình & chỉ số `FPS / FX` 60fps trên iPhone Safari qua `npm run dev:lan`, sau đó duyệt merge PR `feat/m4-2-crt-fx-pool` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M4.2b — Tactile Brick Physics & Weight (Quán Tính Kéo, Đầm Tay, Sóng Va Chạm & Hit-Stop)` (`docs/ROADMAP.md` Mục `M4.2b`)
- **Nhánh dự kiến**: `feat/m4-2b-tactile-physics` (tự động merge PR #12 `M4.2` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau M4.2b**: `M4.3 — 100% Procedural Web Audio Synth (SFX + BGM Đổi Theo Chủ Đề) & Haptics` (`feat/m4-3-audio-haptics`)
