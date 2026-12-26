# AGENTS.md — Luật Sắt Vibe-Coding cho Dự Án **BLOCKTRO**

> Mọi phiên chat AI (bất kể mới hay cũ) **BẮT BUỘC** đọc file này + `PROJECT_STATE.md` trước khi làm bất kỳ việc gì. Mục tiêu: **không phình code, không giật lag, debug tìm ra lỗi trong 30 giây, không tốn token thừa.**

---

## 1. Bản Tóm Tắt Dự Án (10 Giây)
- **Tên dự án**: `BLOCKTRO` — Game xếp hình Block-Blast 8x8 phong cách **Roguelite CRT Retro kiểu Balatro** cho **iOS (App Store)**.
- **Ngôn ngữ hiển thị trong game**: Song ngữ **English (`EN`) / Tiếng Việt (`VI`)** (ngắn gọn, punchy kiểu Balatro; mặc định `EN`, chuyển tức thì trong Pause / Settings).
- **Tech Stack**: `TypeScript (strict)` + `PixiJS v8 (WebGL 2D + GLSL shaders)` + `Vite` + `Vitest` + `Capacitor (iOS native)`.
- **Môi trường dev**: Windows (`Node.js`, `npm`, `Git`, `gh`) + test trực tiếp trên iPhone qua LAN Wi-Fi; build `.ipa` qua GitHub Actions `macos-latest` hoặc Mac cloud cuối kỳ.

---

## 2. Quy Trình Bắt Buộc Mỗi Phiên Chat (Plan-First & Anti-Bloat)
1. **Đầu phiên**: Đọc `AGENTS.md` -> `PROJECT_STATE.md` -> đúng mục Milestone đang làm trong `docs/ROADMAP.md`. **Không đọc thừa toàn bộ codebase** khi không cần.
2. **Bắt buộc báo Plan trước khi code**:
   - Trình bày ngắn gọn: Nhánh Git sẽ tạo (`feat/...` hoặc `fix/...`), danh sách file dự kiến tạo/sửa, tiêu chí hoàn thành (Definition of Done), và lệnh kiểm chứng.
   - **Dừng chờ người dùng duyệt Plan** (trừ khi người dùng đã duyệt rõ ràng trong prompt mở đầu).
3. **Phạm vi 1 phiên = 1 PR nhỏ**: Mỗi phiên chỉ làm **1 Task / 1 Sub-milestone** (1–6 file, tối đa ~400–600 dòng diff). Không gộp nhiều tính năng lớn vào cùng 1 chat.
4. **Kiểm chứng bắt buộc trước khi kết thúc**:
   - Chạy `npm run typecheck` (TypeScript strict 0 lỗi)
   - Chạy `npm run test` (Vitest 100% pass)
   - Chạy `npm run build` (Production bundle 0 lỗi)
5. **Cuối phiên (Chốt & Chuyển Chat)**:
   - Commit sạch theo Conventional Commits -> push nhánh -> tạo PR (hoặc merge sau khi user duyệt).
   - Cập nhật `PROJECT_STATE.md` (ghi rõ đã xong gì, bug/nợ kỹ thuật nếu có, bước tiếp theo là gì).
   - **Xuất sẵn khối "Prompt Mở Chat Mới"** để người dùng copy sang phiên chat mới tinh (giữ context sạch, tiết kiệm token, giữ chất lượng AI cao nhất).

---

## 3. Kiến Trúc Cứng & Luật Chống Phình (Strict Boundaries)

```text
src/
├── core/        # 100% Pure TypeScript (luật chơi, lưới 8x8, mục tiêu, buff, spawner, RNG seed)
├── render/      # PixiJS v8 WebGL (board, pieces, CRT shader, backgrounds, particles, pools)
├── audio/       # Procedural Web Audio API synth (SFX + BGM động theo chủ đề)
├── ui/          # HUD tối giản, màn hình chọn Buff, Game Over, Pause (English UI)
├── platform/    # Capacitor iOS bridge (Haptics, Storage, SafeArea, Audio unlock)
├── debug/       # Debug Overlay, State Inspector, Stage/Objective Cheats, Seed Replay
├── themes/      # Cấu hình 5 chủ đề CRT (palette, texture recipe, BGM scale, bg asset)
└── shared/      # Types chung, EventBus, Constants (không chứa logic nặng)
```

### Luật Ranh Giới (Vi phạm = Phải Refactor Ngay)
1. **`src/core/` TUYỆT ĐỐI SẠCH**: Không được `import` từ `pixi.js`, `window`, `document`, `@capacitor/*`, `render/`, `audio/`, `ui/`. Phải chạy được thuần trong Node/Vitest với tốc độ hàng nghìn ván/giây và **tái hiện 100% bằng `seed` cố định** (Deterministic RNG — cấm dùng `Math.random()` trong `core/`!).
2. **100% Gameplay vẽ trên GPU (PixiJS)**: Cấm vẽ ô lưới, viên gạch, hay hiệu ứng vỡ gạch bằng HTML `<div>`/CSS animation. HTML chỉ dùng tối giản cho overlay/debug nếu cần, hoặc tốt nhất đồng bộ trong lớp UI nhẹ không reflow mỗi frame.
3. **Giới hạn độ dài file & hàm (Chống Phình)**:
   - Mỗi file `.ts` **tối đa 250–300 dòng**. Vượt quá -> tách module theo trách nhiệm.
   - Không tạo "God Class" (`GameManager.ts` 1500 dòng là **CẤM**).
4. **Luật Chống Lag 60fps (Zero-GC Hot Loop)**:
   - Trong vòng lặp `update(dt)` / `render()`: **CẤM** tạo `new Sprite()`, `new Graphics()`, `new Array()`, object tạm liên tục mỗi frame.
   - Particles, floating score popups, tile sprites **BẮT BUỘC dùng Object Pool**.
   - Texture gạch sinh theo chủ đề **phải cache thành RenderTexture/Texture Atlas** khi đổi màn — không vẽ lại `Graphics` mỗi frame.
5. **Giao tiếp giữa các lớp**:
   - `core/` phát ra **Domain Events** thuần dữ liệu (ví dụ: `PIECE_PLACED`, `LINES_CLEARED`, `COMBO_HIT`, `OBJECTIVE_PROGRESS`, `STAGE_CLEARED`, `RUN_FAILED`).
   - `render/`, `audio/`, `platform/` (Haptics) **chỉ lắng nghe Event** để phản ứng — không bao giờ sửa trực tiếp state của `core/`.
6. **Cập nhật Bản Đồ Debug**: Mọi file/module mới thêm vào phải được cập nhật ngay vào `docs/ARCHITECTURE_MAP.md`.

---

## 4. Quy Ước Git & GitHub
- `main`: Luôn xanh CI, luôn chạy được. Không push trực tiếp code tính năng lớn lên `main` khi đã vào giai đoạn code (chỉ qua nhánh + PR).
- Tên nhánh: `feat/<ten-ngan>`, `fix/<ten-ngan>`, `chore/<ten-ngan>`, `docs/<ten-ngan>`.
- Commit chuẩn Conventional Commits: `feat(core): add smart piece spawner`, `fix(render): align touch offset on notched iPhone`, `docs: update architecture map`.

---

## 5. Tài Liệu Tham Chiếu Nhanh
- Luật chơi, mục tiêu, buff, chủ đề, bố cục: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- Kiến trúc, chống lag, Bản đồ Debug (lỗi gì -> sửa ở đâu): [docs/ARCHITECTURE_MAP.md](docs/ARCHITECTURE_MAP.md)
- Quy trình GitHub & Mẫu Prompt chuyển phiên chat: [docs/WORKFLOW_AND_SESSIONS.md](docs/WORKFLOW_AND_SESSIONS.md)
- Lộ trình chia từng Milestone nhỏ: [docs/ROADMAP.md](docs/ROADMAP.md)
- Trạng thái hiện tại của dự án: [PROJECT_STATE.md](PROJECT_STATE.md)
