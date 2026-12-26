# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.6 — Đại Tu Kho Thẻ Thưởng Cuối Màn (4 Thẻ Lưới 2×2) + Màn Xem Mục Tiêu Đầu Màn Chờ Bấm Bắt Đầu` (Hoàn thành trên nhánh `feat/m4-6-reward-cards-pacts`, chờ user test trực tiếp trên PC/iPhone LAN và duyệt merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m4-6-reward-cards-pacts`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (177/177 pass — 23 files), `npm run build` (pass — 0 lỗi, strip 100% mã debug khỏi bản Production)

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
- [x] `M4.5` *(đã merge PR #16 vào `main`)*: `src/core/difficulty.ts`, `src/core/objectiveCatalog.ts`, `src/core/objectives.ts` (2 chế độ `NORMAL / HARD`, Boss mỗi 3 màn, 10 loại mục tiêu xoay vòng vô tận, gạch cản đầu màn, kỷ lục `BEST SCORE` & `BEST STAGE` riêng theo chế độ) + `tests/difficulty.test.ts`.
- [x] `M4.6` *(nhánh `feat/m4-6-reward-cards-pacts`)*:
  - **Kho 18 thẻ thưởng 4 nhóm 100% xác định theo `seed`** (`src/shared/rewardTypes.ts`, `src/shared/rewardI18n.ts`, `src/core/rewardCatalog.ts`, `src/core/rewardEngine.ts`, `src/core/boardBuffs.ts`, `src/core/stageFlowHelper.ts`, `src/core/buffs.ts`):
    1. **8 Relic vĩnh viễn**: 6 thẻ cũ + **`AEGIS SHIELD` (`Khiên Cứu Nguy`)** tự động cứu bàn `NO_VALID_MOVES` bằng nổ 3×3 tại cụm dày nhất + đổi khay & **`POCKET MAGNET` (`Nam Châm Nhỏ`)** tăng tỉ lệ ra mảnh 1–3 ô (`+35%/cấp`).
    2. **4 Next-Stage Boosts**: `TARGET HACK` (-20% chỉ tiêu), `GOLD RAIN` (4 ô Vàng +250đ/ô), `TACTICAL KIT` (+2 Đổi Khay & +1 Bom dùng được ngay kể cả chưa có Relic), `BOARD SWEEP` (0 gạch cản +25% điểm & +1 Đổi Khay).
    3. **2 Mystery `?` cards**: `MYSTERY BOX` & `WILD PRISM` bốc 7 kết quả có ích xác định theo `seed` kèm thông báo mở thưởng rõ ràng song ngữ `EN / VI`.
    4. **4 Cursed Pacts (`+ LỢI / - GIÁ`)**: `GLASS CANNON`, `TITAN FORGE`, `ZERO GRACE`, `CURSED GOLD`.
  - **Giao diện chọn thưởng 4 thẻ lưới 2×2** (`src/ui/buffPickerOverlay.ts` & `.css`): hiển thị sắc nét 4 góc 4 nhóm thẻ trên màn dọc iPhone (phím `[1]..[4]` + tap + `SKIP`, tách rõ khối `+ LỢI` xanh và `- GIÁ` đỏ cho Pact, song ngữ `EN / VI`).
  - **Màn Xem Mục Tiêu Đầu Màn chờ bấm Bắt Đầu** (`src/ui/stageIntroModel.ts`, `src/ui/stageIntroOverlay.ts`, `src/ui/overlays.ts` & `.css`): bỏ hoàn toàn auto-close `1.35s`, hiển thị Số Màn / Boss / Độ Khó / Chủ đề / Luật hoàn thành 10 mục tiêu / số Lõi-Vàng-Gạch Cản-Khiên / kết quả mở Hộp Bí Ẩn `?` & chip Boost/Pact đang bật, giữ đồng hồ & bàn cờ tạm dừng cho tới khi người chơi bấm **`START STAGE / BẮT ĐẦU`** (hoặc chạm / `Space` / `Enter`).
  - Nối đầy đủ `src/core/scoring.ts`, `src/core/objectiveCatalog.ts`, `src/core/spawner.ts`, `src/core/difficulty.ts`, `src/core/runSnapshot.ts`, `src/core/runController.ts`, `src/render/skillBarView.ts`, `src/render/app.ts`, `src/audio/sfx.ts`, `src/debug/debugOverlay.ts` & `src/debug/debugBridge.ts` (Debug Overlay cấp nhanh đủ 16 Relic/Boost/Pact). Mọi file `.ts` chỉnh sửa/tạo mới đều **≤ 300 dòng**.
  - Bổ sung `tests/rewards.test.ts` (8 tests mới) — tổng **177/177 tests pass** (23 files).

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp `M4.6` trên PC & Safari iPhone qua `npm run dev:lan`: kiểm tra màn Xem Mục Tiêu đầu màn đứng chờ bấm **`START STAGE / BẮT ĐẦU`** (đồng hồ không chạy, bàn cờ khóa), qua màn (hoặc Debug `WIN STAGE`) xem lưới **4 thẻ 2×2** song ngữ `EN / VI` (thử chọn Mystery `?`, Next-Stage Boost `TACTICAL KIT` và Pact `+ LỢI / - GIÁ`), sau đó merge PR `feat/m4-6-reward-cards-pacts` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M5.1 — Tích Hợp Capacitor iOS, Taptic Haptics, App Icon & Splash Screen` (`docs/ROADMAP.md` Mục `M5.1`)
- **Nhánh dự kiến**: `feat/m5-1-capacitor-ios` (tự động merge PR `M4.6` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau M5.1**: `M5.2 — GitHub Actions macOS Build Pipeline & TestFlight Readiness`
