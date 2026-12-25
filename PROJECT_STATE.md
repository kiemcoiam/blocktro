# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M2.1 — PixiJS Board View, Tray 3 Mảnh & Responsive iPhone Layout` (Hoàn thành trên nhánh `feat/m2-1-board-tray-render`, chờ merge PR vào `main`)
- **Nhánh Git hiện tại**: `feat/m2-1-board-tray-render`
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (50/50 pass — 7 files), `npm run build` (pass — ~1.15s)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*:
  - Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5` & GitHub Actions CI.
  - Xây `src/render/layout.ts`, `src/render/app.ts`, `src/main.ts`, `index.html`, `src/styles/main.css` dựng khung Portrait Retro CRT PixiJS v8 Zero-GC đầu tiên + unit tests `tests/layout.test.ts`.
- [x] `M1.2` *(đã merge PR #2 vào `main`)*:
  - Xây `src/shared/types.ts`, `src/shared/eventBus.ts`, `src/core/rng.ts`, `src/core/pieces.ts`, `src/core/board.ts` + 4 bộ unit tests (`rng`, `eventBus`, `pieces`, `board`).
- [x] `M1.3` *(đã merge PR #3 vào `main`)*:
  - Xây `src/core/spawner.ts` (`PieceSpawner`, `spawnSmartTray`, `spawnNaiveTray`) và `src/core/scoring.ts` (`ScoreTracker`, combo multiplier, grace window, All Clear, Gold Tile, Stage Bonus) + simulation 500 ván Smart vs Naive (`tests/spawner.test.ts`, `tests/scoring.test.ts`).
- [x] `M2.1` *(nhánh `feat/m2-1-board-tray-render`)*:
  - Hoàn thiện `src/render/layout.ts` (lưới 8×8 sát 2 mép `12px`, `boardFrameRect`, `skillBarRect`, `traySlotRects`, `trayCellSize` bảo đảm mảnh 5 ô không tràn slot, và 4 hàm quy đổi tọa độ `boardCellToPoint`, `pointToBoardCell`, `findTraySlotAtPoint`, `computePieceOffsetInSlot`).
  - Xây `src/themes/tileTextures.ts`: sinh duy nhất 1 `RenderTexture` Atlas đóng gói 10 loại ô (`empty`, 6 màu neon `DEEP_SPACE`, `CELL_CORE`, `CELL_GOLD`, `highlight`) dùng chung 1 `TextureSource` cho 1–2 WebGL draw calls.
  - Xây `src/render/boardView.ts` (Sprite Pool Zero-GC `3×64` sprites: nền lưới, gạch, lớp Ghost/Line-Clear Preview sẵn cho `M2.2` + viền CRT pulse + nhịp sáng `CORE`/`GOLD`) và `src/render/trayView.ts` (Sprite Pool Zero-GC `3×9` sprites, pop-in spring nối tiếp, idle float nhẹ, hook `setSlotDragged`/`setSlotPlayable` sẵn cho `M2.2`).
  - Tích hợp vào `src/render/app.ts` kèm lắng nghe `window.visualViewport` cho Safari iPhone, bàn mẫu đủ 6 màu + `CORE` + `GOLD`, chạm HUD / bấm `Space` để chia lại 3 mảnh bằng `PieceSpawner` kiểm chứng trực quan.
  - Mở rộng `tests/layout.test.ts` lên 11 tests kiểm chứng mọi cỡ iPhone/Safari & hệ tọa độ.

## Đang Làm / Chờ Duyệt
- [ ] Test trực quan `M2.1` trên Windows & iPhone Safari qua LAN (`npm run dev:lan`) và duyệt merge PR `feat/m2-1-board-tray-render` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M2.2 — Touch Drag-and-Drop (+65px Offset), Ghost Preview & Line-Clear Highlight`
- **Nhánh dự kiến**: `feat/m2-2-touch-drag` (tách từ `main` sau khi merge PR M2.1)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M2.2`)
