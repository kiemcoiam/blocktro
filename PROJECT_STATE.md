# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M4.1b — Song Ngữ EN / VI (i18n Toggle trong Settings)` (Hoàn thành trên nhánh `feat/i18n-en-vi`, chờ test trực tiếp chuyển đổi `EN / VI` & dấu tiếng Việt trên PC/iPhone Safari và merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/i18n-en-vi`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (130/130 pass — 16 files), `npm run build` (pass — xác nhận strip 100% mã debug khỏi bản Production)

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
- [x] `M4.1b` *(nhánh `feat/i18n-en-vi`)*:
  - Xây `src/shared/i18n.ts` (270 dòng, 100% Pure TS, Zero-GC): từ điển & formatter đóng băng song ngữ `en` (English) & `vi` (Tiếng Việt có dấu gọn, sắc nét) cho toàn bộ UI — Title Screen, Pause/Settings, Stage Intro Banner, Run Over, Portrait HUD (`SCR/TOT/BEST` -> `ĐIỂM/TỔNG/KỶ LỤC`, `VOL/MUTE` -> `LOA/TẮT`), 6 Mục Tiêu, 6 Thẻ Buff/Relic, 5 tên Chủ Đề, Skill Bar (`REROLL`/`ĐỔI KHAY`, `BOMB`/`BOM`, `CANCEL BOMB`/`HỦY BOM`) và `moveHint` — giữ `src/core/` sạch hoàn toàn (0 thay đổi).
  - Mở rộng `AppSettings` trong `src/platform/storage.ts` (287 dòng) thêm `language: 'en' | 'vi'` lưu bền vững, tương thích ngược an toàn với dữ liệu cũ chưa có key `language`.
  - Thêm nút **`LANGUAGE: EN / VI`** (`NGÔN NGỮ: EN / VI`) trong Pause/Settings modal (`src/ui/overlays.ts` 265 dòng) đổi ngôn ngữ tức thì trên `HudView`, `SkillBarView`, `BuffPickerOverlay`, `Overlays` và `<html lang>`.
  - Nâng cấp font stack (`ui-monospace, "SF Mono", Menlo, Consolas, ...` trước `"Courier New"`), bổ sung `padding: 4` trong PixiJS `TextStyle` & `fitWidth()` cho badge/nút để dấu tiếng Việt hiển thị sắc nét, không nhảy font và không cắt dấu trên iPhone Safari & PixiJS; rút gọn `src/render/app.ts` về 294 dòng (mọi file đều ≤ 294 dòng).
  - Cập nhật `AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md` & thêm 5 bộ unit tests tại `tests/i18n.test.ts` — tổng **130/130 tests pass** (16 files).

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp nút `LANGUAGE: EN / VI` (Title, Pause/Settings, Stage Intro, Portrait HUD, 6 Mục Tiêu, 6 Thẻ Buff, 5 Chủ Đề, Skill Bar, `moveHint`, reload giữ ngôn ngữ & soi dấu tiếng Việt trên iPhone Safari) qua `npm run dev:lan`, sau đó duyệt merge PR `feat/i18n-en-vi` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M4.2 — CRT GLSL Shader & Balatro Juice FX Pool` (`docs/ROADMAP.md` Mục `M4.2` & `docs/GAME_DESIGN.md` Mục 6)
- **Nhánh dự kiến**: `feat/m4-2-crt-fx-pool` (tự động merge PR `M4.1b` vào `main` trước nếu đang mở, rồi tách từ `main`)
