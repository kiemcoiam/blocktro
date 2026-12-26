# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `Light / Dark Theme Mode — Chế Độ Giao Diện Sáng Retro Poster & Tối CRT Neon Đổi Tức Thì` (Hoàn thành trên nhánh `feat/light-theme`, đã merge PR #18 `feat/ui-polish` vào `main`, chờ user test trực tiếp trên PC/iPhone LAN và duyệt merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/light-theme`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (187/187 pass — 25 files), `npm run build` (pass — 0 lỗi, strip 100% mã debug khỏi bản Production)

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
- [x] `M4.6` *(đã merge PR #17 vào `main`)*:
  - **Kho 18 thẻ thưởng 4 nhóm 100% xác định theo `seed`** (`src/shared/rewardTypes.ts`, `src/shared/rewardI18n.ts`, `src/core/rewardCatalog.ts`, `src/core/rewardEngine.ts`, `src/core/boardBuffs.ts`, `src/core/stageFlowHelper.ts`, `src/core/buffs.ts`).
  - **Giao diện chọn thưởng 4 thẻ lưới 2×2** (`src/ui/buffPickerOverlay.ts` & `.css`) + **Màn Xem Mục Tiêu Đầu Màn chờ bấm Bắt Đầu** (`src/ui/stageIntroModel.ts`, `src/ui/stageIntroOverlay.ts`) + `tests/rewards.test.ts` (8 tests).
- [x] `UI Polish` *(đã merge PR #18 vào `main`)*:
  - **Đại tu Header HUD gọn sạch & Điểm Tổng làm tâm điểm** (`src/render/layout.ts`, `src/ui/hudView.ts`, `src/render/skillBarView.ts`): bỏ hẳn nút âm thanh `[VOL]` nhỏ xíu ở header, giữ duy nhất 1 nút `II` gọn góc trên-phải, hiển thị **Điểm Tổng cỡ lớn (`28px bold`)** ngay giữa header với hiệu ứng đếm số trượt + nảy đàn hồi + vòng sáng halo, và dành toàn bộ chiều ngang đáy HUD cho huy hiệu Relic.
  - **Hiệu ứng ăn điểm 5 bậc & 32 cầu điểm Zero-GC bay vào Điểm Tổng** (`src/render/scoreFxModel.ts`, `src/render/fxModel.ts`, `src/render/fxPool.ts`, `src/audio/sfx.ts`): mọi pha ghi điểm (đặt gạch, ăn 1–4+ hàng, combo, bom, thưởng qua màn) phát `SCORE_GAINED`, hiện popup tăng cấp 5 bậc và phóng các quả cầu sáng cong lên nhảy thẳng vào số Điểm Tổng kèm tia sáng & tiếng ting tăng tông kiểu Balatro.
  - **Cơ chế độ khó ngẫu nhiên theo vòng** (`src/core/difficulty.ts`, `src/core/objectiveCatalog.ts`, `src/core/runController.ts`, `src/ui/stageIntroOverlay.ts`): Màn 1–2 êm ái, Màn 3+ bốc ngẫu nhiên xác định theo `seed` giữa 3 mức **`CHILL / NHẸ NHÀNG`**, **`STANDARD / CÂN BẰNG`**, **`SPICY / GAY CẤN`** (có pill màu trên màn Xem Mục Tiêu & thưởng Điểm Tổng lớn hơn cho màn khó).
  - **Khen ngợi nước đi thông minh + Giọng Người Khen AI Song Ngữ (`EN / VI`)** (`src/audio/voiceAnnouncer.ts`, `public/audio/voice/{en,vi}/*.mp3`, `scripts/gen_voice_gemini.py`, `src/platform/storage.ts`, `src/ui/overlays.ts`): 16 clip giọng AI Neural hậu kỳ FFmpeg siêu nhẹ chạy offline 0ms trễ qua Web Audio API (có sẵn script 1 lệnh nâng lên Google AI Studio `gemini-2.5-flash-preview-tts` khi có `GEMINI_API_KEY`, fallback Web Speech API & công tắc `AI VOICE PRAISE / GIỌNG KHEN AI` trong Cài đặt).
  - Bổ sung `tests/scorePolish.test.ts` (5 tests mới).
- [x] `Light / Dark Theme Mode` *(nhánh `feat/light-theme`)*:
  - **5 bảng màu Sáng Retro Poster / Máy cầm tay ban ngày** (`src/themes/lightThemes.ts`, `src/themes/themeRegistry.ts`, `src/themes/tileTextures.ts`): đủ 5 chủ đề `DEEP_SPACE`, `SOLAR_DESERT`, `ABYSSAL_SEA`, `MIDNIGHT_SKY`, `ALIEN_PLANET` nền kem ấm/pastel dịu mắt (không `#FFFFFF`), bàn cờ đá sáng rõ rãnh ô, gạch 3D mực đậm tương phản cao; giữ nguyên 100% chế độ `DARK` mặc định & cache LRU theo `(themeId, mode)`.
  - **Tối ưu VFX, Cầu Điểm & CRT cho nền sáng** (`src/render/crtFilter.ts`, `src/render/backgroundArt.ts`, `src/render/backgroundView.ts`, `src/render/boardView.ts`, `src/render/boardGlowView.ts`, `src/render/trayView.ts`, `src/render/fxModel.ts`, `src/render/scoreFxModel.ts`, `src/render/fxOverdriveModel.ts`, `src/render/fxOverdriveLayer.ts`, `src/render/fxPool.ts`, `src/ui/hudView.ts`, `src/render/skillBarView.ts`): tự động bỏ sọc scanline đen (`scanlineAlpha = 0`) & dịu vignette ở `LIGHT`, chuyển các lớp ăn hàng/hào quang/cầu điểm từ `'add'` sang `'normal'` với màu mực bão hòa & viền sticker kem cho popup chữ.
  - **Công tắc đổi tức thì & lưu bền vững** (`src/platform/storage.ts`, `src/shared/i18nCatalog.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css`, `src/ui/buffPickerOverlay.css`, `src/styles/main.css`, `src/render/app.ts`): thêm `themeMode: 'dark' | 'light'` (tương thích ngược save cũ), công tắc **`THEME MODE: DARK / LIGHT`** (`GIAO DIỆN: TỐI / SÁNG`) ngay trong Pause / Settings, đồng bộ tức thì PixiJS + DOM `html.theme-light` + `<meta name="theme-color">`.
  - Bổ sung `tests/lightTheme.test.ts` (5 tests mới) — tổng **187/187 tests pass** (25 files), `src/core/` không sửa 1 dòng nào, 100% file `.ts` ≤ 300 dòng.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp `feat/light-theme` trên PC & Safari iPhone qua `npm run dev:lan`: kiểm tra công tắc `THEME MODE: DARK / LIGHT` đổi tức thì ở Title & trong ván, kiểm tra 5 chủ đề sáng + VFX ăn hàng/cầu điểm/popup/2×2 cards & xác nhận `DARK` giữ nguyên 100%, sau đó merge PR `feat/light-theme` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M5.1 — Tích Hợp Capacitor iOS, Taptic Haptics, App Icon & Splash Screen` (`docs/ROADMAP.md` Mục `M5.1`)
- **Nhánh dự kiến**: `feat/m5-1-capacitor-ios` (tự động merge PR `feat/light-theme` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau M5.1**: `M5.2 — GitHub Actions macOS Build Pipeline & TestFlight Readiness`
