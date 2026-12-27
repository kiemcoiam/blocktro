# PROJECT_STATE.md — Bảng Trạng Thái Dự Án (Đọc Đầu Mỗi Phiên)

> File này là "bộ nhớ dài hạn" giúp mọi phiên chat mới nắm toàn cảnh trong 15 giây mà không cần đọc lại lịch sử chat cũ.

- **Cập nhật lần cuối**: 2026-12-27
- **Giai đoạn hiện tại**: `M4.8 — Bảng Xếp Hạng Online (Thế Giới, Quốc Gia, Bạn Bè) qua VPS Riêng + Replay Anti-Cheat` (Đã merge PR #23 `feat/m4-7-classic-daily-modes` vào `main`; hoàn thành nhánh `feat/m4-8-online-leaderboard` sẵn sàng merge)
- **Nhánh Git hiện tại**: `feat/m4-8-online-leaderboard`
- **Quy ước nhánh đã chốt với User**: Khi bắt đầu Milestone mới mà PR trước đang `OPEN`, **luôn tự động merge PR cũ vào `main` trước rồi tách nhánh mới sạch từ `main`** (không cần hỏi lại).
- **Định hướng Sản phẩm & Kiếm tiền đã chốt với User (2026-12-27)**:
  - **Mô hình kiếm tiền (0% Quảng Cáo)**: **Free-to-Try → Mua 1 lần mở khóa Trọn đời ($2.99–$3.99)** (không gắn AdMob/ATT tracking; tải miễn phí chơi chế độ Thường đầu game/2 Theme đầu → 1 gói IAP Non-Consumable mở vĩnh viễn Chế độ Khó, Endless vô tận, 5+ Theme CRT, Daily Challenge & Bảng Xếp Hạng; bắt buộc có nút `Restore Purchases`).
  - **Chế độ chơi mới**: Bổ sung **Classic Endless Mode** (xếp hình 8×8 cổ điển vô tận) + **Daily Challenge** (chung 1 `seed` theo ngày).
  - **Bảng Xếp Hạng Online**: Kết hợp **Apple Game Center** (Bạn bè + Global) và **VPS riêng của user (`d:\app\vps`, 2 VPS sẵn có)** để làm **Top Thế Giới + Top Quốc Gia (🇻🇳...) + Daily Challenge** kèm xác thực điểm chống hack bằng `src/core/` Replay.
- **GitHub Repo**: `https://github.com/kiemcoiam/blocktro` (**Public** — không giới hạn phút GitHub Actions cho build `macos-latest` iOS; **TUYỆT ĐỐI KHÔNG** commit secret/key/`.p12`/`.p8`/`.mobileprovision`/`.env`, chỉ lưu trong GitHub Encrypted Secrets)
- **Trạng thái Build / Test**: `npm run typecheck` (0 lỗi), `npm run test` (203/203 pass — 28 files), `npm run build` & `npm run build:server` (pass — 0 lỗi, strip 100% mã debug khỏi bản Production)

---

## Đã Hoàn Thành
- [x] `M0`: Chốt thiết kế game, tech stack & bộ tài liệu nền móng (`AGENTS.md`, `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE_MAP.md`, `docs/WORKFLOW_AND_SESSIONS.md`, `docs/ROADMAP.md`).
- [x] `M1.1` *(đã merge PR #1 vào `main`)*: Khởi tạo dự án `Vite 8 + TypeScript 7 (strict) + PixiJS v8 + Vitest 5`, CI & khung Portrait Retro CRT đầu tiên (`tests/layout.test.ts`).
- [x] `M1.2` *(đã merge PR #2 vào `main`)*: `src/shared/types.ts`, `src/shared/eventBus.ts`, `src/core/rng.ts`, `src/core/pieces.ts`, `src/core/board.ts` + 4 bộ unit tests.
- [x] `M1.3` *(đã merge PR #3 vào `main`)*: `src/core/spawner.ts` & `src/core/scoring.ts` + simulation 500 ván Smart vs Naive (`tests/spawner.test.ts`, `tests/scoring.test.ts`).
- [x] `M2.1` *(đã merge PR #4 vào `main`)*: `src/render/layout.ts`, `src/themes/tileTextures.ts` (1 `RenderTexture` Atlas 10 ô), `src/render/boardView.ts`, `src/render/trayView.ts`.
- [x] `M2.2` *(đã merge PR #5 vào `main`)*: `src/render/dragMath.ts` (`TOUCH_OFFSET_Y = 150`, snap từ tính) & `src/render/dragController.ts` + `tests/dragMath.test.ts`.
- [x] `M2.3` *(đã merge PR #6 vào `main`)*: `src/debug/replayRecorder.ts`, `src/debug/debugOverlay.ts`, `src/debug/debugOverlay.css` + `tests/replayRecorder.test.ts`.
- [x] `M3.1` *(đã merge PR #7 vào `main`)*: `src/core/objectives.ts`, `src/core/runController.ts`, `src/core/runSnapshot.ts`, HUD tiến độ/đồng hồ & 4 nút cheat M3.1 + 22 unit tests.
- [x] `M3.2` *(đã merge PR #8 vào `main`)*: `src/core/buffs.ts` (6 Thẻ Buff / Relic kiểu Balatro), `src/ui/buffPickerOverlay.ts`, `src/render/skillBarView.ts`, `src/render/bombController.ts`, `src/debug/debugBridge.ts` + 15 unit tests mới.
- [x] `M3.3` *(đã merge PR #9 vào `main`)*: `src/platform/storage.ts`, `src/ui/hudModel.ts`, `src/ui/hudView.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css` + 13 unit tests mới.
- [x] `M4.1` *(đã merge PR #10 vào `main`)*: `src/themes/themeRegistry.ts` (5 chủ đề Retro CRT), `src/themes/tileTextures.ts` (`TileAtlasCache` LRU), `src/render/backgroundArt.ts`, `src/render/backgroundView.ts` + `tests/themes.test.ts`.
- [x] `M4.1b` *(đã merge PR #11 vào `main`)*: `src/shared/i18n.ts` song ngữ `EN / VI` toàn bộ UI, lưu bền vững `language` trong `src/platform/storage.ts` + `tests/i18n.test.ts`.
- [x] `M4.2` *(đã merge PR #12 vào `main`)*: `src/render/crtFilter.ts` (GLSL ES 3.00 CRT Shader), `src/render/fxModel.ts` + `src/render/fxPool.ts` + `tests/crtFx.test.ts`.
- [x] `M4.2b` *(đã merge PR #13 vào `main`)*: `src/render/brickPhysics.ts` (quán tính kéo, bóng đổ độ cao, nhún bàn cờ, sóng đẩy gạch hàng xóm, Hit-Stop 36–45ms) + `tests/brickPhysics.test.ts`.
- [x] `M4.3` *(đã merge PR #14 vào `main`)*: `src/audio/synthEngine.ts`, `src/audio/sfx.ts`, `src/audio/bgm.ts`, `src/platform/haptics.ts` + 10 unit tests.
- [x] `M4.4` *(đã merge PR #15 vào `main`)*: `src/audio/sfxRecipes.ts`, nâng cấp SFX bùng nổ & 5 chủ đề BGM có nhịp trống êm, `src/render/fxOverdriveModel.ts`, `src/render/fxOverdriveLayer.ts`, `src/render/boardGlowView.ts` (dải sáng neon, sóng xung kích, tâm lóe Bom, `Combo Hype Aura`, 220 hạt tia lửa `SHAPE_STREAK`) + `tests/vfxOverdrive.test.ts`.
- [x] `M4.5` *(đã merge PR #16 vào `main`)*: `src/core/difficulty.ts`, `src/core/objectiveCatalog.ts`, `src/core/objectives.ts` (2 chế độ `NORMAL / HARD`, Boss mỗi 3 màn, 10 loại mục tiêu xoay vòng vô tận, gạch cản đầu màn, kỷ lục `BEST SCORE` & `BEST STAGE` riêng theo chế độ) + `tests/difficulty.test.ts`.
- [x] `M4.6` *(đã merge PR #17 vào `main`)*:
  - **Kho 18 thẻ thưởng 4 nhóm 100% xác định theo `seed`** (`src/shared/rewardTypes.ts`, `src/shared/rewardI18n.ts`, `src/core/rewardCatalog.ts`, `src/core/rewardEngine.ts`, `src/core/boardBuffs.ts`, `src/core/stageFlowHelper.ts`, `src/core/buffs.ts`).
  - **Giao diện chọn thưởng 4 thẻ lưới 2×2** (`src/ui/buffPickerOverlay.ts` & `.css`) + **Màn Xem Mục Tiêu Đầu Màn chờ bấm Bắt Đầu** (`src/ui/stageIntroModel.ts`, `src/ui/stageIntroOverlay.ts`) + `tests/rewards.test.ts` (8 tests).
- [x] `UI Polish` *(đã merge PR #18 vào `main`)*:
  - **Đại tu Header HUD gọn sạch & Điểm Tổng làm tâm điểm** (`src/render/layout.ts`, `src/ui/hudView.ts`, `src/render/skillBarView.ts`): bỏ hẳn nút âm thanh `[VOL]` nhỏ xíu ở header, giữ duy nhất 1 nút `II` gọn góc trên-phải, hiển thị **Điểm Tổng cỡ lớn (`28px bold`)** ngay giữa header với hiệu ứng đếm số trượt + nảy đàn hồi + vòng sáng halo, và dành toàn bộ chiều ngang đáy HUD cho huy hiệu Relic.
  - **Hiệu ứng ăn điểm 5 bậc & 32 cầu điểm Zero-GC bay vào Điểm Tổng** (`src/render/scoreFxModel.ts`, `src/render/fxModel.ts`, `src/render/fxPool.ts`, `src/audio/sfx.ts`): mọi pha ghi điểm (đặt gạch, ăn 1–4+ hàng, combo, bom, thưởng qua màn) phát `SCORE_GAINED`, hiện popup tăng cấp 5 bậc và phóng các quả cầu sáng cong lên nhảy thẳng vào số Điểm Tổng kèm tia sáng & tiếng ting tăng tông kiểu Balatro.
  - **Cơ chế độ khó ngẫu nhiên theo vòng** (`src/core/difficulty.ts`, `src/core/objectiveCatalog.ts`, `src/core/runController.ts`, `src/ui/stageIntroOverlay.ts`): Màn 1–2 êm ái, Màn 3+ bốc ngẫu nhiên xác định theo `seed` giữa 3 mức **`CHILL / NHẸ NHÀNG`**, **`STANDARD / CÂN BẰNG`**, **`SPICY / GAY CẤN`** (có pill màu trên màn Xem Mục Tiêu & thưởng Điểm Tổng lớn hơn cho màn khó).
  - **Khen ngợi nước đi thông minh + Giọng Người Khen AI Song Ngữ (`EN / VI`)** (`src/audio/voiceAnnouncer.ts`, `public/audio/voice/{en,vi}/*.mp3`, `scripts/gen_voice_gemini.py`, `src/platform/storage.ts`, `src/ui/overlays.ts`): 16 clip giọng AI Neural hậu kỳ FFmpeg siêu nhẹ chạy offline 0ms trễ qua Web Audio API (có sẵn script 1 lệnh nâng lên Google AI Studio `gemini-2.5-flash-preview-tts` khi có `GEMINI_API_KEY`, fallback Web Speech API & công tắc `AI VOICE PRAISE / GIỌNG KHEN AI` trong Cài đặt).
  - Bổ sung `tests/scorePolish.test.ts` (5 tests mới).
- [x] `Light / Dark Theme Mode` *(đã merge PR #19 vào `main`)*:
  - **5 bảng màu Sáng Retro Poster / Máy cầm tay ban ngày** (`src/themes/lightThemes.ts`, `src/themes/themeRegistry.ts`, `src/themes/tileTextures.ts`): đủ 5 chủ đề `DEEP_SPACE`, `SOLAR_DESERT`, `ABYSSAL_SEA`, `MIDNIGHT_SKY`, `ALIEN_PLANET` nền kem ấm/pastel dịu mắt (không `#FFFFFF`), bàn cờ đá sáng rõ rãnh ô, gạch 3D mực đậm tương phản cao; giữ nguyên 100% chế độ `DARK` mặc định & cache LRU theo `(themeId, mode)`.
  - **Tối ưu VFX, Cầu Điểm & CRT cho nền sáng** (`src/render/crtFilter.ts`, `src/render/backgroundArt.ts`, `src/render/backgroundView.ts`, `src/render/boardView.ts`, `src/render/boardGlowView.ts`, `src/render/trayView.ts`, `src/render/fxModel.ts`, `src/render/scoreFxModel.ts`, `src/render/fxOverdriveModel.ts`, `src/render/fxOverdriveLayer.ts`, `src/render/fxPool.ts`, `src/ui/hudView.ts`, `src/render/skillBarView.ts`): tự động bỏ sọc scanline đen (`scanlineAlpha = 0`) & dịu vignette ở `LIGHT`, chuyển các lớp ăn hàng/hào quang/cầu điểm từ `'add'` sang `'normal'` với màu mực bão hòa & viền sticker kem cho popup chữ.
  - **Công tắc đổi tức thì & lưu bền vững** (`src/platform/storage.ts`, `src/shared/i18nCatalog.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css`, `src/ui/buffPickerOverlay.css`, `src/styles/main.css`, `src/render/app.ts`): thêm `themeMode: 'dark' | 'light'` (tương thích ngược save cũ), công tắc **`THEME MODE: DARK / LIGHT`** (`GIAO DIỆN: TỐI / SÁNG`) ngay trong Pause / Settings, đồng bộ tức thì PixiJS + DOM `html.theme-light` + `<meta name="theme-color">`.
  - Bổ sung `tests/lightTheme.test.ts` (5 tests mới).
- [x] `Gameplay Wave + Multi-Boss & Deadlock Rescue` *(đã merge PR #20 vào `main`)*:
  - **Xoay vòng 3 loại Boss mỗi 3 màn (`Màn 3, 6, 9, 12...`)** (`src/shared/runTypes.ts`, `src/core/objectiveCatalog.ts`, `src/core/objectives.ts`, `src/core/runController.ts`, `src/core/difficulty.ts`, `src/ui/stageIntroModel.ts`): `CORE_BREAKER` (có áp lực rơi gạch mỗi 4 lượt không phá lõi từ Màn 6+ / Hard Màn 3+), `BOSS_SCORE` (Bức Tường Điểm ×1.55 trong giới hạn lượt), `BOSS_STORM` (Bão Gạch Rơi mỗi 2 lượt) — không lặp Boss liền trước, thưởng qua màn Boss **`×1.5` bonus**.
  - **Đường cong độ khó lượn sóng đi lên & bỏ trần Màn 5**: bỏ `Math.min(stageNumber, 5)` để mốc mục tiêu từ Màn 6+ tăng mềm vô hạn, thêm điều phối nhịp 3 màn (*Sau Boss dễ thở → Giữa chu kỳ tăng nhiệt → Boss cao trào*, cấm 2 `CHILL` liên tiếp từ Màn 4+) và biến thiên ngẫu nhiên `±10%` theo `seed`.
  - **Cảnh báo Bí Đường & Mảnh Kẹt** (`src/render/trayView.ts`, `src/render/skillBarView.ts`, `src/ui/hudModel.ts`): phủ xám + mờ mảnh không đặt được trên khay, nhấp nháy nổi bật nút `ĐỔI KHAY / BOM` & banner cảnh báo khi bí đường nhưng còn kỹ năng cứu.
- [x] `iPhone UI Polish` *(đã merge PR #21 vào `main`)*:
  - **Fix đè chữ nút `BOM (2)` & bỏ trùng chữ Pact** (`src/render/skillBarView.ts`, `src/render/app.ts`): tính khoảng trống thực tế theo nút kỹ năng đang hiện, không lặp chữ Pact ở cả HUD trên lẫn thanh kỹ năng.
  - **Tăng kích thước dễ bấm cho iPhone & xem Relic trong Pause** (`src/render/layout.ts`, `src/render/skillBarView.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css`): nâng chiều cao nút `BOM / ĐỔI KHAY` lên `38px` (gọn ngang `136px`, có viền nổi), tăng chiều cao dải huy hiệu Relic (`23px`, chữ `11.5px`), hiển thị danh sách Relic đầy đủ kèm mô tả trong màn Tạm Dừng.
  - **Hoàn thiện chi tiết iOS & Light Mode** (`src/ui/hudView.ts`, `src/ui/overlays.ts`, `src/ui/overlays.css`, `src/ui/buffPickerOverlay.css`, `src/shared/rewardI18n.ts`): làm sắc nét số Điểm Tổng ở Light Mode, chuẩn hóa phân tách hàng nghìn `33,135` ở Title & Game Over, chống cắt dấu `NGẪU NHIÊN` trên Safari iOS, đồng bộ 100% tiếng Việt `"Vĩnh Viễn"` ở thẻ Bí Ẩn/Đánh Đổi, tự ẩn phím tắt PC (`[1]..[4]`, `SPACE / ENTER`) trên màn hình cảm ứng & cân đối 4 thẻ 2×2.
- [x] `iPhone HUD Layout, Interactive Relic Tooltip & Translucent CRT` *(đã merge PR #22 vào `main`)*:
  - **Thu hồi khoảng trống đáy màn hình iPhone & co dải kỹ năng trống** (`src/render/layout.ts`, `src/render/app.ts`): mở rộng `HUD` (tới `156px`) & `Tray` (tới `204px`) sau khi ưu tiên bàn cờ 8×8 tối đa; thêm `skillBarMode: 'none' | 'hint' | 'buttons'` giúp Màn 1 mất hẳn khoảng trắng `44px` trên khay và phóng to mảnh gạch khay (`trayCellSize` tới `20px`) mà không xê dịch HUD/bàn cờ.
  - **Phóng to điều khiển HUD & hạ độ đục kính mờ lộ nền CRT** (`src/ui/hudView.ts`, `src/render/boardView.ts`, `src/render/trayView.ts`, `src/themes/tileTextures.ts`): phóng to nút Pause `II` (`36×30px`), chữ `MÀN` / `KỶ LỤC` & tự căn giữa hộp Điểm Tổng; hạ nhẹ độ đục các tấm nền (`alpha ~0.74–0.80`) giúp 5 bức tranh CRT động lộ rõ có chiều sâu ở cả Light & Dark Mode.
  - **Huy hiệu Relic có icon + Popover giải thích tác dụng khi bấm** (`src/ui/relicTooltipModel.ts`, `src/ui/relicTooltipView.ts`, `src/render/skillBarView.ts`): thêm icon trực quan (`🛡/🔥/⚡/🎲/💣/★/⏱/🧲`), nâng huy hiệu lên `28px` bấm được, chạm mở thẻ giải thích đầy đủ tác dụng + trạng thái lượt/cấp trực tiếp (tự đóng sau 4.8s, chạm ngoài hoặc khi kéo gạch) + `tests/relicTooltip.test.ts` & test layout mới.
- [x] `M4.7` *(đã merge PR #23 vào `main`)*:
  - **Classic Endless Mode (8×8 cổ điển vô tận)** (`src/core/gameModes.ts`, `src/core/runController.ts`, `src/core/runSnapshot.ts`, `src/ui/hudModel.ts`): bàn cờ trống không gạch cản/mục tiêu/đồng hồ/Relic, chỉ kết thúc khi `NO_VALID_MOVES`, vào thẳng bàn chơi không qua Stage Intro, lưu kỷ lục tách biệt (`bestScore`, `bestLines`, `bestCombo`).
  - **Daily Challenge (Thử Thách Hằng Ngày chung 1 Seed `YYYYMMDD`)** (`src/core/gameModes.ts`, `src/platform/storageSchema.ts`, `src/platform/storage.ts`, `src/ui/modeSessionHelper.ts`, `src/ui/titleModeView.ts`): tự sinh `seed = YYYYMMDD` đồng nhất luật chuẩn `NORMAL` cho mọi người chơi, khóa bất biến điểm/màn **lượt chính thức đầu tiên** khi hoàn tất lượt (`RUN_OVER`) và vẫn cho luyện lại để nâng `TODAY BEST` (lưu tối đa 30 ngày gần nhất).
  - **Bộ chọn Chủ đề CRT (Theme Selector)** (`src/themes/themeRegistry.ts`, `src/ui/themeSelectorView.ts`, `src/ui/overlays.ts`, `src/render/app.ts`): chọn tức thì `AUTO / TỰ XOAY` (xoay vòng mỗi màn) hoặc cố định 1 trong 5 chủ đề CRT kèm chấm màu live đồng bộ cả Dark & Light Mode + âm thanh BGM/SFX.
  - Song ngữ `EN / VI` hoàn chỉnh (`src/shared/i18nCatalog.ts`, `src/shared/i18n.ts`) + `tests/gameModes.test.ts` (6 tests mới).
- [x] `M4.8` *(nhánh `feat/m4-8-online-leaderboard`)*:
  - **Replay Anti-Cheat 100% Pure Core** (`src/core/runReplay.ts`, `src/shared/leaderboardTypes.ts`): ghi gọn hành động thực (`P/R/B/K/S/T` gom tick timer Zero-GC) và tái chạy toàn bộ ván qua `RunController` để xác thực điểm thật cho cả 4 bảng (`DAILY / CLASSIC / NORMAL / HARD`), từ chối điểm giả, nước đi gian lận & lượt dùng Debug cheat.
  - **VPS Backend API & Docker Traefik** (`server/src/store.ts`, `server/src/httpHandler.ts`, `server/src/index.mjs`, `server/Dockerfile`, `server/docker-compose.yml`, `server/.env.example`, `server/README.md`): API Node 22 siêu nhẹ (`GET /health`, `POST /api/v1/scores`, `GET /api/v1/leaderboard`, `POST /api/v1/profile`) rate-limit, lưu snapshot atomic, khóa lượt chính thức đầu tiên `DAILY`, sẵn sàng deploy vào `/opt/apps/blocktro-api/` qua `proxy-net` + Cloudflare Tunnel (0 secret trong repo).
  - **Client, Offline Fallback & Share Seed** (`src/platform/leaderboardClient.ts`, `src/platform/challengeShare.ts`, `src/platform/storageSchema.ts`, `src/platform/storage.ts`, `src/ui/leaderboardSessionHelper.ts`): lưu hồ sơ (`playerId`, `nickname`, `countryCode`, `friendIds`) & hàng đợi gửi điểm offline tự đồng bộ lại khi có mạng, chia sẻ mã Seed thách đấu (`?seed=...&board=...`) + sẵn sàng interface `GameCenterBridge` cho `M5.1`.
  - **Màn hình Bảng Xếp Hạng 3 Tab** (`src/ui/leaderboardView.ts`, `src/ui/leaderboardView.css`, `src/shared/leaderboardI18n.ts`, `src/ui/titleModeView.ts`, `src/ui/overlays.ts`, `src/render/app.ts`): 3 tab `THẾ GIỚI / QUỐC GIA / BẠN BÈ`, lọc `DAILY / CLASSIC / NORMAL / HARD`, đổi nickname/quốc kỳ, kết bạn bằng mã ID, nút chơi Seed & song ngữ `EN / VI` (Dark + Light Mode) + `tests/leaderboard.test.ts` (5 tests mới).

## Đang Làm / Chờ Duyệt
- [ ] PR `feat/m4-8-online-leaderboard` đã sẵn sàng merge vào `main` ở đầu phiên tiếp theo.

## Lỗi Đã Biết / Nợ Kỹ Thuật
- Chưa có.

## Bước Tiếp Theo (Phiên Chat Kế Tiếp)
- **Mục tiêu**: `M5.1 — Tích Hợp Capacitor iOS, Taptic Haptics, Game Center, App Icon & Splash Screen` (`docs/ROADMAP.md` Mục `M5.1`)
- **Nhánh dự kiến**: `feat/m5-1-capacitor-ios` (tự động merge PR `feat/m4-8-online-leaderboard` vào `main` trước nếu đang mở, rồi tách từ `main`)
- **Lộ trình tiếp nối đã chốt**:
  1. `M5.1`: Capacitor iOS Native + Game Center + App Icon / Splash Screen
  2. `M5.2`: Free-to-Try + 1 lần Mua Mở Khóa Trọn Đời ($2.99–$3.99, 0% Quảng cáo, có `Restore Purchases`)
  3. `M5.3`: GitHub Actions macOS Build Pipeline & TestFlight Readiness
