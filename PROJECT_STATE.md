# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-25
- **Giai đoạn hiện tại**: `M0 — Foundation & Design Lock` (Đã chốt thiết kế & tài liệu kiến trúc; **chưa bắt đầu viết code**)
- **Nhánh Git hiện tại**: `main`
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (Private)
- **Trạng thái Build / Test**: Chưa khởi tạo code scaffold (sẽ làm ở `M1.1`)

---

## Đã Hoàn Thành
- [x] Phỏng vấn chốt toàn bộ thiết kế game (`Block Blast 8x8` + `Balatro Roguelite Run`, 6 Mục tiêu, 5 Chủ đề CRT, 6 Thẻ Buff, English UI).
- [x] Chốt Tech Stack thực chiến cho Windows -> iOS App Store: `TypeScript (strict) + PixiJS v8 + Vite + Vitest + Capacitor iOS`.
- [x] Hoàn thiện bộ tài liệu nền móng:
  - `AGENTS.md` (Luật sắt vibe-code & chống phình)
  - `docs/GAME_DESIGN.md` (GDD đầy đủ)
  - `docs/ARCHITECTURE_MAP.md` (Kiến trúc 60fps & Bản đồ Debug)
  - `docs/WORKFLOW_AND_SESSIONS.md` (GitHub Flow & Protocol chuyển chat)
  - `docs/ROADMAP.md` (Lộ trình chia nhỏ từng phiên chat)
- [x] Khởi tạo Git local + Private GitHub Repo `kiemcoiam/blocktro`.

## Đang Làm / Chờ Duyệt
- [ ] Người dùng duyệt bộ tài liệu nền móng trước khi chuyển sang phiên chat mới để chạy **Milestone 1.1: Project Scaffold, CI & Blank PixiJS CRT Canvas**.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M1.1 — Project Scaffold, Tooling, Vitest, GitHub CI & First Render Loop`
- **Nhánh dự kiến**: `feat/m1-1-project-scaffold`
- **Xem chi tiết tại**: `docs/ROADMAP.md` (Mục `M1.1`)
