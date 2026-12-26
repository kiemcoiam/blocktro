# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.3 — 100% Procedural Web Audio Synth (SFX + BGM Đổi Theo Chủ Đề) & Haptics` (Hoàn thành trên nhánh `feat/m4-3-audio-haptics`, chờ test trực tiếp âm thanh mở khóa Safari iPhone, độ trầm theo kích thước mảnh, combo lên tông kiểu Balatro, BGM 5 chủ đề & nút tắt/mở SFX/BGM/VOL rồi merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m4-3-audio-haptics`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (156/156 pass — 20 files), `npm run build` (pass — xác nhận strip 100% mã debug khỏi bản Production)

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
- [x] `M4.3` *(nhánh `feat/m4-3-audio-haptics`)*:
  - Xây hệ thống âm thanh tổng hợp 100% Web Audio API (0 file MP3/WAV, giữ `src/core/` sạch hoàn toàn 0 diff):
    - `src/audio/synthEngine.ts` (298 dòng): quản lý `AudioContext`/`webkitAudioContext`, mở khóa chuẩn trên chạm đầu tiên của Safari iPhone (`suspended`/`interrupted` + silent wake buffer), 2 bus độc lập `SFX`/`BGM` đi qua `masterGain` + `DynamicsCompressorNode` chống rè/clip, giới hạn polyphony SFX (16), 1 bộ đệm nhiễu dùng chung Zero-GC & tự fade-out + `suspend` êm khi ẩn tab/khóa màn hình.
    - `src/audio/sfx.ts` (281 dòng): hiệu ứng phản ứng qua `EventBus` & thao tác (`pickup`, `place` trầm dần theo trọng lượng mảnh 1–9 ô, `invalid`, `clear` lên tông theo chuỗi combo kiểu Balatro hòa âm theo thang âm chủ đề, `coreBreak`, `bombDetonate`, `stageClear`, `buffPick`, `runOver`, `reroll`, `goldSpawn`).
    - `src/audio/bgm.ts` (207 dòng): vòng nhạc nền retro 16 bước Zero-GC chạy theo lookahead `AudioContext.currentTime`, tự đổi thang âm/BPM/sóng âm lọc ấm theo đủ 5 chủ đề CRT (`DEEP_SPACE`, `SOLAR_DESERT`, `ABYSSAL_SEA`, `MIDNIGHT_SKY`, `ALIEN_PLANET`), tự hạ nhẹ âm lượng (ducking) trên màn Title/Pause/Buff/Run Over & dừng lịch nốt ngay khi tắt `BGM`.
  - Xây `src/platform/haptics.ts` (166 dòng): cầu nối rung iOS Taptic Engine sẵn sàng cho `@capacitor/haptics` (priority cooldown chống rung dội, tự no-op an toàn trên Windows/Web browser).
  - Tích hợp sạch vào `src/render/dragController.ts` (291 dòng) & `src/render/app.ts` (298 dòng), nối nút tắt/mở riêng `SFX`/`BGM` trong Pause/Settings và nút `[VOL/MUTE]` trên HUD; cập nhật `docs/ARCHITECTURE_MAP.md` & bổ sung 10 unit tests xác định (`tests/audio.test.ts`, `tests/haptics.test.ts`) — tổng **156/156 tests pass** (20 files).

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp âm thanh mở khóa trên Safari iPhone, tiếng đặt gạch theo trọng lượng, tiếng ăn hàng lên tông theo chuỗi combo, BGM tự đổi theo 5 chủ đề, tắt/bật riêng `SFX`/`BGM`/`[VOL/MUTE]` & tự tắt êm khi ẩn tab qua `npm run dev:lan`, sau đó duyệt merge PR `feat/m4-3-audio-haptics` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M5.1 — Tích Hợp Capacitor iOS, Taptic Haptics, App Icon & Splash Screen` (`docs/ROADMAP.md` Mục `M5.1`)
- **Nhánh dự kiến**: `feat/m5-1-capacitor-ios` (tự động merge PR `M4.3` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau M5.1**: `M5.2 — GitHub Actions macOS Build Pipeline & TestFlight Readiness` (`feat/m5-2-ios-ci-release`)
