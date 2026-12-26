# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.4 — Juicy Audio & VFX Overdrive (Âm Thanh Bùng Nổ & Hiệu Ứng Mãn Nhãn)` (Hoàn thành trên nhánh `feat/m4-4-juicy-audio-vfx`, chờ test trực tiếp âm thanh bùng nổ không rè & hiệu ứng neon/sóng xung kích/Combo Aura 60fps trên iPhone qua LAN rồi merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m4-4-juicy-audio-vfx`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (162/162 pass — 21 files), `npm run build` (pass — 0 lỗi, strip 100% mã debug khỏi bản Production)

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
- [x] `M4.2` *(đã merge PR #12 vào `main`)*: `src/render/crtFilter.ts` (custom GLSL ES 3.00 CRT Shader, 0 GPU pass khi tắt, đồng bộ 2 chiều Settings & Debug Overlay), `src/render/fxModel.ts` + `src/render/fxPool.ts` (Zero-GC Object Pool 160 hạt màu ô, 64 white cell flash 50ms, 16 spring popups EN/VI, screen shake giảm chấn nối 6 Domain Events), telemetry `FX` trên Debug Overlay & `tests/crtFx.test.ts`.
- [x] `M4.2b` *(đã merge PR #13 vào `main`)*: `src/render/brickPhysics.ts` (Zero-GC spring physics: quán tính nghiêng kéo, bóng đổ độ cao, ép dẹt/nảy gạch, nhún bàn cờ theo trọng lượng mảnh 1 ô -> 3×3, sóng đẩy gạch hàng xóm & Hit-Stop 36–45ms), tích hợp vào `dragController.ts`, `boardView.ts`, `app.ts` & `tests/brickPhysics.test.ts`.
- [x] `M4.3` *(đã merge PR #14 vào `main`)*: `src/audio/synthEngine.ts`, `src/audio/sfx.ts`, `src/audio/bgm.ts`, `src/platform/haptics.ts` + 10 unit tests (`tests/audio.test.ts`, `tests/haptics.test.ts`).
- [x] `M4.4` *(nhánh `feat/m4-4-juicy-audio-vfx` — bổ sung vào `docs/ROADMAP.md` ngay trước `M5.1`)*:
  - Nâng cấp Âm Thanh Bùng Nổ (`src/audio/`, giữ `src/core/` & `src/render/app.ts` sạch hoàn toàn 0 diff):
    - `src/audio/synthEngine.ts` (298 dòng): tăng polyphony SFX lên `24`, siết bộ nén `DynamicsCompressorNode` (`-13dB / ratio 6`) chống rè loa iPhone, tinh chỉnh cân bằng `BGM_BUS_GAIN` (`0.26` vs `SFX 0.85`).
    - `src/audio/sfxRecipes.ts` (262 dòng) & `src/audio/sfx.ts` (291 dòng): thêm lực đập trầm (`subPunch`), hợp âm đệm nhiều lớp & chuỗi lấp lánh (`shimmer`) bung mạnh dần ở Double / Triple / Quad / All Clear & chuỗi Combo cao; tiếng đặt gạch đầm tay kèm sub-thump mảnh lớn + tiếng gõ sắc nét; tiếng nổ Bom 3×3 & vỡ gạch Lõi cực lực kèm mảnh vỡ lách tách.
    - `src/audio/bgm.ts` (277 dòng): nâng cấp đủ 5 chủ đề BGM thêm nhịp trống retro Kick/Hi-Hat êm & hòa âm đệm ấm áp nhưng vẫn nhẹ nhàng không lấn SFX.
  - Nâng cấp Hiệu Ứng Hình Ảnh GPU PixiJS Zero-GC 60fps (`src/render/`):
    - `src/render/fxOverdriveModel.ts` (265 dòng) & `src/render/fxOverdriveLayer.ts` (238 dòng): dải sáng neon lõi trắng quét dọc/ngang qua hàng-cột vừa ăn, vòng sóng xung kích đồng tâm bung ra từ nổ lớn / phá Lõi / Bom 3×3 / Qua Màn, tâm lóe ngôi sao điện ảnh cho Bom 3×3 & All Clear.
    - `src/render/fxModel.ts` (296 dòng) & `src/render/fxPool.ts` (277 dòng): nâng bể chứa cố định lên `220` hạt, bổ sung tia lửa dài bay theo hướng lực (`SHAPE_STREAK`), sắc nét & rực rỡ hơn theo đúng màu từng ô gạch.
    - `src/render/boardGlowView.ts` (207 dòng) & `src/render/boardView.ts` (295 dòng): hào quang viền bàn cờ `Combo Hype Aura` 2 lớp sáng rực dần & đổi màu theo chuỗi Combo (`x2 -> x3 -> x4+`), cùng 8+8 dải khung sáng neon làm nổi bật rõ hàng/cột sắp ăn (và ô giao chữ thập) khi đang kéo gạch.
  - Cập nhật `docs/ROADMAP.md`, `docs/ARCHITECTURE_MAP.md` & bổ sung 6 unit tests xác định mới (`tests/audio.test.ts` 7 tests + `tests/vfxOverdrive.test.ts` 5 tests) — tổng **162/162 tests pass** (21 files), mọi file `.ts` ≤ 298 dòng.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp trên PC & Safari iPhone qua `npm run dev:lan`: nghe lực đập trầm/hợp âm/shimmer khi ăn Double–All Clear & Combo cao, tiếng Bom 3×3 & vỡ Lõi lách tách không rè, nhạc BGM 5 chủ đề có nhịp trống êm, ngắm dải sáng neon/sóng xung kích/tâm lóe Bom/Combo Hype Aura/hàng sắp ăn ở 60fps, sau đó duyệt merge PR `feat/m4-4-juicy-audio-vfx` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M5.1 — Tích Hợp Capacitor iOS, Taptic Haptics, App Icon & Splash Screen` (`docs/ROADMAP.md` Mục `M5.1`)
- **Nhánh dự kiến**: `feat/m5-1-capacitor-ios` (tự động merge PR `M4.4` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau M5.1**: `M5.2 — GitHub Actions macOS Build Pipeline & TestFlight Readiness` (`feat/m5-2-ios-ci-release`)
