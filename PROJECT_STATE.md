# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M1.1 — Project Scaffold, Tooling, CI & Blank PixiJS Portrait Canvas` (Hoàn thành trên nhánh `feat/m1-1-project-scaffold`, chờ merge vào `main`)
- **Nhánh Git hiện tại**: `feat/m1-1-project-scaffold`
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (7/7 pass), `npm run build` (pass — 1.85s)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1`:
  - Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5`.
  - Thiết lập GitHub Actions CI (`.github/workflows/ci.yml`, Node 22 LTS: `npm ci` -> `typecheck` -> `test` -> `build`).
  - Xây `src/render/layout.ts` (pure math: Safe Area Insets, Portrait stage căn giữa trên PC & sát mép trên iPhone, cap `resolution <= 2`) + 7 unit tests trong `tests/layout.test.ts`.
  - Xây `src/render/app.ts`, `src/main.ts`, `index.html`, `src/styles/main.css` dựng khung Portrait Retro CRT PixiJS v8 Zero-GC đầu tiên, sẵn sàng test trực tiếp qua Wi-Fi LAN trên iPhone Safari.
  - Rà soát bảo mật toàn bộ repo/git history (0 thông tin nhạy cảm), gia cố `.gitignore` cho các file chứng chỉ iOS, chuyển repo sang **Public**.

## Đang Làm / Chờ Duyệt
- [ ] Người dùng mở test trực tiếp `npm run dev -- --host` trên Windows & iPhone Safari và duyệt merge PR `feat/m1-1-project-scaffold` vào `main`.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M1.2 — Core Engine: Deterministic RNG, Board 8×8, Pieces & Line Clear`
- **Nhánh dự kiến**: `feat/m1-2-core-board` (tách từ `main` sau khi merge PR M1.1)
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M1.2`)
