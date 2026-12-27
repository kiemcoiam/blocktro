# ROADMAP.md — Lộ Trình Xây Dựng **BLOCKTRO** (Chia Nhỏ Theo Từng Phiên Chat)

> Mỗi mục `Mx.y` dưới đây được thiết kế vừa khít cho **1 phiên chat duy nhất = 1 nhánh Git + 1 Pull Request**. Làm xong mỗi mục -> merge `main` -> cập nhật `PROJECT_STATE.md` -> mở chat mới!

---

## Milestone 1 — Nền Móng Kỹ Thuật & Vòng Lặp Core Chạy Được (Foundation & Pure Core)

### `M1.1` — Project Scaffold, Tooling, CI & Blank PixiJS Portrait Canvas
- **Nhánh**: `feat/m1-1-project-scaffold`
- **Mục tiêu**: Khởi tạo dự án `Vite + TypeScript (strict) + PixiJS v8 + Vitest`, cấu hình GitHub Actions CI (`typecheck + test + build`), tạo khung hiển thị dọc chuẩn iPhone (có Safe Area & cap `resolution <= 2`) có thể mở test ngay qua Wi-Fi trên iPhone.
- **Done khi**: `npm run dev -- --host` hiện khung trò chơi retro đầu tiên trên Windows & iPhone Safari; CI trên GitHub xanh 100%.

### `M1.2` — Core Engine: Deterministic RNG, Board 8×8, Pieces & Line Clear
- **Nhánh**: `feat/m1-2-core-board`
- **Mục tiêu**: Xây `src/core/rng.ts`, `board.ts`, `pieces.ts`, `shared/types.ts`, `shared/eventBus.ts`. Đặt mảnh, kiểm tra hợp lệ, xóa đồng thời nhiều hàng/cột, phát hiện bàn hết chỗ (`hasAnyValidMove`), gạch lõi (`CORE`).
- **Done khi**: Bộ Vitest unit test đạt độ phủ đầy đủ mọi biên lưới 8×8, chạy thuần Node không đụng Pixi/DOM.

### `M1.3` — Core Engine: Smart Piece Spawner & Combo Scoring
- **Nhánh**: `feat/m1-3-spawner-scoring`
- **Mục tiêu**: Xây `src/core/spawner.ts` (Smart Spawner chống chia 3 mảnh chết oan) và `src/core/scoring.ts` (điểm đặt, 1–4+ line clear, Combo Multiplier, All Clear, Stage Bonus).
- **Done khi**: Chạy simulation 500 ván ngẫu nhiên bằng Vitest chứng minh Smart Spawner giảm hẳn tình trạng chết oan đầu màn & điểm combo tính chính xác 100%.

---

## Milestone 2 — Trải Nghiệm Kéo Thả Siêu Mượt Trên iPhone & Debug Toolkit

### `M2.1` — PixiJS Board View, Tray 3 Mảnh & Responsive iPhone Layout
- **Nhánh**: `feat/m2-1-board-tray-render`
- **Mục tiêu**: Xây `src/render/layout.ts`, `boardView.ts`, `trayView.ts` vẽ lưới 8×8 sát 2 mép + khay 3 mảnh gạch bằng `RenderTexture` cache (1–2 draw calls).
- **Done khi**: Mở trên iPhone thật thấy bố cục cân đối, không bị lẹm Dynamic Island / thanh Home.

### `M2.2` — Touch Drag-and-Drop (+65px Offset), Ghost Preview & Line-Clear Highlight
- **Nhánh**: `feat/m2-2-touch-drag`
- **Mục tiêu**: Xây `src/render/dragController.ts` với Touch Offset +65px trên thiết bị cảm ứng, bóng mờ Ghost vị trí đặt, và hiệu ứng phát sáng ngay toàn bộ hàng/cột sắp ăn trước khi thả tay.
- **Done khi**: Chơi thử mượt bằng 1 tay trên iPhone thật, cảm giác kéo/snap chính xác không bị che ngón tay.

### `M2.3` — Built-in Debug Overlay, FPS Meter & Deterministic Replay
- **Nhánh**: `feat/m2-3-debug-toolkit`
- **Mục tiêu**: Xây `src/debug/debugOverlay.ts` & `replayRecorder.ts` (bật bằng phím `D` hoặc chạm 5 lần `STAGE`): xem FPS, Seed hiện tại, copy Replay JSON, cheat nhảy màn / test mục tiêu / đổi chủ đề.
- **Done khi**: Có thể tái hiện 100% cùng một bàn chơi từ 1 con số `seed`.

---

## Milestone 3 — Vòng Lặp Roguelite Kiểu Balatro (6 Mục Tiêu + 6 Thẻ Buff + HUD)

### `M3.1` — Hệ Thống 6 Loại Mục Tiêu Màn & RunController
- **Nhánh**: `feat/m3-1-objectives-run`
- **Mục tiêu**: Xây `src/core/objectives.ts` (`SCORE_TARGET`, `TIME_ATTACK`, `COMBO_STREAK`, `BIG_BLAST`, `LINE_HUNTER`, `CORE_BREAKER`) và `src/core/runController.ts` quản lý trọn vòng đời Run -> Stage -> Next Stage / Run Over (luôn xoay vòng mục tiêu không trùng màn trước).
- **Done khi**: Unit test đầy đủ điều kiện thắng & thua cho cả 6 mục tiêu + test được từng mục tiêu qua Debug Overlay.

### `M3.2` — Hệ Thống 6 Thẻ Buff / Relic & Màn Hình Chọn Thẻ Kiểu Balatro
- **Nhánh**: `feat/m3-2-buffs-relics`
- **Mục tiêu**: Xây `src/core/buffs.ts` (6 thẻ: Overdrive, Fresh Hand/Reroll, Chrono Chip, Prism Edge, Nova Blast/Bomb, Midas Circuit) + giao diện chọn 1 trong 3 thẻ giữa các màn (có animation lật/lắc retro) + nút kỹ năng Reroll/Bomb.
- **Done khi**: Chọn thẻ hoạt động đúng thực tế trong màn kế tiếp, test toàn diện bằng Vitest.

### `M3.3` — Full Portrait HUD, Persistence (Best Score) & Game Over / Stage Flow
- **Nhánh**: `feat/m3-3-hud-flow`
- **Mục tiêu**: Hoàn thiện `src/ui/hudView.ts`, `overlays.ts` (English UI: Title, Stage Intro Banner, Objective Progress/Timer, Stage Score / Run Total / Best, Pause/Settings, Run Over) + `src/platform/storage.ts`.
- **Done khi**: Chơi trọn vẹn từ đầu tới cuối nhiều Run liên tiếp, lưu High Score bền vững sau khi reload.

---

## Milestone 4 — Đồ Họa Retro CRT Balatro, 5 Chủ Đề Động & Âm Thanh Synth

### `M4.1` — 5 Chủ Đề Hình Ảnh (Background + Palette + Tile Textures Đổi Mỗi Màn)
- **Nhánh**: `feat/m4-1-themes-backgrounds`
- **Mục tiêu**: Tạo bộ ảnh/art retro cho 5 chủ đề (`DEEP_SPACE`, `SOLAR_DESERT`, `ABYSSAL_SEA`, `MIDNIGHT_SKY`, `ALIEN_PLANET`) + `themeRegistry.ts`, `tileTextures.ts` (texture gạch đổi đồng bộ theo màn), `backgroundView.ts`.
- **Done khi**: Mỗi lần qua màn, background + bảng màu + texture gạch chuyển đổi mượt mà, VRAM thấp, không giật khung hình.

### `M4.2` — CRT GLSL Shader & Balatro Juice FX Pool (Particles, Shake, Popups)
- **Nhánh**: `feat/m4-2-crt-fx-pool`
- **Mục tiêu**: Xây `src/render/crtFilter.ts` (scanlines, vignette, chromatic flash khi nổ lớn, có nút tắt/bật) + `src/render/fxPool.ts` (Object Pool cho mảnh vỡ pixel, chữ điểm nảy lò xo, rung màn hình).
- **Done khi**: Đạt 60fps ổn định trên iPhone ngay cả khi nổ Triple/Quad Clear kèm CRT shader.

### `M4.2b` — Tactile Brick Physics & Weight (Quán Tính Kéo, Đầm Tay, Sóng Va Chạm & Hit-Stop)
- **Nhánh**: `feat/m4-2b-tactile-physics`
- **Mục tiêu**: Nâng cấp cảm giác sức nặng vật lý kiểu *Balatro* ở 100% lớp `src/render/` (Zero-GC, giữ `src/core/` sạch hoàn toàn):
  1. **Quán tính khi kéo (Drag Tilt & Spring Lag)**: Mảnh gạch nghiêng theo tốc độ kéo trái/phải, dừng tay lắc nhẹ hồi thẳng + bóng đổ giãn sâu theo độ cao nhấc.
  2. **Độ nặng khi đặt & Nhún bàn cờ (Impact Squash & Board Thud)**: Viên gạch vừa đặt hơi ép dẹt rồi bật nảy đàn hồi; khung bàn cờ nhún nhẹ tỷ lệ theo số ô của mảnh gạch vừa thả (1 ô nhẹ, 3×3 đầm tay).
  3. **Sóng lực lan tỏa (Neighbor Ripple)**: Các viên gạch xung quanh vùng vừa đặt / vùng ăn hàng / tâm Bom 3×3 bị hất nhẹ ra ngoài rồi bật lò xo về đúng ô.
  4. **Hit-Stop cực ngắn (~35–45ms)**: Khựng khung hình 1 tích tắc trước các cú nổ lớn (Triple/Quad Clear, All Clear, Bomb 3×3) tạo cảm giác "cú đập ngàn cân".
- **Done khi**: Kéo thả & nổ hàng trên iPhone có cảm giác đầm tay rõ rệt, vẫn giữ cứng 60fps Zero-GC, mọi file ≤ 300 dòng, có unit test xác định cho toán lò xo/sóng lực/hit-stop.

### `M4.3` — 100% Procedural Web Audio Synth (SFX + BGM Đổi Theo Chủ Đề) & Haptics
- **Nhánh**: `feat/m4-3-audio-haptics`
- **Mục tiêu**: Xây `src/audio/synthEngine.ts`, `sfx.ts` (âm combo lên tông kiểu Balatro), `bgm.ts` (nhạc nền synth nhẹ đổi thang âm theo 5 chủ đề) + `src/platform/haptics.ts` (chuẩn bị gọi Capacitor Haptics).
- **Done khi**: Âm thanh mở khóa chuẩn trên Safari iPhone, không rè, có nút tắt riêng BGM / SFX.

### `M4.4` — Juicy Audio & VFX Overdrive (Âm Thanh Bùng Nổ & Hiệu Ứng Mãn Nhãn)
- **Nhánh**: `feat/m4-4-juicy-audio-vfx`
- **Mục tiêu**: Nâng cấp tối đa trải nghiệm "đã tay – đã tai – mãn nhãn" ở lớp `src/audio/` & `src/render/` (100% GPU PixiJS Zero-GC 60fps, giữ `src/core/` sạch hoàn toàn 0 thay đổi):
  1. **Âm thanh bùng nổ hơn**: Thêm lực đập trầm (sub-punch), hợp âm dày nhiều lớp & tiếng lấp lánh (shimmer) bung mạnh ở Double / Triple / Quad / All Clear & chuỗi Combo cao; tiếng đặt gạch đầm tay sắc nét hơn; tiếng nổ Bom 3×3 & vỡ gạch Lõi cực lực kèm mảnh vỡ lách tách qua bộ nén chống rè loa iPhone; nhạc nền BGM 5 chủ đề thêm nhịp trống retro Kick/Hi-Hat êm & hòa âm ấm áp không lấn SFX.
  2. **Hiệu ứng hình ảnh bắt mắt hơn**: Dải sáng neon quét lóe dọc/ngang qua hàng & cột vừa ăn + vòng sóng xung kích (Shockwave Ring) + tâm lóe điện ảnh cho Bom 3×3; mảnh vỡ & tia lửa dài (`streak`) sắc nét theo đúng màu ô; hào quang viền bàn cờ rực sáng dần theo chuỗi Combo (Combo Hype Aura) và dải sáng làm rõ hàng/cột sắp ăn khi đang kéo gạch.
- **Done khi**: Âm thanh dày lực không rè trên iPhone, hiệu ứng bùng nổ giữ cứng 60fps Zero-GC, mọi file `.ts` ≤ 300 dòng, đầy đủ unit tests xác định cho Audio & VFX.

### `M4.5` — Độ Khó Leo Thang (`NORMAL / HARD`), Boss Mỗi 3 Màn & 10 Loại Mục Tiêu Vô Tận
- **Nhánh**: `feat/m4-5-difficulty-objectives`
- **Mục tiêu**: Tăng chiều sâu thử thách và giá trị chơi lại vô tận (Endless Roguelite):
  1. **2 chế độ độ khó `NORMAL / HARD`** chọn trực tiếp tại màn hình chính, thưởng **Stage Clear Bonus ×1.5** ở `HARD`, lưu riêng kỷ lục **`BEST SCORE` & `BEST STAGE`** cho từng chế độ.
  2. **Độ khó leo thang thật sự**: Đường cong mục tiêu dốc mạnh hơn từ Màn 3+, **Boss Stage mỗi 3 màn** (`Màn 3, 6, 9, 12...`), **cụm gạch cản đặt sẵn** trên bàn cờ màn cao (Màn 4+ `NORMAL` / Màn 2+ `HARD`) và `Smart Spawner` giảm dần độ nương tay theo số màn.
  3. **Mở rộng từ 6 lên 10 loại mục tiêu xoay vòng không trùng**: Thêm `DOUBLE_TROUBLE` (Đòn Kép), `GOLD_RUSH` (Săn Gạch Vàng), `CROSS_BLITZ` (Chữ Thập Ngang + Dọc), `SURVIVAL_WAVE` (Áp Lực Sinh Tồn rơi gạch cản mỗi 2–3 lượt) + song ngữ `EN / VI` & Debug Cheat đủ 10 mục tiêu.
- **Done khi**: Cả 10 mục tiêu & `NORMAL/HARD` hoạt động mượt 100% deterministic theo `seed`, lưu `BEST STAGE` bền vững, mọi file `.ts` ≤ 300 dòng, đầy đủ unit tests.

### `M4.6` — Đại Tu Kho Thẻ Thưởng Cuối Màn (4 Thẻ Lưới 2×2: Relic, Màn Sau, Ngẫu Nhiên `?` & Đánh Đổi) + Màn Giới Thiệu Mục Tiêu Đầu Màn
- **Nhánh**: `feat/m4-6-reward-cards-pacts`
- **Mục tiêu**: Nâng màn chọn thưởng cuối mỗi màn từ **3 thẻ lên 4 thẻ (lưới 2×2 rõ nét trên màn dọc iPhone)** với 4 chủng loại thẻ chuẩn chất Balatro, đồng thời tối ưu trải nghiệm đọc mục tiêu đầu mỗi màn:
  1. **Thẻ Nâng Cấp Vĩnh Viễn (Relic)**: 6 thẻ hiện có + bổ sung Relic mới (vd: Khiên Cứu Nguy, Nam Châm Mảnh Nhỏ).
  2. **Thẻ Bổ Trợ Màn Sau (Next-Stage Boost)**: Tác dụng tức thì cực mạnh cho màn kế tiếp (giảm chỉ tiêu màn sau, rải sẵn ô Vàng, tặng thêm Bom/Reroll).
  3. **Thẻ Ngẫu Nhiên (`?` Mystery)**: Bốc thưởng bất ngờ xác định theo `seed` (nâng +2 cấp, combo kỹ năng hoặc thẻ Hiếm).
  4. **Thẻ Xịn Phải Đánh Đổi (Pact / Cursed)**: Sức mạnh đột phá đi kèm cái giá rõ ràng (dòng `+ LỢI` / `- GIÁ` hiển thị trực quan trên thẻ).
  5. **Xem rõ mục tiêu đầu màn trước khi vào chơi (Manual Stage Intro Ready)**: Màn giới thiệu đầu mỗi màn hiển thị đầy đủ **Số Màn / Boss / Độ khó + Mục tiêu chi tiết + Các hiệu ứng Màn Sau / Đánh Đổi đang áp dụng** và **KHÔNG tự tắt vội sau 1.35s** — giữ nguyên đồng hồ & bàn cờ ở trạng thái chờ cho tới khi người chơi bấm nút **`PLAY / BẮT ĐẦU`** (hoặc chạm / nhấn `Space`/`Enter`) mới chính thức vào màn chơi.
- **Done khi**: Lưới 4 thẻ 2×2 và màn giới thiệu mục tiêu chờ bấm Bắt Đầu hiển thị sắc nét song ngữ `EN / VI` trên iPhone, cả 4 nhóm thẻ hoạt động chuẩn qua các màn, có unit test xác định.

### `M4.7` — Chế Độ Chơi Classic Endless & Daily Challenge (Cùng Seed Theo Ngày)
- **Nhánh**: `feat/m4-7-classic-daily-modes`
- **Mục tiêu**: Mở rộng thêm 2 chế độ chơi được ưa chuộng song song với chế độ Roguelite (`NORMAL / HARD`):
  1. **Classic Endless Mode**: Xếp hình 8×8 cổ điển vô tận (không mục tiêu màn, không đồng hồ, không Relic), tập trung chuỗi Combo & điểm kỷ lục riêng (`bestClassicScore`).
  2. **Daily Challenge (Thử Thách Hằng Ngày)**: Tự sinh `seed = YYYYMMDD` chung cho mọi người chơi trong ngày, lưu kỷ lục ngày & trạng thái lượt chính thức đầu tiên trong ngày.
  3. **Theme Selector**: Cho phép người chơi xem/chọn chủ đề CRT yêu thích (từ 5 chủ đề sẵn có + hỗ trợ mở rộng Theme mới).
- **Done khi**: Chơi mượt cả 3 chế độ (`ROGUELITE`, `CLASSIC`, `DAILY`) song ngữ `EN / VI`, lưu kỷ lục tách biệt, 100% deterministic theo `seed` + unit tests đầy đủ.

### `M4.8` — Bảng Xếp Hạng Online (Thế Giới, Quốc Gia, Bạn Bè) qua VPS Riêng + Replay Anti-Cheat
- **Nhánh**: `feat/m4-8-online-leaderboard`
- **Mục tiêu**: Xây dựng hệ thống Bảng Xếp Hạng Online gọn nhẹ chạy trên VPS riêng của user (`d:\app\vps`) kết hợp sẵn cầu nối **Apple Game Center**:
  1. **Backend API nhẹ (Node.js/TypeScript + SQLite/Postgres)**: Endpoint gửi điểm kèm Replay JSON (`seed + moves`), chạy lại `src/core/` trên server để xác thực điểm thật (chống hack 100%), phân loại theo **Thế giới (Global)**, **Quốc gia (`VN`, `US`...)**, và **Daily / Classic / Normal / Hard**.
  2. **Màn hình Bảng Xếp Hạng trong game**: 3 tab gọn (`THẾ GIỚI / QUỐC GIA / BẠN BÈ`), hiển thị Top 100 + hạng hiện tại của người chơi, đặt nickname/quốc kỳ & nút Share mã Seed thách đấu.
- **Done khi**: Gửi/đọc bảng xếp hạng mượt trên PC & iPhone, có fallback offline an toàn, replay verification pass unit tests.

---

## Milestone 5 — Đóng Gói iOS Native (Capacitor), Mở Khóa Full (0% Quảng Cáo) & App Store

### `M5.1` — Tích Hợp Capacitor iOS, Taptic Haptics, Game Center, App Icon & Splash Screen
- **Nhánh**: `feat/m5-1-capacitor-ios`
- **Mục tiêu**: Cấu hình Capacitor iOS, plugin Haptics & Preferences native, cầu nối Apple Game Center, bộ App Icon retro chuẩn iOS, Splash Screen, tắt Debug Flag cho bản Production.
- **Done khi**: Cấu trúc thư mục `ios/` hoàn chỉnh, sẵn sàng build Xcode.

### `M5.2` — Mô Hình Free-to-Try + Mua 1 Lần Mở Khóa Trọn Đời ($2.99–$3.99, 0% Quảng Cáo)
- **Nhánh**: `feat/m5-2-iap-full-unlock`
- **Mục tiêu**: Triển khai mô hình kiếm tiền sạch **0% quảng cáo** (không AdMob, không ATT tracking):
  1. **Chơi thử Miễn phí**: Chơi thoải mái chế độ Thường đến hết Màn 5 (hoặc 2 Theme đầu) & Classic cơ bản.
  2. **1 gói IAP Non-Consumable ("MỞ KHÓA TRỌN ĐỜI" — $2.99–$3.99)** qua StoreKit 2 / RevenueCat: mở vĩnh viễn Chế độ Khó, Endless vượt Màn 5+, toàn bộ 5+ Theme CRT, Daily Challenge & Bảng Xếp Hạng đầy đủ.
  3. **Bắt buộc chuẩn Apple Guideline 3.1.1**: Màn hình giới thiệu gói minh bạch + nút **`Restore Purchases / Khôi phục giao dịch`**.
- **Done khi**: Luồng khóa/mở khóa, Restore Purchases & mock Sandbox StoreKit pass 100% unit tests + UX sạch sẽ không ép buộc.

### `M5.3` — GitHub Actions macOS Build Pipeline & TestFlight Readiness
- **Nhánh**: `feat/m5-3-ios-ci-release`
- **Mục tiêu**: Tạo `.github/workflows/ios-build.yml` trên runner `macos-latest` để build archive/IPA tự động (hoặc checklist ngắn gọn nếu thuê Mac ký & upload lên App Store Connect).
- **Done khi**: Cài được bản build thật lên iPhone qua TestFlight, chạy mượt 60fps, sẵn sàng nộp duyệt App Store!
