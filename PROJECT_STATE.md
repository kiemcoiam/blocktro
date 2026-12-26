# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.1 — 5 Chủ Đề Hình Ảnh (Background + Palette + Tile Textures Đổi Mỗi Màn)` (Hoàn thành trên nhánh `feat/m4-1-themes-backgrounds`, chờ test trực tiếp 5 chủ đề động + họa tiết gạch + Stage Intro + Debug `THEME` trên PC/iPhone & merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m4-1-themes-backgrounds`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (125/125 pass — 15 files), `npm run build` (pass — xác nhận strip 100% mã debug khỏi bản Production)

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
- [x] `M4.1` *(nhánh `feat/m4-1-themes-backgrounds`)*:
  - Xây `src/themes/themeRegistry.ts` (278 dòng, Pure TS): cấu hình đầy đủ 5 chủ đề Retro CRT (`DEEP_SPACE`, `SOLAR_DESERT`, `ABYSSAL_SEA`, `MIDNIGHT_SKY`, `ALIEN_PLANET`) với bảng màu CRT/UI độ tương phản cao, 5 kiểu họa tiết gạch (`crystal`, `carved_stone`, `coral_jade`, `astral_brass`, `plasma_circuit`), cấu hình nền động, gợi ý thang âm sẵn cho M4.3, và hàm xoay vòng deterministic `resolveStageTheme` / `selectStageTheme` (phủ đủ 5 chủ đề mỗi chu kỳ 5 màn, 0% trùng màn liền trước).
  - Nâng cấp `src/themes/tileTextures.ts` (270 dòng): vẽ procedural 5 phong cách gạch khác biệt vào 1 `RenderTexture` Atlas (10 ô -> 1–2 draw calls) + `TileAtlasCache` (cache tối đa 5 atlas ≈ 3.7MB VRAM ở 2×, LRU eviction & `destroy()` sạch chống rò rỉ) + đổi texture an toàn không tham chiếu treo cho `BoardView`, `TrayView`, `DragController`.
  - Xây `src/render/backgroundArt.ts` (231 dòng) & `src/render/backgroundView.ts` (215 dòng, PixiJS v8 Zero-GC): 5 cảnh nền Retro CRT đặc trưng (tinh vân sao, mặt trời chia vạch & cồn cát, đáy biển caustic & bọt sáng, trăng lưỡi liềm & sao băng, hành tinh vành đai 80s & bào tử plasma) với 32 hạt động cấp phát sẵn bằng `Float32Array` và hiệu ứng chuyển màn mượt.
  - Đồng bộ bảng màu chủ đề theo thời gian thực cho `HudView`, `SkillBarView`, và `Stage Intro Banner` (`hudModel.ts`, `overlays.ts`, `overlays.css`) mỗi khi qua màn trong `src/render/app.ts` (294 dòng).
  - Nối nút Debug Cheat `THEME` (cycle 5 chủ đề ngay lập tức + dropdown chọn trực tiếp + hiển thị `THM` trong telemetry) tại `src/debug/debugBridge.ts` & `src/debug/debugOverlay.ts`.
  - Thêm 6 unit tests chuyên sâu tại `tests/themes.test.ts` — tổng **125/125 tests pass** (15 files), mọi file đều ≤ 294 dòng.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp 5 chủ đề Retro CRT (Background động + 5 kiểu Texture gạch + HUD & Stage Intro Banner đổi màu mượt mỗi màn + nút Debug `THEME`) trên PC & iPhone Safari qua `npm run dev:lan`, sau đó duyệt merge PR `feat/m4-1-themes-backgrounds` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M4.1b — Tùy Chỉnh Ngôn Ngữ Tiếng Việt / English (i18n Toggle trong Settings)` *(trước `M4.2 — CRT GLSL Shader & Balatro Juice FX Pool`)*
- **Nhánh dự kiến**: `feat/i18n-en-vi` (tự động merge PR #10 `M4.1` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Sau đó**: `M4.2 — CRT GLSL Shader & Balatro Juice FX Pool` (`docs/ROADMAP.md` Mục `M4.2` & `docs/GAME_DESIGN.md` Mục 6)
