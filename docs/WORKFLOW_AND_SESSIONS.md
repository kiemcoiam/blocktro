# WORKFLOW_AND_SESSIONS.md — Quy Trình GitHub Chuẩn Ngành & Quản Lý Phiên Vibe-Code

> Tài liệu này giải quyết 2 vấn đề sống còn khi vibe-code dài hơi:
> 1. **Quản lý code bằng GitHub chuẩn ngành** (không bao giờ mất code, không phá bản đang chạy được, có CI gác cổng).
> 2. **Chống phình context / chống tốn token / chống giảm chất lượng AI** bằng cơ chế **Plan -> 1 PR Nhỏ -> Handoff Prompt chuyển sang Chat Mới**.

---

## 1. Quy Trình GitHub Flow Chuẩn Ngành

### Mô Hình Nhánh
- **`main`**: Nhánh chính duy nhất. **LUÔN** ở trạng thái build được, pass 100% test, chơi thử được.
- **Nhánh công việc** (tách từ `main` mới nhất cho mỗi sub-milestone):
  - `feat/m1-1-project-scaffold` — Tính năng mới / Milestone
  - `fix/touch-offset-iphone` — Sửa lỗi cụ thể
  - `chore/ios-ci-workflow` — Cấu hình CI/CD, nâng cấp công cụ
  - `docs/update-roadmap` — Cập nhật tài liệu

### Quy Ước Commit (Conventional Commits)
```text
feat(core): implement 8x8 board line clearing and combo scoring
fix(render): add +65px touch offset for iPhone drag visibility
test(core): add deterministic seed tests for smart piece spawner
perf(render): pool tile explosion particles to eliminate GC spikes
docs: update ARCHITECTURE_MAP with new crtFilter module
```

### Quy Trình Pull Request & CI Gác Cổng
Mỗi nhánh khi làm xong đều chạy tự động **GitHub Actions CI** (`.github/workflows/ci.yml`):
1. `npm ci`
2. `npm run typecheck` (TypeScript `strict: true` — 0 lỗi)
3. `npm run test` (Vitest unit tests — 100% pass)
4. `npm run build` (Vite production build — 0 lỗi)

Chỉ merge PR vào `main` (bằng **Squash & Merge** để lịch sử `main` sạch bong) khi CI **xanh 100%** và bạn đã chơi thử ổn!

### Quy Trình Build iOS App Store Từ Windows (Không Cần Mua Mac)
- **Hằng ngày lúc dev**: Chạy `npm run dev -- --host` trên Windows -> mở địa chỉ `http://<LAN-IP>:5173` bằng **Safari trên iPhone** cùng Wi-Fi -> chơi thử, kiểm tra layout & cảm giác vuốt tức thì.
- **Đóng gói iOS (Milestone 5)**:
  - Thêm Capacitor iOS (`npx cap add ios` + `npx cap sync ios`).
  - Dùng workflow **GitHub Actions `macos-latest`** (`.github/workflows/ios-build.yml`) để tự động `xcodebuild` -> ký chứng chỉ Apple Developer -> tải thẳng lên **TestFlight** (hoặc thuê máy Mac cloud 2–3 giờ ở bước cuối để hoàn thiện metadata App Store Connect).

---

## 2. Quy Trình 1 Phiên Chat Chuẩn (Tránh Chat Dài Gây Phình Context)

> **Luật vàng**: **1 Phiên Chat = 1 Sub-Milestone nhỏ (1 PR)** trong `docs/ROADMAP.md` (hoặc 1 lỗi cụ thể). Tuyệt đối không dùng 1 chat kéo dài suốt nhiều tính năng!

### Bước 1: Mở Chat Mới & Nạp Context Siêu Gọn
- Người dùng dán **Prompt Chuyển Chat** (do phiên trước tạo sẵn).
- AI chỉ đọc **3 file nhỏ**: `AGENTS.md`, `PROJECT_STATE.md`, và đúng mục đang làm trong `docs/ROADMAP.md` (cộng thêm 1–2 file liên quan nếu sửa code cũ).

### Bước 2: Bắt Buộc Lập Plan Trước Khi Code
AI **KHÔNG** viết code ngay. AI phải trình bày Plan ngắn gọn gồm:
- Nhánh Git sẽ tạo từ `main`
- Danh sách file sẽ tạo/sửa (đảm bảo mỗi file < 300 dòng, đúng ranh giới kiến trúc)
- Kịch bản test tự động (`vitest`) & cách người dùng test trực tiếp trên Windows/iPhone
- **Chờ người dùng xác nhận "OK, chạy Plan"** (hoặc chỉnh sửa Plan).

### Bước 3: Thực Thi & Kiểm Chứng
- Tạo nhánh Git mới từ `main`.
- Code gọn, sạch, viết unit test cho mọi logic trong `src/core/`.
- Chạy đủ bộ kiểm chứng: `npm run typecheck`, `npm run test`, `npm run build`.
- Hướng dẫn người dùng test nhanh nếu có phần nhìn thấy/chơi được.

### Bước 4: Chốt Phiên, Push PR & Xuất Prompt Chuyển Chat Mới
- Commit chuẩn -> push nhánh -> tạo PR bằng `gh pr create` (và merge khi user đồng ý).
- Cập nhật `PROJECT_STATE.md` (và `docs/ARCHITECTURE_MAP.md` nếu có file mới).
- AI kết thúc bằng một **Khối Prompt Sẵn Có** để bạn copy mở **Chat Mới Tinh** cho bước tiếp theo!

---

## 3. Các Mẫu Prompt Chuẩn (Copy & Dùng Ngay)

### Mẫu A — Prompt Mở Chat Mới Cho Tính Năng / Milestone Tiếp Theo
```text
Đọc `AGENTS.md`, `PROJECT_STATE.md`, và mục `[MÃ MILESTONE, vd: M1.1]` trong `docs/ROADMAP.md`.
KHÔNG viết code ngay. Hãy lập Plan chi tiết (nhánh Git, danh sách file tạo/sửa, cách kiểm chứng & test) và chờ tôi duyệt trước khi bắt đầu.
```

### Mẫu B — Prompt Mở Chat Mới Để Sửa Bug (Dùng Bản Đồ Debug)
```text
Đọc `AGENTS.md`, `PROJECT_STATE.md`, và mục Bản Đồ Debug trong `docs/ARCHITECTURE_MAP.md`.
Tôi gặp lỗi sau: [MÔ TẢ NGẮN LỖI].
Seed / Replay JSON (nếu có): [DÁN SEED].
Hãy tra Bản Đồ Debug để chỉ mở đúng file liên quan, chẩn đoán nguyên nhân, lập Plan sửa lỗi + viết test tái hiện lỗi trước khi sửa.
```

### Mẫu C — Lệnh Kết Thúc Phiên (Khi Xong Tính Năng & Muốn Chuyển Chat)
```text
Chốt phiên này: chạy lại kiểm chứng (typecheck/test/build), cập nhật `PROJECT_STATE.md` và `docs/ARCHITECTURE_MAP.md` (nếu có file mới), commit & push PR lên GitHub, rồi viết cho tôi Prompt mở chat mới cho bước tiếp theo.
```
