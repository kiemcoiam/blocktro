# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.5 — Độ Khó Leo Thang (NORMAL / HARD), Boss Mỗi 3 Màn & 10 Loại Mục Tiêu Vô Tận` (Hoàn thành trên nhánh `feat/m4-5-difficulty-objectives`, chờ user test trực tiếp trên PC/iPhone LAN và duyệt merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m4-5-difficulty-objectives`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (169/169 pass — 22 files), `npm run build` (pass — 0 lỗi, strip 100% mã debug khỏi bản Production)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*: Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5`, CI & khung Portrait Retro CRT đầu tiên (`tests/layout.test.ts`).
- [x] `M1.2` *(đã merge PR #2 vào `main`)*: `src/shared/types.ts`, `src/shared/eventBus.ts`, `src/core/rng.ts`, `src/core/pieces.ts`, `src/core/board.ts` + 4 bộ unit tests.
- [x] `M1.3` *(đã merge PR #3 vào `main`)*: `src/core/spawner.ts` & `src/core/scoring.ts` + simulation 500 ván Smart vs Naive (`tests/spawner.test.ts`, `tests/scoring.test.ts`).
- [x] `M2.1` *(đã merge PR #4 vào `main`)*: `src/render/layout.ts`, `src/themes/tileTextures.ts` (1 `RenderTexture` Atlas 10 ô), `src/render/boardView.ts`, `src/render/trayView.ts`.
- [x] `M2.2` *(đã merge PR #5 vào `main`)*: `src/render/dragMath.ts` (`TOUCH_OFFSET_Y = 150`, snap từ tính) & `src/render/dragController.ts` + `tests/dragMath.test.ts`.
- [x] `M2.3` *(đã merge PR #6 vào `main`)*: `src/debug/replayRecorder.ts`, `src/debug/debugOverlay.ts`, `src/debug/debugOverlay.css` + `tests/replayRecorder.test.ts`.
- [x] `M3.1` *(đã merge PR #7 vào `main`)*: `src/core/objectives.ts`, `src/core/runController.ts`, `src/core/runSnapshot.ts`, HUD tiến độ/đồng hồ & 4 nút cheat M3.1 + 22 unit tests.
- [x] `M3.2` *(đã merge PR #8 vào `main`)*: `src/core/buffs.ts` (6 Thẻ Buff / Relic kiểu Balatro), `src/ui/buffPickerOverlay.ts`, `src/render/skillBarView.ts`, `src/render/bombController.ts`, `src/debug/debugBridge.ts` + 15 unit tests mới.
- [x] `M3.3` *(đã merge PR #9 vào `main`)*: `src/platform/storage.ts`, `src/ui/hudModel.ts`, `src/ui/hudView.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css` + 13 unit tests mới.
- [x] `M4.1` *(đã merge PR #10 vào `main`)*: `src/themes/themeRegistry.ts` (5 chủ đề Retro CRT), `src/themes/tileTextures.ts` (`TileAtlasCache` LRU), `src/render/backgroundArt.ts`, `src/render/backgroundView.ts` + `tests/themes.test.ts`.
- [x] `M4.1b` *(đã merge PR #11 vào `main`)*: `src/shared/i18n.ts` song ngữ `EN / VI` toàn bộ UI, lưu bền vững `language` trong `src/platform/storage.ts` + `tests/i18n.test.ts`.
- [x] `M4.2` *(đã merge PR #12 vào `main`)*: `src/render/crtFilter.ts` (GLSL ES 3.00 CRT Shader), `src/render/fxModel.ts` + `src/render/fxPool.ts` + `tests/crtFx.test.ts`.
- [x] `M4.2b` *(đã merge PR #13 vào `main`)*: `src/render/brickPhysics.ts` (quán tính kéo, bóng đổ độ cao, nhún bàn cờ, sóng đẩy gạch hàng xóm, Hit-Stop 36–45ms) + `tests/brickPhysics.test.ts`.
- [x] `M4.3` *(đã merge PR #14 vào `main`)*: `src/audio/synthEngine.ts`, `src/audio/sfx.ts`, `src/audio/bgm.ts`, `src/platform/haptics.ts` + 10 unit tests.
- [x] `M4.4` *(đã merge PR #15 vào `main`)*: `src/audio/sfxRecipes.ts`, nâng cấp SFX bùng nổ & 5 chủ đề BGM có nhịp trống êm, `src/render/fxOverdriveModel.ts`, `src/render/fxOverdriveLayer.ts`, `src/render/boardGlowView.ts` (dải sáng neon, sóng xung kích, tâm lóe Bom, `Combo Hype Aura`, 220 hạt tia lửa `SHAPE_STREAK`) + `tests/vfxOverdrive.test.ts`.
- [x] `M4.5` *(nhánh `feat/m4-5-difficulty-objectives` — tạm lùi `M5.1` Capacitor iOS xuống sau `M4.6` để tinh chỉnh gameplay trước)*:
  - `src/core/difficulty.ts` (194 dòng): 2 chế độ độ khó `NORMAL` / `HARD` (`HARD`: +25% chỉ tiêu điểm, chặt thời gian/lượt hơn, thưởng **×1.5 Stage Clear Bonus**), **Boss Stage mỗi 3 màn** (`BOSS_STAGE_INTERVAL = 3`), tự động siết `Smart Spawner` theo số màn & chế độ, sinh cụm gạch cản đầu màn công bằng (Màn 4+ Normal / Màn 2+ Hard, không chặn giữa 2×2), hạt giống Gạch Vàng & rơi gạch cản không auto-clear.
  - `src/core/objectiveCatalog.ts` (162 dòng) & `src/core/objectives.ts` (220 dòng): Mở rộng từ 6 -> **10 loại mục tiêu xoay vòng vô tận** (thêm `DOUBLE_TROUBLE` Đòn Kép, `GOLD_RUSH` Săn Gạch Vàng, `CROSS_BLITZ` Chữ Thập Ngang+Dọc, `SURVIVAL_WAVE` Áp Lực Sinh Tồn rơi gạch mỗi 2–3 lượt) + leo thang dốc hơn từ Màn 3+ & hỗ trợ `CHRONO CHIP` cho mọi mục tiêu giới hạn lượt.
  - `src/core/runController.ts` (296 dòng) & `src/core/runSnapshot.ts` (171 dòng): tích hợp đầy đủ `difficulty`, gạch cản đầu màn, `HAZARD_TILES_SPAWNED`, bom phá ô vàng cho `GOLD_RUSH`, tương thích ngược Snapshot JSON.
  - Chia nhỏ `src/shared/runTypes.ts` + `src/shared/i18nCatalog.ts` giữ mọi file `.ts` chỉnh sửa ≤ 298 dòng, đầy đủ song ngữ `EN / VI` cho cả 10 mục tiêu & `NORMAL / HARD`.
  - `src/platform/storage.ts` (242 dòng), `src/ui/hudModel.ts`, `src/ui/overlays.ts` (268 dòng), `src/ui/overlays.css`, `src/render/app.ts` (298 dòng), `src/debug/debugOverlay.ts`: lưu bền vững **`BEST SCORE` & `BEST STAGE`** riêng cho `NORMAL` và `HARD`, bộ chọn `NORMAL / HARD` ngay màn hình chính, huy hiệu `NEW BEST STAGE!` ở Run Over, và menu Debug Cheat đủ 10 mục tiêu.
  - Bổ sung `tests/difficulty.test.ts` (7 tests mới) & cập nhật tests liên quan — tổng **169/169 tests pass** (22 files).

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp `M4.5` trên PC & Safari iPhone qua `npm run dev:lan`: thử đổi `NORMAL / HARD` ở Title (xem `BEST SCORE` & `BEST STAGE` riêng), trải nghiệm 4 mục tiêu mới (`DOUBLE TROUBLE`, `GOLD RUSH`, `CROSS BLITZ`, `SURVIVAL WAVE` — có thể nhảy nhanh qua Debug Cheat `SET OBJ`), Boss mỗi 3 màn và gạch cản đầu màn cao, sau đó merge PR `feat/m4-5-difficulty-objectives` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M4.6 — Đại Tu Kho Thẻ Thưởng Cuối Màn (4 Thẻ Lưới 2×2: Relic, Bổ Trợ Màn Sau, Ngẫu Nhiên ? & Đánh Đổi Cursed) + Màn Xem Mục Tiêu Đầu Màn Chờ Bấm Bắt Đầu` (`docs/ROADMAP.md` Mục `M4.6`)
- **Nhánh dự kiến**: `feat/m4-6-reward-cards-pacts` (tự động merge PR `M4.5` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau M4.6**: `M5.1 — Tích Hợp Capacitor iOS, Taptic Haptics, App Icon & Splash Screen` -> `M5.2 — GitHub Actions macOS Build Pipeline & TestFlight Readiness`
