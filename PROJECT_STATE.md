# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M1.3 — Core Engine: Smart Piece Spawner & Combo Scoring` (Hoàn thành trên nhánh `feat/m1-3-spawner-scoring`, chờ merge PR vào `main` — hoàn tất toàn bộ **Milestone 1**!)
- **Nhánh Git hiện tại**: `feat/m1-3-spawner-scoring`
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (46/46 pass — 7 files, gồm simulation 500 ván Smart vs Naive), `npm run build` (pass — 1.21s)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*:
  - Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5` & GitHub Actions CI.
  - Xây `src/render/layout.ts`, `src/render/app.ts`, `src/main.ts`, `index.html`, `src/styles/main.css` dựng khung Portrait Retro CRT PixiJS v8 Zero-GC đầu tiên + 7 unit tests `tests/layout.test.ts`.
- [x] `M1.2` *(đã merge PR #2 vào `main`)*:
  - Xây `src/shared/types.ts`, `src/shared/eventBus.ts`, `src/core/rng.ts`, `src/core/pieces.ts`, `src/core/board.ts` + 4 bộ unit tests (`rng`, `eventBus`, `pieces`, `board`).
- [x] `M1.3` *(nhánh `feat/m1-3-spawner-scoring`)*:
  - Xây `src/core/spawner.ts` (`PieceSpawner`, `spawnSmartTray`, `spawnNaiveTray`, `DEFAULT_SPAWNER_CONFIG`): Smart Piece Spawner dùng mô phỏng 1 bước tuần tự (1-step lookahead) kết hợp bảng đếm ô trống `rowEmpty`/`colEmpty` (Zero-GC), chia 4 ngưỡng mật độ bàn (`<45% / 45–72% / 72–82% / ≥82%`), giới hạn mảnh nặng, hỗ trợ nhẹ ăn hàng giữa màn, tránh trùng màu/mảnh, bảo toàn độ khó cuối màn.
  - Xây `src/core/scoring.ts` (`ScoreTracker`, `SCORING_CONFIG`, `evaluateMoveScore`, `getLineClearBasePoints`, `getComboMultiplier`, `calculateStageClearBonus`): tính điểm đặt `+10/ô`, xóa 1–4+ hàng/cột (`100/300/600/1000+`), Combo Multiplier tăng bậc `x1.0 → x1.5 → x2.0 → ...` với cửa sổ giữ chuỗi `comboGraceMoves = 1`, All Clear `+500`, Gold Tile `+150`, Stage Clear Bonus `+250 × StageNumber`, và cổng `ScoringModifiers` sẵn sàng cho Buff (`OVERDRIVE`, `PRISM EDGE`).
  - Hoàn thiện `tests/scoring.test.ts` (8 tests) và `tests/spawner.test.ts` (5 tests, bao gồm simulation 500 ván xác định chứng minh Smart Spawner đạt 0 khay chết oan ở mức occupancy `<72%`, giảm hẳn chết sớm và tăng số lượt sống sót so với Naive Spawner mà vẫn giữ kết thúc ván tự nhiên).

## Đang Làm / Chờ Duyệt
- [ ] Duyệt & merge PR `feat/m1-3-spawner-scoring` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M2.1 — PixiJS Board View, Tray 3 Mảnh & Responsive iPhone Layout`
- **Nhánh dự kiến**: `feat/m2-1-board-tray-render` (tách từ `main` sau khi merge PR M1.3)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M2.1`)
