# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-26
- **Giai đoạn hiện tại**: `M3.2 — Hệ Thống 6 Thẻ Buff / Relic & Màn Hình Chọn Thẻ Kiểu Balatro` (Hoàn thành trên nhánh `feat/m3-2-buffs-relics`, chờ test trực tiếp 6 thẻ Buff + Card Picker + nút REROLL/BOMB trên PC/iPhone & merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m3-2-buffs-relics`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (106/106 pass — 12 files), `npm run build` (pass — xác nhận strip 100% mã debug khỏi bản Production)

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
- [x] `M3.2` *(nhánh `feat/m3-2-buffs-relics`)*:
  - Xây `src/core/buffs.ts` (100% Pure TS, 249 dòng): đủ 6 Thẻ Buff / Relic kiểu Balatro (`COMBO_AMPLIFIER` / Overdrive, `REROLL_TRAY` / Fresh Hand, `TIME_WARP` / Chrono Chip, `LINE_SHARPER` / Prism Edge, `SAFETY_BOMB` / Nova Blast, `GOLDEN_TOUCH` / Midas Circuit), `BuffManager` cộng dồn Lv.1–5, giới hạn 5 slot (Debug Cheat bypass), bốc 1/3 xác định theo `Rng`, nổ 3×3 `detonateBoardArea` & hóa vàng `gildRandomBoardCells`.
  - Tích hợp sạch vào `src/core/runController.ts`, `src/core/objectives.ts`, `src/core/scoring.ts`, `src/core/runSnapshot.ts`, `src/shared/types.ts`: thêm `pickBuff`, `useReroll`, `useBomb`, `debugGrantBuff`, Rescue Guard giữ ván khi còn Reroll/Bomb, 5 Domain Events (`BUFF_OFFERED`, `BUFF_ACQUIRED`, `REROLL_USED`, `BOMB_DETONATED`, `GOLD_TILES_SPAWNED`), và lưu/khôi phục `BuffSnapshot` bit-for-bit.
  - Xây `src/ui/buffPickerOverlay.ts` + `src/ui/buffPickerOverlay.css` (màn chọn 1 trong 3 thẻ kiểu Balatro giữa các màn với animation 3D lật thẻ + lắc nhẹ thuần GPU, phím `1/2/3`, nút `SKIP`), `src/render/skillBarView.ts` (huy hiệu Buff đang giữ + nút `REROLL` / `BOMB` Zero-GC), `src/render/bombController.ts` + `BoardView.setBombPreview()` (ngắm & nổ 3×3 trực tiếp trên lưới 8×8).
  - Tách `src/debug/debugBridge.ts` (dynamic import dev-only, strip 100% ở Production) và nối nút Debug Cheat `BUFF` (`onGrantBuff`) trong `src/debug/debugOverlay.ts`.
  - Thêm 15 unit tests mới (`tests/buffs.test.ts` 9 tests + mở rộng `tests/runController.test.ts` lên 16 tests) — tổng **106/106 tests pass**.

## Đang Làm / Chờ Duyệt
- [ ] Test trực tiếp màn hình chọn 1 trong 3 thẻ Buff, huy hiệu Buff, nút kỹ năng `REROLL` / `BOMB` 3×3 và nút Debug Cheat `BUFF` trên PC & iPhone Safari qua `npm run dev:lan`, sau đó duyệt merge PR `feat/m3-2-buffs-relics` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M3.3 — Full Portrait HUD, Persistence (Best Score) & Game Over / Stage Flow`
- **Nhánh dự kiến**: `feat/m3-3-hud-flow` (tự động merge PR `M3.2` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M3.3`)
