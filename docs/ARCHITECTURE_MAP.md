# ARCHITECTURE_MAP.md — Kiến Trúc Chống Lag & Bản Đồ Debug **BLOCKTRO**

> **Mục đích file này**:
> 1. Khóa cứng kiến trúc để game giữ **60fps ổn định trên iPhone**, không phình code theo thời gian.
> 2. Làm **Bản Đồ Debug**: Bất kỳ lỗi gì xảy ra, tra bảng ở Mục 4 để tìm đúng file cần sửa trong **30 giây** — không cần AI đọc lan man cả dự án.

---

## 1. Sơ Đồ Kiến Trúc Tách Lớp (Strict Layered Architecture)

```mermaid
flowchart LR
    Input["Touch / Pointer Input (src/render/input)"] --> Engine["Core Simulation Engine (src/core/) - 100% Pure TS"]
    Engine -- "Domain Events (EventBus)" --> Render["PixiJS WebGL Renderer (src/render/)"]
    Engine -- "Domain Events (EventBus)" --> Audio["Procedural Web Audio Synth (src/audio/)"]
    Engine -- "Domain Events (EventBus)" --> Platform["Capacitor iOS Bridge / Haptics (src/platform/)"]
    Engine -- "Read-Only State Snapshot" --> UI["Thin HUD & Overlays (src/ui/)"]
    Engine -- "Seed / State / Cheats" --> Debug["Built-in Debug Overlay (src/debug/)"]
    Themes["5 Retro CRT Theme Configs (src/themes/)"] --> Render
    Themes --> Audio
```

### Nguyên Tắc Một Chiều (One-Way Data Flow)
1. **Input** chỉ gửi **Commands** vào `src/core/` (vd: `placePiece(trayIndex, row, col)`, `useReroll()`, `useBomb(row, col)`, `selectBuff(buffId)`, `tickTimer(dt)`).
2. **`src/core/`** kiểm tra luật, cập nhật trạng thái thuần dữ liệu, và phát ra **Domain Events** qua `EventBus`.
3. **`src/render/`, `src/audio/`, `src/platform/`, `src/ui/`** **CHỈ ĐỌC** state và lắng nghe Events — **không bao giờ tự tính điểm, tự xóa ô, hay tự đổi trạng thái thắng/thua**.
4. Nhờ tách tuyệt đối `src/core/`, toàn bộ luật chơi có thể chạy **Vitest unit test trong < 1 giây** và tái hiện 100% mọi bug chỉ bằng 1 con số `seed`.

---

## 2. Cấu Trúc Thư Mục & Trách Nhiệm Từng Module

*(Quy tắc: mỗi file không vượt quá 250–300 dòng. Khi thêm file mới ở bất kỳ PR nào, PHẢI cập nhật bảng này!)*

| Thư mục / File | Trách nhiệm duy nhất | Giới hạn phụ thuộc |
|---|---|---|
| **`src/core/`** | **100% Pure TypeScript — Trái tim logic** | **CẤM** import Pixi, DOM, Capacitor, `Math.random` |
| `core/rng.ts` | Deterministic PRNG (`Mulberry32`) từ `seed` | Pure TS |
| `core/board.ts` | Lưới `8×8` (`Uint8Array(64)`), kiểm tra đặt hợp lệ, xóa hàng/cột, tạo gạch lõi (`CORE`) | Pure TS |
| `core/pieces.ts` | Định nghĩa hình dạng các mảnh gạch & bảng trọng số xuất hiện | Pure TS |
| `core/spawner.ts` | Thuật toán **Smart Piece Spawner** (chia 3 mảnh hợp lý với 1-step lookahead, tránh chết oan) | `board.ts`, `pieces.ts`, `rng.ts` |
| `core/scoring.ts` | Tính điểm đặt, điểm ăn 1–4+ hàng, Combo Multiplier, All Clear, Stage Bonus | `shared/types.ts` (nhận `ScoringModifiers` thuần dữ liệu) |
| `core/difficulty.ts` | Cấu hình độ khó `NORMAL`/`HARD`, cơ chế bốc độ khó ngẫu nhiên theo vòng `StageIntensity` (`CHILL`/`STANDARD`/`SPICY` xác định theo `seed`, màn 1–2 êm, màn 3+ dao động kèm thưởng Điểm Tổng), Boss mỗi 3 màn, sinh gạch cản, Gạch Vàng & gạch rơi áp lực | `board.ts`, `rng.ts`, `spawner.ts`, `shared/types.ts` |
| `core/objectiveCatalog.ts` | Danh mục & scaling 10 loại Mục Tiêu màn (`SCORE_TARGET`, `TIME_ATTACK`, `COMBO_STREAK`, `BIG_BLAST`, `LINE_HUNTER`, `CORE_BREAKER`, `DOUBLE_TROUBLE`, `GOLD_RUSH`, `CROSS_BLITZ`, `SURVIVAL_WAVE`) xoay vòng không trùng màn trước, Boss mỗi 3 màn | `difficulty.ts`, `rng.ts`, `shared/types.ts` |
| `core/objectives.ts` | Đánh giá tiến độ, đếm ngược, Chrono Chip bonus, điều kiện thắng/thua & tóm tắt HUD cho cả 10 loại Mục Tiêu | `objectiveCatalog.ts`, `shared/types.ts` |
| `core/boardBuffs.ts` | Pure TS helpers trên lưới: vùng nổ Bom `3×3` (`getBombFootprint`, `detonateBoardArea` hỗ trợ bonus ô Vàng) & hóa vàng `Midas` (`gildRandomBoardCells`) | `board.ts`, `rng.ts`, `scoring.ts`, `shared/types.ts` |
| `core/rewardCatalog.ts` | Danh mục 18 thẻ thưởng 4 nhóm chuẩn Balatro: 8 Relic (`OVERDRIVE`, `FRESH HAND`, `CHRONO CHIP`, `PRISM EDGE`, `NOVA BLAST`, `MIDAS CIRCUIT`, `AEGIS SHIELD`, `POCKET MAGNET`), 4 Bổ Trợ Màn Sau (`BOOST_*`), 2 Ngẫu Nhiên `?` (`MYSTERY_*`), 4 Đánh Đổi (`PACT_*`) & type guards | Pure TS (`shared/types.ts`) |
| `core/rewardEngine.ts` | Pure TS xác định theo `Rng`: bốc 4 thẻ 2×2 (`rollRewardOffers` đủ 4 nhóm có fallback), giải mã 7 kết quả Mystery `?` (`resolveMysteryCard`), tổng hợp `StageModifierEffects` & tìm tâm nổ dày nhất cho `AEGIS SHIELD` (`findDensestBombCenter`) | `board.ts`, `rewardCatalog.ts`, `rng.ts`, `shared/types.ts` |
| `core/buffs.ts` | `BuffManager` quản lý 8 Relic (Lv.1–5, 5 slot), hàng đợi/kích hoạt Next-Stage Boost, Pact & Mystery theo từng màn, lượt Reroll/Bomb/Shield, `pendingOffers` 4 thẻ & `lastRewardSummary` | `boardBuffs.ts`, `rewardCatalog.ts`, `rewardEngine.ts`, `rng.ts`, `scoring.ts`, `shared/types.ts` |
| `core/stageFlowHelper.ts` | Pure TS helper tách gọn khỏi `RunController`: áp dụng 4 nhóm thẻ thưởng (`applyRewardCardEffect`) & rải gạch Lõi/Vàng/Cản đầu màn theo `StageModifierEffects` (`populateStageBoard`) | `board.ts`, `buffs.ts`, `difficulty.ts`, `objectives.ts`, `rewardEngine.ts`, `rng.ts`, `scoring.ts`, `shared/types.ts` |
| `core/gameModes.ts` | Pure TS: định nghĩa 3 chế độ (`ROGUELITE`, `CLASSIC`, `DAILY`), sinh khóa ngày & `seed = YYYYMMDD` xác định cho Daily Challenge, cấu hình & đánh giá nước đi vô tận cho Classic Endless | `difficulty.ts`, `rng.ts`, `shared/types.ts` |
| `core/runReplay.ts` | Pure TS: `RunReplayRecorder` (ghi gọn hành động `P/R/B/K/S/T`, gom tick timer tại chỗ Zero-GC) & `verifyRunReplay` (tái chạy toàn bộ ván qua `RunController` chống hack điểm/nước đi cho cả client & VPS server) | `board.ts`, `gameModes.ts`, `rewardCatalog.ts`, `rng.ts`, `runController.ts`, `shared/leaderboardTypes.ts` |
| `core/runSnapshot.ts` | Parse, validate & clone `RunSnapshot` + `BuffSnapshot` JSON xác định theo `seed` (tương thích ngược snapshot cũ, lưu đủ `gameMode`, `dailyDateKey`, `pendingOffers`, Boost/Pact/Mystery & `shieldCharges`) | `board.ts`, `buffs.ts`, `gameModes.ts`, `objectives.ts`, `pieces.ts`, `rng.ts`, `shared/types.ts` |
| `core/runController.ts` | Điều phối trọn vòng đời 3 chế độ (`ROGUELITE`, `CLASSIC`, `DAILY`): Run -> Stage -> 4-Card Reward Pick -> Next Stage / Run Over, xử lý `RunCommand`, tự cứu thua `AEGIS SHIELD`, phát Domain Events & Snapshot | Chỉ trong `core/` + `shared/` |
| **`src/themes/`** | **Cấu hình 5 Chủ Đề CRT (Data-driven)** | Pure Data + Config |
| `themes/lightThemes.ts` | Pure TS: Định nghĩa `ThemeMode` (`'dark' \| 'light'`), 5 bảng màu Sáng Retro Poster (`LIGHT_THEME_REGISTRY`: kem ấm/pastel dịu mắt, bàn cờ đá sáng rõ rãnh ô, gạch 3D đậm màu, chữ tối đọc ngoài trời), `resolveAccentForMode` & `syncDomThemeMode` (đồng bộ `html.theme-light` + `theme-color` Safari) | Pure TS (`shared/types.ts`, `themes/themeRegistry.ts`) |
| `themes/themeRegistry.ts` | Pure TS: Registry 5 chủ đề `DARK` (`THEME_REGISTRY`) + giải mã `getThemeDefinition(id, mode)` song song `DARK`/`LIGHT`, `ThemePreference` (`'AUTO' \| ThemeId`), `resolveThemeForStage` (tự xoay vòng hoặc cố định chủ đề) & `getNextThemeId` | Pure TS (`shared/types.ts`, `themes/lightThemes.ts`) |
| `themes/tileTextures.ts` | Sinh 1 `RenderTexture` Atlas duy nhất (10 loại ô) với 5 kiểu họa tiết gạch procedural (`crystal`, `carved_stone`, `coral_jade`, `astral_brass`, `plasma_circuit`) thích ứng rãnh ô sáng/tối + `TileAtlasCache` LRU khóa theo `(themeId, mode)` chống rò rỉ VRAM cho 1–2 draw calls | `pixi.js`, `themeRegistry.ts`, `shared/types.ts` |
| **`src/render/`** | **PixiJS v8 WebGL Renderer (60fps GPU)** | Không sửa state của `core/` |
| `render/app.ts` | Khởi tạo PixiJS Application, Safe Area + `visualViewport`, load `StorageService`, quản lý `TileAtlasCache` & xoay vòng chủ đề tự động mỗi Stage, điều phối luồng màn hình (`TITLE -> Stage Intro -> PLAYING -> PAUSED / BUFF_PICKER / RUN_OVER`), tách `worldDt` qua `HitStopController` (khựng 36–45ms ở nổ lớn nhưng giữ cảm ứng kéo chạy theo `dt` thật), nối `RunController` với toàn bộ view, `FxPool`, `CrtFilterController`, `SynthEngine`/`SfxController`/`BgmController`, `HapticsController` & `debugBridge` động (strip 100% ở Production), cap `resolution <= 2` | `pixi.js`, `audio/`, `platform/`, `themes/`, `core/`, `ui/`, `debug/` |
| `render/layout.ts` | Tính toán tọa độ chuẩn xác (HUD, Board 8×8 sát 2 mép, `boardFrameRect`, `skillBarRect` linh hoạt 3 chế độ `'none' \| 'hint' \| 'buttons'`, tự thu hồi khoảng trống đáy màn iPhone dọc, 3 `traySlotRects`, `trayCellSize`, hit-test) | Pure math (`shared/types.ts`) |
| `render/brickPhysics.ts` | 100% Pure TS Zero-GC spring physics (`Float32Array(64)` tự ngủ): `computePieceWeight` (1 ô -> 3×3), `DragPhysics` (nghiêng lò xo theo tốc độ kéo + bóng đổ giãn sâu theo độ cao nhấc), `BoardPhysics` (ép dẹt/nảy gạch khi đặt, nhún bàn cờ theo trọng lượng, sóng đẩy gạch hàng xóm khi thả/ăn hàng/nổ Bom 3×3) & `HitStopController` (36–45ms) | Pure TS (`shared/`) |
| `render/boardView.ts` | Vẽ lưới 8×8 bằng Sprite Pool Zero-GC (`3×64` sprites), tích hợp `BoardPhysics` & `BoardGlowView` qua `EventBus` (ép dẹt/nảy ô gạch, nhún khung bàn quanh tâm, sóng đẩy hàng xóm, hào quang Combo viền bàn cờ & dải sáng hàng/cột sắp ăn nổi bật cả ô giao chữ thập), đổi texture động sạch qua `setTextures`, đọc màu ô pre-clear (`getRenderedCell`), viền CRT, gạch `CORE`/`GOLD`, Ghost & Bomb 3×3 Preview | `pixi.js`, `boardGlowView.ts`, `brickPhysics.ts`, `tileTextures.ts`, `layout.ts` |
| `render/boardGlowView.ts` | PixiJS v8 Zero-GC: hào quang viền bàn cờ `Combo Hype Aura` 2 lớp sáng dần & chuyển màu theo chuỗi Combo (`ComboAuraState` + `resolveComboAuraVisual`), cùng 8+8 dải khung sáng neon phát sáng rõ ràng hàng/cột sắp ăn khi kéo gạch (0 redraw mỗi frame) | `pixi.js`, `fxOverdriveModel.ts`, `themeRegistry.ts`, `layout.ts`, `shared/` |
| `render/skillBarView.ts` | PixiJS v8 Zero-GC: hiển thị huy hiệu tối đa 6 Thẻ Buff có icon (`🛡/🔥/⚡/🎲/💣/★/⏱/🧲`) cao `28px` bấm được (`onBadgeTap`) ở dải đáy HUD + nút kỹ năng chủ động `REROLL`/`ĐỔI KHAY` & `BOMB`/`BOM` ở `skillBarRect`, đồng bộ màu `ThemeUiPalette` & song ngữ `EN/VI` | `pixi.js`, `core/buffs.ts`, `shared/i18n.ts`, `ui/relicTooltipModel.ts`, `themeRegistry.ts`, `layout.ts` |
| `render/bombController.ts` | Điều khiển ngắm & kích nổ `NOVA BLAST` 3×3 trực tiếp trên lưới 8×8 (hover/click PC + tap/drag iPhone) với preview nhấp nháy Zero-GC | `boardView.ts`, `layout.ts` |
| `render/trayView.ts` | Vẽ khay 3 mảnh bằng Sprite Pool Zero-GC (`3×9` sprites), đổi texture động sạch qua `setTextures`, căn giữa mảnh, `clearSlot`, pop-in spring & idle float | `pixi.js`, `tileTextures.ts`, `layout.ts` |
| `render/dragMath.ts` | Toán kéo-thả thuần: **Touch Offset +150px**, căn tâm mảnh, biên & snap từ tính (`findSnapOrigin`), hit-test mở rộng khay | Pure math (`layout.ts`, `shared/types.ts`) |
| `render/dragController.ts` | Xử lý cảm ứng iOS Touch Zero-GC (`9` tile + `9` shadow sprites), tích hợp `DragPhysics` (nghiêng lò xo theo tốc độ kéo, bóng đổ giãn sâu theo độ cao nhấc & bù góc ánh sáng), đổi texture động sạch qua `setTextures`, dirty-checked Ghost/Clear Preview, snap đặt & bật về mượt | `pixi.js`, `brickPhysics.ts`, `dragMath.ts`, `boardView.ts`, `trayView.ts` |
| `render/backgroundArt.ts` | Vẽ tĩnh 5 cảnh nền Retro CRT (`nebula`, `retro_sun`, `abyss_rays`, `crescent_moon`, `ringed_planet`) + sinh 1 `RenderTexture` siêu nhẹ (dot/ring/streak) dùng chung cho hạt nền | `pixi.js`, `themeRegistry.ts`, `layout.ts` |
| `render/backgroundView.ts` | PixiJS v8 Zero-GC: quản lý cảnh nền tĩnh (chỉ vẽ lại khi đổi màn/resize), khung CRT cabinet, hiệu ứng chuyển màn nhẹ & pool 32 hạt động (`Float32Array`, sao/cát/bọt/sao băng/bào tử) | `pixi.js`, `backgroundArt.ts`, `themeRegistry.ts`, `layout.ts` |
| `render/crtFilter.ts` | Custom GLSL ES 3.00 CRT Shader cho PixiJS v8 (`CrtFilterController` + Pure TS `CrtFlashState`/`CRT_LIGHT_CONFIG`): scanlines theo pixel logic ở `DARK`, tự bỏ scanline đen (`scanlineAlpha = 0`) & dịu vignette ở `LIGHT` qua `setThemeMode`, tắt hẳn `root.filters = null` (0 GPU pass) khi `crtEnabled = false` | `pixi.js`, `themes/themeRegistry.ts`, `layout.ts` |
| `render/fxModel.ts` | 100% Pure TS Zero-GC FX Simulation Engine: bộ đệm TypedArray cố định (220 particles theo màu ô gồm mảnh vỡ sắc, sao 4 cánh & tia lửa dài `SHAPE_STREAK`, 64 cell flash 50ms, board flash, 16 spring popups song ngữ `EN/VI` tự tách dòng, screen shake giảm chấn & PRNG xác định) | Pure TS (`shared/`, `themes/themeRegistry.ts`, `layout.ts`) |
| `render/fxOverdriveModel.ts` | 100% Pure TS Zero-GC Simulation cho hiệu ứng bùng nổ `M4.4`: bể cố định 16 dải sáng neon quét hàng/cột (`LineBeam`), 8 vòng sóng xung kích (`ShockwaveRing`), 4 tâm lóe điện ảnh Bom 3×3 / All Clear (`Flare`) & bộ máy trạng thái `ComboAuraState` đồng bộ 1 nước ân hạn theo `EventBus` | Pure TS (`shared/`, `themes/themeRegistry.ts`, `layout.ts`) |
| `render/fxOverdriveLayer.ts` | PixiJS v8 Zero-GC Additive GPU Layer dựng 1 `RenderTexture` nhẹ dùng chung cho dải sáng neon lõi trắng, vòng sóng xung kích đồng tâm & ngôi sao lóe tâm Bom 3×3 (pre-allocated sprites, `blendMode = 'add'`) | `pixi.js`, `fxOverdriveModel.ts`, `layout.ts` |
| `render/scoreFxModel.ts` | 100% Pure TS Zero-GC: phân loại hiệu ứng ăn điểm 5 bậc (`classifyScoreTier`), nhận diện khen ngợi nước đi thông minh song ngữ `EN/VI` (`evaluateSmartMovePraise`: Cross Clear, Multi-line, Combo, All Clear, Stage Clear) & mô phỏng `ScoreFlySimulation` (32 quả cầu điểm `Float32Array` bung ra rồi hút xoáy tăng tốc vào Điểm Tổng Header) | Pure TS (`shared/`, `themes/themeRegistry.ts`, `layout.ts`) |
| `render/stageClearSequence.ts` | 100% Pure TS: bộ điều phối trình tự Qua Màn 3 nhịp (`0.00s` nổ Combo & hút điểm nước đi → `0.72s` pháo hoa `QUA MÀN +THƯỞNG` & hút điểm thưởng → `1.68s` mở bảng chọn 4 thẻ 2×2) | Pure TS (`shared/types.ts`) |
| `render/fxPool.ts` | PixiJS v8 Zero-GC Object Pool Renderer lắng nghe Domain Events (`RUN_STARTED`, `PIECE_PLACED`, `LINES_CLEARED`, `COMBO_HIT`, `SCORE_GAINED`, `CORE_BROKEN`, `BOMB_DETONATED`, `STAGE_CLEARED`), vẽ 220 hạt + 32 cầu điểm bay vào Điểm Tổng Header (`onScoreOrbLand`), tích hợp `FxOverdriveLayer`, đẩy chromatic flash & báo cáo tổng `FX` | `pixi.js`, `fxModel.ts`, `scoreFxModel.ts`, `fxOverdriveModel.ts`, `fxOverdriveLayer.ts`, `shared/`, `themes/themeRegistry.ts`, `layout.ts` |
| **`src/audio/`** | **100% Procedural Web Audio API Synth** | Web Audio API |
| `audio/synthEngine.ts` | Quản lý `AudioContext` (Web Audio API + `webkitAudioContext`), mở khóa chuẩn trên chạm đầu tiên của Safari iPhone (`suspended`/`interrupted` + silent wake buffer), trộn 2 kênh `SFX`/`BGM` qua `masterGain` + `DynamicsCompressorNode` siết chống rè loa iPhone, giới hạn polyphony SFX (24), tự giảm âm/tạm dừng sạch khi tab ẩn (`visibilitychange`/`pagehide`) & 1 bộ đệm nhiễu dùng chung Zero-GC | Web Audio API, `themes/themeRegistry.ts` |
| `audio/sfxRecipes.ts` | 100% Pure TS: công thức âm thanh xác định cho đặt gạch (trầm theo trọng lượng + sub-thump mảnh lớn + tiếng gõ sắc), ăn hàng & Combo kiểu Balatro (`subPunch` + giai điệu lên tông + hợp âm đệm nhiều lớp + tầng `shimmer` Double/Triple/Quad/All Clear), nổ Bom 3×3 & vỡ gạch Lõi kèm chuỗi mảnh vỡ lách tách | Pure TS (`synthEngine.ts`) |
| `audio/sfx.ts` | Tạo hiệu ứng tổng hợp nhiều lớp theo `EventBus` & thao tác (`pickup`, `place`, `invalid`, `clear`, `comboAccent`, `coreBreak`, `bombDetonate`, `stageClear`, `buffPick`, `runOver`, `reroll`, `goldSpawn`) dùng công thức từ `sfxRecipes.ts` | `synthEngine.ts`, `sfxRecipes.ts`, `themes/themeRegistry.ts`, `shared/` |
| `audio/bgm.ts` | Bộ phát vòng nhạc nền 16 bước Zero-GC chạy theo `AudioContext.currentTime` lookahead cho đủ 5 chủ đề CRT (`DEEP_SPACE`, `SOLAR_DESERT`, `ABYSSAL_SEA`, `MIDNIGHT_SKY`, `ALIEN_PLANET`), gồm nhịp trống retro Kick/Hi-Hat êm + hòa âm ấm áp + bass & giai điệu chủ đề, không lấn SFX và dừng lịch nốt ngay khi tắt `BGM` | `synthEngine.ts`, `themes/themeRegistry.ts`, `shared/` |
| `audio/voiceAnnouncer.ts` | Bộ phát **Giọng Người Khen AI Song Ngữ (`EN / VI`)**: nạp trước & giải mã 16 clip `.mp3` siêu nhẹ (`public/audio/voice/{en,vi}/*.mp3`, tạo bởi `scripts/gen_voice_gemini.py` hỗ trợ Google AI Studio Gemini 2.5 TTS & Neural TTS) vào `AudioBuffer` chạy 0ms trễ qua `SynthEngine` (kèm hạ nhẹ BGM, cooldown chống dội, ghi đè theo độ ưu tiên & fallback Web Speech API) | `synthEngine.ts`, `render/scoreFxModel.ts`, `shared/` |
| **`src/ui/`** | **HUD & Overlays gọn nhẹ (Song ngữ EN / VI)** | Đọc state, gọi Commands |
| `ui/rewardIcons.ts` | Helper thuần zero-dependency cung cấp 18 biểu tượng SVG Retro (`24×24`, `currentColor`) cho đủ 18 `RewardCardId` (8 Relic, 4 Next-Stage Boost, 2 Mystery, 4 Pact) | Pure TS (`shared/types.ts`) |
| `ui/buffPickerOverlay.ts` | Modal chọn 1 trong **4 thẻ thưởng bố cục lưới 2×2** giữa các màn (kèm icon SVG Retro từ `rewardIcons.ts`, 4 nhóm: Relic, Next-Stage Boost, Mystery `?`, Pact `+ LỢI / - GIÁ`; phím `1/2/3/4`, tap chọn & `SKIP`, song ngữ `EN/VI`, ẩn hoàn toàn khi đang chơi) | `core/buffs.ts`, `shared/i18n.ts`, `shared/types.ts`, `ui/rewardIcons.ts`, `buffPickerOverlay.css` |
| `ui/buffPickerOverlay.css` | Style CRT retro lưới 2×2 chuẩn màn dọc iPhone (phân biệt 4 nhóm thẻ, 2 khối `+ LỢI` / `- GIÁ` cho Pact, biểu tượng `?` Mystery, animation thuần GPU `transform/opacity`, chuẩn Safe Area) | CSS |
| `ui/stageIntroModel.ts` | 100% Pure TS: dựng `StageIntroModel` gồm độ khó, luật hoàn thành 10 mục tiêu, số Lõi/Vàng/Gạch Cản/Khiên, thông báo mở Hộp Bí Ẩn `?` & chip Boost/Pact đang bật song ngữ `EN/VI` | `shared/i18n.ts`, `themes/themeRegistry.ts`, `shared/types.ts` |
| `ui/stageIntroOverlay.ts` | Màn Xem Mục Tiêu Đầu Màn chờ bấm **`START STAGE / BẮT ĐẦU`** (bỏ auto-close 1.35s, giữ đồng hồ & bàn cờ tạm dừng, hỗ trợ chạm nền có chống double-tap & `Space`/`Enter`) | `shared/i18n.ts`, `ui/stageIntroModel.ts` |
| `ui/hudModel.ts` | 100% Pure TS: tính tỉ lệ thanh tiến độ/đếm ngược 10 mục tiêu, cảnh báo khẩn cấp, `NEW BEST!`, guard kéo-thả/timer theo màn hình UI, sinh dữ liệu HUD / Run Over & re-export `stageIntroModel.ts` | `shared/i18n.ts`, `ui/stageIntroModel.ts`, `shared/types.ts` |
| `ui/hudView.ts` | PixiJS v8 Zero-GC Portrait HUD kính mờ nhẹ (`alpha ~0.80`) trong `hudRect`: **Điểm Tổng cỡ lớn căn giữa tự động** (đếm số trượt + nảy đàn hồi + halo khi cầu điểm bay tới), Stage badge + `BEST` bên trái, nút Pause (`II`, `36×30px`) góc trên-phải, thanh Mục Tiêu/Đếm Ngược & dải đáy rộng rãi cho Relic | `pixi.js`, `render/layout.ts`, `shared/i18n.ts`, `themes/themeRegistry.ts`, `ui/hudModel.ts` |
| `ui/relicTooltipModel.ts` | 100% Pure TS: bảng icon 8 Relic (`BUFF_ICONS`), định dạng nhãn huy hiệu có icon (`formatBadgePillLabel`) & mô tả hiệu lực/số lượt còn lại trực tiếp theo cấp (`formatRelicLiveEffect`, `buildRelicTooltipModel`, song ngữ `EN/VI`) | Pure TS (`core/rewardCatalog.ts`, `shared/i18n.ts`, `shared/types.ts`) |
| `ui/relicTooltipView.ts` | PixiJS v8 Zero-GC Popover giải thích tác dụng Relic nổi ngay dưới huy hiệu vừa bấm (mũi tên trỏ đúng badge, đồng bộ Light/Dark theme, tự ẩn sau 4.8s hoặc khi chạm ngoài / kéo gạch) | `pixi.js`, `render/layout.ts`, `shared/i18n.ts`, `themes/themeRegistry.ts`, `ui/relicTooltipModel.ts` |
| `ui/tomobyteCredit.ts` | Co-branding chuẩn thương hiệu TomoByte (`BLOKBIT · by TomoByte`, khiên Hearth Obsidian `4A-v2C` + slogan duy nhất `Kind tech, built together.` + link `tomobyte.com`) cho đáy Title & Pause/Settings (Dark & Light WCAG AA) | Pure DOM/SVG |
| `ui/titleModeView.ts` | Màn hình chọn 3 chế độ chơi (`ROGUELITE / CLASSIC / DAILY`) tại Title Screen (`BLOKBIT`): hiển thị kỷ lục tách biệt, nút `NORMAL/HARD`, thẻ Daily `YYYYMMDD` & pill `Made by [tb] TomoByte` | `core/gameModes.ts`, `platform/storage.ts`, `shared/i18n.ts`, `shared/types.ts`, `ui/tomobyteCredit.ts` |
| `ui/themeSelectorView.ts` | Bộ chọn Chủ đề CRT 6 ô (`AUTO / TỰ XOAY` + 5 chủ đề kèm 2 chấm màu đồng bộ Dark/Light) nhúng trong Pause / Settings, đổi tức thì toàn bộ nền/gạch/HUD/nhạc | `shared/i18n.ts`, `themes/themeRegistry.ts`, `shared/types.ts` |
| `ui/modeSessionHelper.ts` | Pure TS helper điều phối dữ liệu Title, baseline kỷ lục và chốt điểm Run Over tách biệt giữa `ROGUELITE`, `CLASSIC` & `DAILY` (khóa lượt chính thức đầu tiên trong ngày khi kết thúc lượt) | `core/gameModes.ts`, `platform/storage.ts`, `ui/hudModel.ts`, `ui/titleModeView.ts` |
| `ui/leaderboardSessionHelper.ts` | Điều phối `RunReplayRecorder`, gửi replay xác thực khi `RUN_OVER`, chia sẻ mã Seed thách đấu & đọc challenge URL (`?seed=...&board=...`) | `core/runReplay.ts`, `platform/leaderboardClient.ts`, `platform/storage.ts`, `shared/leaderboardI18n.ts` |
| `ui/leaderboardView.ts` | Màn hình Bảng Xếp Hạng Retro CRT 3 tab (`THẾ GIỚI / QUỐC GIA / BẠN BÈ`), lọc 4 chế độ (`DAILY / CLASSIC / NORMAL / HARD`), sửa nickname/quốc kỳ, kết bạn bằng mã ID, nút chơi Seed & fallback offline | `platform/challengeShare.ts`, `platform/leaderboardClient.ts`, `platform/storage.ts`, `shared/leaderboardI18n.ts`, `ui/leaderboardView.css` |
| `ui/leaderboardView.css` | Style Retro CRT (Dark & Light Mode) cho màn hình Bảng Xếp Hạng chuẩn Safe Area iPhone | CSS |
| `ui/overlays.ts` | Controller DOM CRT gọn nhẹ (ẩn `hidden` khi đang chơi): gắn `titleModeView`, `stageIntroOverlay`, Pause/Settings (`LANGUAGE`, `THEME MODE`, `themeSelectorView`, `CRT`/`SFX`/`BGM`/`VOICE`) & Run Over theo chế độ | `platform/storage.ts`, `shared/i18n.ts`, `ui/hudModel.ts`, `ui/stageIntroOverlay.ts`, `ui/themeSelectorView.ts`, `ui/titleModeView.ts`, `ui/overlays.css` |
| `ui/overlays.css` | Style Retro CRT cho Title, Stage Intro Banner, Pause/Settings (gồm pill `EN / VI`) & Run Over (GPU-only `transform/opacity`, chuẩn Safe Area & dấu tiếng Việt iPhone) | CSS |
| **`src/platform/`** | **Cầu nối Native iOS (Capacitor)** | Fallback an toàn trên Web |
| `platform/haptics.ts` | Cầu nối rung iOS Taptic Engine kết nối trực tiếp `@capacitor/haptics` (`impact`/`notification`/`selectionStart`/`selectionChanged`) với priority cooldown chống rung dội, nối `EventBus` & tự no-op an toàn trên Windows/Web browser | `@capacitor/core`, `@capacitor/haptics`, `shared/` |
| `platform/gameCenter.ts` | Cầu nối Apple Game Center (`com.tomobyte.blokbit.lb.{daily,classic,normal,hard}`): `authenticate`, `submitScore`, `openNativeLeaderboard`, nối trực tiếp plugin Swift `GameCenterPlugin` trên iOS & fallback no-op trên Web | `@capacitor/core`, `shared/leaderboardTypes.ts` |
| `platform/nativeBootstrap.ts` | Khởi chạy vòng đời Capacitor iOS native: full-bleed `StatusBar` đồng bộ Dark/Light Mode, ẩn `SplashScreen` sau frame PixiJS đầu tiên, pause/duck âm thanh theo `appStateChange`, xác thực Game Center im lặng & helper `isDebugEnabled()` | `@capacitor/app`, `@capacitor/core`, `@capacitor/splash-screen`, `@capacitor/status-bar`, `platform/gameCenter.ts`, `themes/themeRegistry.ts` |
| `ios/App/App/GameCenterPlugin.swift` | Native Swift `CAPBridgedPlugin` gọi trực tiếp Apple `GameKit` (`GKLocalPlayer`, `GKLeaderboard.submitScore`, `GKGameCenterViewController`), đăng ký qua `BlokbitBridgeViewController` trong `CapacitorView.swift` | Swift, Capacitor, GameKit |
| `scripts/gen_ios_assets.mjs` | Script sinh bộ App Icon `BLOKBIT` (`1024×1024` RGB không alpha), Splash Screen `2732×2732` có co-branding `by TomoByte` (`4A-v2C` Hearth Obsidian Shield), `apple-touch-icon` & SVG co-branding Dark/Light | Node, Chromium headless, Python PIL |
| `platform/storageSchema.ts` | Pure TS: schema & sanitize dữ liệu lưu bền vững (`NORMAL`/`HARD`, `classicRecord`, `dailyRecords` giới hạn 30 ngày gần nhất, `playerProfile`, `pendingSubmissions` hàng đợi offline, `settings`), tương thích ngược save cũ | Pure TS (`core/gameModes.ts`, `shared/i18n.ts`, `shared/leaderboardTypes.ts`, `shared/types.ts`, `themes/themeRegistry.ts`) |
| `platform/storage.ts` | Lưu bền vững kỷ lục tách biệt (`NORMAL`/`HARD`, `CLASSIC`, `DAILY`), hồ sơ người chơi & hàng đợi gửi điểm offline qua `StorageAdapter` sẵn sàng cho `@capacitor/preferences` & Safari Private Mode | `core/gameModes.ts`, `platform/storageSchema.ts`, `shared/leaderboardTypes.ts`, `shared/types.ts` |
| `platform/challengeShare.ts` | Tạo text & URL thách đấu theo Seed (`?seed=...&board=...`), `navigator.share` + fallback clipboard | `shared/leaderboardI18n.ts`, `shared/leaderboardTypes.ts` |
| `platform/leaderboardClient.ts` | Client kết nối VPS Leaderboard API (`VITE_LEADERBOARD_API_URL`) có timeout 6s, auto-flush hàng đợi offline, fallback offline an toàn & interface `GameCenterBridge` sẵn sàng cho `M5.1` | `core/gameModes.ts`, `platform/challengeShare.ts`, `platform/storage.ts`, `shared/leaderboardTypes.ts` |
| **`server/`** | **VPS Backend API & Docker (Traefik + Cloudflare Tunnel)** | Dùng chung `src/core/` |
| `server/src/store.ts` | `LeaderboardStore` + `MemoryLeaderboardStore` (xếp hạng `GLOBAL/COUNTRY/FRIENDS`, Top 100 + hạng cá nhân, khóa lượt chính thức `DAILY`, snapshot JSON) | `src/shared/leaderboardTypes.ts` |
| `server/src/httpHandler.ts` | Pure HTTP Router (`GET /health`, `POST /api/v1/scores` xác thực `verifyRunReplay`, `GET /api/v1/leaderboard`, `POST /api/v1/profile`) kèm rate-limit & CORS | `src/core/gameModes.ts`, `src/core/runReplay.ts`, `server/src/store.ts` |
| `server/src/index.mjs` | Node 22 HTTP server + lưu snapshot atomic ra `/data/leaderboard.json`, đóng gói qua `server/Dockerfile` & `server/docker-compose.yml` (`proxy-net` + Traefik) | Node 22 built-ins, `dist-server/leaderboardApi.mjs` |
| **`src/debug/`** | **Bộ Công Cụ Debug Tích Hợp (Dev-Only / Hidden Trigger)** | Đọc/Can thiệp có kiểm soát |
| `debug/debugBridge.ts` | Cầu nối dev-only (dynamic import, strip 100% ở Production) nối `DebugOverlay` + `ReplayRecorder` vào `RunController`, gồm cheat `BUFF`, `THEME` cycle/select, bật/tắt `CRT` đồng bộ Settings & telemetry `themeId`/`FX` | `core/`, `debug/`, `themes/`, `shared/` |
| `debug/debugOverlay.ts` | Panel ẩn Zero-GC (phím `D` trên PC hoặc chạm nhanh 5 lần nhãn `STAGE` trên iPhone): FPS/FX/MEM meter, Seed, Copy/Load Replay/Snapshot JSON, Board/Tray/Stage/Objective/Theme/Buff Cheats | `shared/types.ts`, `debugOverlay.css` |
| `debug/debugOverlay.css` | Style tối giản cho Debug Overlay (Safe Area iPhone, cho phép chọn/dán JSON, tự strip hoàn toàn khỏi Production bundle) | CSS |
| `debug/replayRecorder.ts` | Pure TS: ghi `seed` + danh sách `ReplayCommand` (`PLACE_PIECE`, `REDEAL_TRAY`, `CLEAR_BOARD`, `SPAWN_CORE`), parse/validate Replay JSON & chạy lại 100% xác định (`executeReplay`) | `core/`, `shared/` |
| **`src/shared/`** | **Định nghĩa dùng chung** | Không chứa business logic |
| `shared/types.ts` | Interface lõi lưới/mảnh gạch/đặt gạch & re-export `shared/runTypes.ts` | Pure TS |
| `shared/rewardTypes.ts` | Interface 8 `BuffId`, 4 `RewardCategory`, `StageBoostId`, `MysteryCardId`, `PactId`, `RewardOffer`, `MysteryOutcomeKind`, `RewardResolutionSummary`, `StageModifierEffects`, `SpawnerModifiers` | Pure TS |
| `shared/runTypes.ts` | Interface Run, `DifficultyMode`, 10 `ObjectiveType`, `BuffSnapshot`, Snapshot, Command (`PICK_REWARD`, `DEBUG_GRANT_REWARD`) & `DomainEventMap` (`REWARD_OFFERED`, `REWARD_PICKED`, `SHIELD_TRIGGERED`) | Pure TS (`shared/rewardTypes.ts`, `shared/types.ts`) |
| `shared/eventBus.ts` | Typed EventBus nhẹ (zero-dependency) | Pure TS |
| `shared/rewardI18n.ts` | Từ điển & formatter song ngữ `EN / VI` cho 4 nhóm thẻ thưởng (Next-Stage Boost, Mystery `?` & 7 thông báo mở thưởng, Pact `+ LỢI / - GIÁ`) + luật ngắn 10 mục tiêu cho Stage Intro | Pure TS (`shared/i18nCatalog.ts`, `shared/types.ts`) |
| `shared/i18nCatalog.ts` | Từ điển song ngữ `EN / VI` (UI, 10 Mục Tiêu, 8 Relic, 5 Chủ Đề, `NORMAL/HARD`, 3 lý do thua, nút `START STAGE / BẮT ĐẦU`) + `UI_MONO_FONT` | Pure TS (`shared/types.ts`) |
| `shared/i18n.ts` | Formatter song ngữ `EN / VI` Zero-GC cho Portrait HUD, Stage Intro, 10 Mục Tiêu, Buff, Skill, Hazard Drop & re-export `i18nCatalog.ts`, `rewardI18n.ts` | Pure TS (`shared/i18nCatalog.ts`, `shared/rewardI18n.ts`, `shared/types.ts`) |
| `shared/leaderboardTypes.ts` | Type & validator thuần cho Bảng Xếp Hạng (`DAILY/CLASSIC/NORMAL/HARD`, `GLOBAL/COUNTRY/FRIENDS`, `PlayerProfile`, `RunReplayPayload`, `GameCenterBridge`, danh sách quốc kỳ) | Pure TS (`shared/types.ts`) |
| `shared/leaderboardI18n.ts` | Từ điển & formatter song ngữ `EN / VI` cho Bảng Xếp Hạng, Hồ sơ, Bạn bè, Trạng thái xác thực Replay & Share Seed | Pure TS (`shared/i18nCatalog.ts`, `shared/leaderboardTypes.ts`) |
| **`Entry, Styles, Tests & CI`** | **Điểm khởi chạy, CSS Safe Area, Kiểm thử & CI** | Không chứa game logic |
| `index.html` | Viewport khóa zoom + `viewport-fit=cover` + meta iOS WebApp | HTML |
| `src/main.ts` | Entry point khởi chạy `mountApp` & dọn dẹp Vite HMR | `render/app.ts`, `styles/main.css` |
| `src/vite-env.d.ts` | Khai báo type cho Vite client (`*.css`, `import.meta.hot`, `VITE_ENABLE_DEBUG`) | `vite/client` |
| `src/styles/main.css` | Reset full-viewport `100dvh`, chặn bounce/select iOS Safari, biến Safe Area | CSS |
| `tests/layout.test.ts` | Unit tests thuần Node (12 tests) cho DPR cap, Safe Area mọi đời iPhone/Safari, thu hồi khoảng trống màn dọc, 3 chế độ `skillBarMode`, 3 slot khay & quy đổi tọa độ | `vitest`, `render/layout.ts` |
| `tests/relicTooltip.test.ts` | Unit tests thuần Node (3 tests) cho `ui/relicTooltipModel.ts`: icon & nhãn huy hiệu 8 Relic `EN/VI`, mô tả đầy đủ theo cấp & đếm lượt/Midas trực tiếp | `vitest`, `core/rewardCatalog.ts`, `ui/relicTooltipModel.ts` |
| `tests/dragMath.test.ts` | Unit tests thuần Node (11 tests) cho Touch Offset `+150px`, snap 4 góc, edge/magnetic forgiveness, Line-Clear Preview & pickup khay | `vitest`, `render/dragMath.ts`, `core/board.ts` |
| `tests/rng.test.ts` | Unit tests cho Mulberry32 PRNG, seed normalization, save/restore state & weighted pick | `vitest`, `core/rng.ts` |
| `tests/eventBus.test.ts` | Unit tests cho typed `EventBus` (`on`, `once`, `off`, `emit`, `clear`, `DomainEventMap`) | `vitest`, `shared/eventBus.ts` |
| `tests/pieces.test.ts` | Unit tests cho 37 mảnh gạch chuẩn hóa, trọng số và rút ngẫu nhiên xác định | `vitest`, `core/pieces.ts`, `core/rng.ts` |
| `tests/board.test.ts` | Unit tests biên lưới `8×8`, xóa hàng/cột giao nhau, `previewPlacement`, gạch lõi `CORE` & deadlock | `vitest`, `core/board.ts`, `core/pieces.ts`, `core/rng.ts` |
| `tests/scoring.test.ts` | Unit tests điểm đặt, 1–6+ line clear, Combo Multiplier & grace window, Buff modifiers, All Clear & Stage Bonus | `vitest`, `core/scoring.ts`, `core/board.ts`, `core/pieces.ts` |
| `tests/spawner.test.ts` | Unit tests Smart Piece Spawner (determinism, heavy cap, tight boards) & simulation 500 ván so sánh Smart vs Naive | `vitest`, `core/spawner.ts`, `core/board.ts`, `core/scoring.ts`, `core/rng.ts` |
| `tests/replayRecorder.test.ts` | Unit tests thuần Node (8 tests) cho Replay JSON round-trip 100% xác định, cheat commands, validation lỗi & `StageTapDetector` 5 lần chạm | `vitest`, `debug/replayRecorder.ts`, `debug/debugOverlay.ts` |
| `tests/objectives.test.ts` | Unit tests thuần Node (12 tests) cho điều kiện thắng & thua của cả 6 mục tiêu, chọn không trùng màn trước (100 màn), Boss Stage mỗi 4 màn, scaling độ khó & `ObjectiveModifiers` | `vitest`, `core/objectives.ts`, `core/rng.ts` |
| `tests/buffs.test.ts` | Unit tests thuần Node (9 tests) cho cả 6 Thẻ Buff, cộng dồn cấp độ, giới hạn 5 slot vs Debug bypass, bốc 1/3 xác định, Bomb 3×3 (`CORE`/`GOLD`/empty) & hóa vàng Midas | `vitest`, `core/buffs.ts`, `core/board.ts`, `core/runSnapshot.ts` |
| `tests/runController.test.ts` | Unit tests thuần Node (16 tests) cho vòng đời `Run -> Stage Clear -> Buff Pick -> Next Stage / Run Over`, cả 6 mục tiêu, cả 6 Thẻ Buff end-to-end, Rescue Guard, Snapshot & Debug Cheats | `vitest`, `core/runController.ts`, `core/board.ts`, `shared/eventBus.ts` |
| `tests/storage.test.ts` | Unit tests thuần Node (6 tests) cho `platform/storage.ts`: sanitize dữ liệu hỏng, lưu/đọc `bestScore` & `settings`, `CapacitorPreferencesPlugin` async adapter, fallback Safari Private Mode & lỗi adapter | `vitest`, `platform/storage.ts` |
| `tests/hudFlow.test.ts` | Unit tests thuần Node (7 tests) cho `ui/hudModel.ts`: tỉ lệ tiến độ/đếm ngược 6 mục tiêu, Stage Intro goals, guard tương tác/timer, `NEW BEST!`, parse Seed, move hints & Run Over model | `vitest`, `ui/hudModel.ts`, `core/objectives.ts`, `core/runController.ts` |
| `tests/themes.test.ts` | Unit tests thuần Node (6 tests) cho `themeRegistry.ts` & `TileAtlasCache`: toàn vẹn 5 chủ đề Retro CRT, xoay vòng Stage deterministic không trùng màn trước qua 100 màn, cycle nút Debug `THEME`, đồng bộ Stage Intro/HUD & LRU cache/destroy chống rò rỉ VRAM | `vitest`, `themes/themeRegistry.ts`, `themes/tileTextures.ts`, `ui/hudModel.ts`, `ui/hudView.ts` |
| `tests/i18n.test.ts` | Unit tests thuần Node (4 tests) cho `shared/i18n.ts`, `ui/hudModel.ts` & `platform/storage.ts`: toàn vẹn 100% key dịch `EN/VI` (UI, 6 mục tiêu, 6 buff, 5 chủ đề, 3 fail reason), format HUD/Stage Intro/Buff/Skill/moveHint, tương thích ngược storage cũ thiếu key `language` | `vitest`, `shared/i18n.ts`, `ui/hudModel.ts`, `platform/storage.ts` |
| `tests/crtFx.test.ts` | Unit tests thuần Node (9 tests) xác định cho `render/crtFilter.ts` & `render/fxModel.ts`: sanitize config, GLSL uniform/clamp contract, suy giảm chromatic flash, màu hạt vỡ theo ô (`1..6`/`CORE`/`GOLD`), white clear flash 50ms, spring popups song ngữ `EN/VI` không đè chữ, screen shake tăng theo độ nổ & hồi về `(0, 0)`, giới hạn pool Zero-GC & tích hợp end-to-end `RunController`/`EventBus` | `vitest`, `render/crtFilter.ts`, `render/fxModel.ts`, `core/runController.ts`, `shared/eventBus.ts` |
| `tests/brickPhysics.test.ts` | Unit tests thuần Node (7 tests) xác định cho `render/brickPhysics.ts`: trọng lượng mảnh đơn điệu 1 ô -> 3×3, lò xo nghiêng kéo & bóng đổ độ cao, ép dẹt/nảy gạch & nhún bàn cờ tự ngủ, sóng lực lan sang gạch hàng xóm (thả mảnh / ăn hàng / Bom 3×3), Hit-Stop 36–45ms không khóa thao tác kéo & tích hợp `RunController`/`EventBus` | `vitest`, `render/brickPhysics.ts`, `core/runController.ts`, `shared/eventBus.ts` |
| `tests/audio.test.ts` | Unit tests thuần Node (7 tests) xác định cho `audio/synthEngine.ts`, `audio/sfxRecipes.ts`, `audio/sfx.ts` & `audio/bgm.ts`: mở khóa Safari, chống clip compressor, fade/suspend khi tab ẩn, tắt/mở riêng SFX & BGM + ducking + polyphony cap (24), đặt gạch đầm tay/sub-thump/snap, sub-punch/hợp âm/shimmer theo cấp nổ & Combo, Bom/Lõi lách tách, 5 chủ đề BGM có Kick/Hi-Hat & hòa âm ấm & tích hợp `RunController`/`EventBus` | `vitest`, `audio/`, `core/runController.ts`, `themes/themeRegistry.ts`, `shared/eventBus.ts` |
| `tests/vfxOverdrive.test.ts` | Unit tests thuần Node (5 tests) xác định cho `render/fxOverdriveModel.ts`, `render/boardGlowView.ts` & `render/fxModel.ts`: dải sáng neon quét hàng/cột, vòng sóng xung kích & tâm lóe Bom 3×3/All Clear/Phá Lõi/Qua Màn, giới hạn pool Zero-GC, hào quang `Combo Hype Aura` 3 cấp + 1 nước ân hạn, tia lửa dài `SHAPE_STREAK` & tích hợp `RunController`/`EventBus` | `vitest`, `render/fxOverdriveModel.ts`, `render/boardGlowView.ts`, `render/fxModel.ts`, `core/runController.ts`, `shared/eventBus.ts` |
| `tests/haptics.test.ts` | Unit tests thuần Node (4 tests) xác định cho `platform/haptics.ts`: no-op an toàn trên Web/Windows, nhận diện Capacitor Native, ánh xạ độ mạnh theo trọng lượng mảnh/ăn hàng/thông báo, priority cooldown chống rung dội & tích hợp `EventBus` | `vitest`, `platform/haptics.ts`, `shared/eventBus.ts` |
| `tests/difficulty.test.ts` | Unit tests thuần Node (7 tests) xác định cho `M4.5`: độ khó `NORMAL`/`HARD`, Boss mỗi 3 màn, scaling Màn 3+, thắt chặt `PieceSpawner`, gạch cản đầu màn & gạch rơi không auto-clear, cả 4 mục tiêu mới (`DOUBLE_TROUBLE`, `GOLD_RUSH`, `CROSS_BLITZ`, `SURVIVAL_WAVE`), lưu riêng `bestScore`/`bestStage` theo chế độ & song ngữ `EN/VI` | `vitest`, `core/difficulty.ts`, `core/objectives.ts`, `core/runController.ts`, `platform/storage.ts`, `shared/i18n.ts`, `ui/hudModel.ts` |
| `tests/rewards.test.ts` | Unit tests thuần Node (8 tests) xác định cho `M4.6`: toàn vẹn 18 thẻ 4 nhóm & song ngữ `EN/VI`, bốc 4 thẻ 2×2 + fallback, `AEGIS SHIELD` cứu bàn & `POCKET MAGNET` mảnh nhỏ, cả 4 Next-Stage Boosts, 2 Mystery `?` đủ 7 kết quả, 4 Pacts `+ LỢI / - GIÁ`, Manual Stage Intro Ready model & Snapshot round-trip | `vitest`, `core/buffs.ts`, `core/rewardEngine.ts`, `core/runController.ts`, `core/spawner.ts`, `shared/i18n.ts`, `ui/hudModel.ts` |
| `tests/scorePolish.test.ts` | Unit tests thuần Node (5 tests) cho `feat/ui-polish`: độ khó ngẫu nhiên `StageIntensity` theo `seed`, sự kiện `SCORE_GAINED`, phân loại 5 bậc ăn điểm & khen nước đi thông minh `EN/VI`, mô phỏng 32 cầu điểm Zero-GC `ScoreFlySimulation` khớp 100% tổng điểm, `VoiceAnnouncer` cooldown/priority & `voiceMuted` storage | `vitest`, `core/difficulty.ts`, `core/runController.ts`, `render/scoreFxModel.ts`, `audio/voiceAnnouncer.ts`, `platform/storage.ts`, `ui/hudModel.ts` |
| `tests/lightTheme.test.ts` | Unit tests thuần Node (5 tests) cho `feat/light-theme`: toàn vẹn & tương phản 5 bảng màu Sáng Retro Poster (không `#FFFFFF`, giữ nguyên 100% `DARK`), `CRT_LIGHT_CONFIG` tắt scanline đen, `TileAtlasCache` tách khóa `(themeId, mode)`, lưu bền vững & tương thích ngược `themeMode` trong storage, màu VFX/cầu điểm/Relic accent độ tương phản cao & song ngữ `EN/VI` | `vitest`, `themes/themeRegistry.ts`, `themes/tileTextures.ts`, `render/crtFilter.ts`, `render/fxModel.ts`, `render/scoreFxModel.ts`, `platform/storage.ts`, `shared/i18n.ts` |
| `tests/gameModes.test.ts` | Unit tests thuần Node (6 tests) cho `M4.7`: Classic Endless vô tận không mục tiêu/đồng hồ/Relic, Daily Challenge chung `seed = YYYYMMDD` xác định, khóa lượt chính thức đầu tiên & tách kỷ lục theo ngày, Theme Selector (`AUTO` vs pin 5 chủ đề), lưu/đọc tương thích ngược & song ngữ `EN/VI` | `vitest`, `core/gameModes.ts`, `core/runController.ts`, `platform/storage.ts`, `themes/themeRegistry.ts`, `ui/hudModel.ts`, `ui/modeSessionHelper.ts` |
| `tests/leaderboard.test.ts` | Unit & integration tests thuần Node (5 tests) cho `M4.8`: xác thực replay thật cả 4 chế độ (`DAILY/CLASSIC/NORMAL/HARD`), chặn điểm giả/nước đi gian lận/seed Daily sai, API `GLOBAL/COUNTRY/FRIENDS` + khóa lượt chính thức `DAILY` + snapshot round-trip, fallback offline & auto-flush hàng đợi, Share Seed URL & song ngữ `EN/VI` | `vitest`, `core/runReplay.ts`, `server/src/`, `platform/leaderboardClient.ts`, `platform/storage.ts`, `shared/leaderboardI18n.ts` |
| `tests/platformNative.test.ts` | Unit tests thuần Node (8 tests) cho `M5.1`: ánh xạ 4 ID Apple Game Center, guard/detect plugin native, auto-auth & submit/open, cờ Production `isDebugEnabled`, vòng đời `createNativeShell` (StatusBar Dark/Light, SplashScreen hide, `appStateChange`, cleanup) & invariants thương hiệu TomoByte (`4A-v2C` shield, `Kind tech, built together.`, `tomobyte.com`) | `vitest`, `platform/gameCenter.ts`, `platform/nativeBootstrap.ts`, `ui/tomobyteCredit.ts` |
| `.github/workflows/ci.yml` | GitHub Actions CI (`npm ci` -> `typecheck` -> `test` -> `build`, Node 22) | GitHub Actions |

---

## 3. Luật Chống Lag 60fps & Chống Phình Bộ Nhớ Trên iPhone

1. **Cap độ phân giải WebGL**: Luôn đặt `resolution: Math.min(window.devicePixelRatio || 1, 2)`. Màn iPhone 3x nếu render ở 3x sẽ tốn **2.25× pixel fill-rate** vô ích khi chạy kèm CRT shader -> khóa ở `2` vẫn siêu nét mà mát máy, giữ 60fps cứng.
2. **Zero-GC trong `ticker.add(dt)`**:
   - Không tạo `new Sprite`, `new Text`, `new Graphics`, `{}` hay `.map()/.filter()` trong vòng lặp render 60fps.
   - `fxPool.ts` khởi tạo sẵn hồ chứa (vd: 120 particle sprites + 16 floating text objects) lúc boot và chỉ bật/tắt `visible = true/false`.
3. **Cache Texture gạch theo chủ đề**:
   - Mỗi khi đổi màn/chủ đề, `tileTextures.ts` vẽ 1 lần ra `RenderTexture` cho các màu gạch của chủ đề đó -> tất cả 64 ô trên bàn & 3 mảnh ở khay dùng chung `Sprite` tham chiếu tới Texture đã cache (chỉ tốn **1–2 WebGL draw calls**!).
4. **Hủy sạch bộ nhớ khi đổi chủ đề (No Memory Leak)**:
   - Khi chuyển sang màn mới, hủy (`destroy`) RenderTexture cũ nếu không tái sử dụng hoặc giữ bảng cache cố định 5 chủ đề nhẹ (< 15MB VRAM tổng).
5. **Chỉ cập nhật HUD khi giá trị thay đổi (Dirty Flag)**:
   - Không ghi `element.textContent = ...` 60 lần/giây; chỉ update DOM HUD khi điểm/giây/mục tiêu thực sự thay đổi.
6. **Không bao giờ để file > 300 dòng**: Khi bắt đầu phình, tách ngay theo nguyên tắc 1 trách nhiệm / 1 file.

---

## 4. BẢN ĐỒ DEBUG (Symptom -> Đúng File -> Cách Kiểm Tra Nhanh)

> Khi gặp lỗi ở bất kỳ đâu, **KHÔNG đọc toàn bộ dự án**. Tra bảng này và chỉ mở đúng 1–2 file tương ứng!

| Triệu chứng lỗi (Bạn thấy gì?) | Kiểm tra NGAY file này | Cách chẩn đoán nhanh |
|---|---|---|
| **Kéo gạch bị lệch tay / che ngón tay / snap sai ô** | `src/render/dragMath.ts`, `src/render/dragController.ts`, `src/render/layout.ts` | Chạy `npm run test -- dragMath.test.ts` & kiểm tra `TOUCH_OFFSET_Y` / `MAGNETIC_SNAP_RADIUS` |
| **Gạch đặt được chỗ không hợp lệ / không đặt được chỗ trống** | `src/core/board.ts` | Chạy `npm run test -- board.test.ts` + copy Seed lỗi |
| **Ăn hàng/cột sai, không xóa gạch, hoặc tính sai điểm / combo** | `src/core/board.ts`, `src/core/scoring.ts` | Bật Debug Overlay -> export State Snapshot -> viết 1 unit test tái hiện |
| **Ra 3 mảnh "chết chắc" vô lý khi bàn còn trống** | `src/core/spawner.ts` | Kiểm tra hàm kiểm tra khả năng đặt (`canFitAny`) + test seed |
| **Mục tiêu màn không tăng tiến độ / không báo qua màn / không xử lý thua** | `src/core/objectives.ts`, `src/core/runController.ts` | Dùng Debug Cheat "Jump Objective" để test cô lập từng loại mục tiêu |
| **Thẻ Buff không có tác dụng hoặc cộng dồn sai** | `src/core/buffs.ts`, `src/core/scoring.ts` | Dùng Debug Cheat "Grant Buff" + kiểm tra unit test `buffs.test.ts` |
| **Hiệu ứng vỡ gạch/chữ điểm bị lag, tụt FPS trên iPhone** | `src/render/fxPool.ts`, `src/render/crtFilter.ts`, `src/render/app.ts` | Xem FPS & Active Particles trên Debug Overlay; thử tắt CRT toggle để cô lập shader vs particles |
| **Gạch nghiêng quá gắt, bàn cờ nhún lệch hoặc Hit-Stop làm khựng kéo** | `src/render/brickPhysics.ts`, `src/render/boardView.ts`, `src/render/dragController.ts`, `src/render/app.ts` | Chạy `npm run test -- brickPhysics.test.ts`; kiểm tra hằng số lò xo/trần `MAX_DRAG_TILT_RAD`/`HITSTOP_MAX_SECONDS` & xác nhận `dragController.update(dt)` luôn nhận `dt` thật |
| **Đổi màn nhưng nền / texture gạch không đổi hoặc bị vỡ màu** | `src/themes/themeRegistry.ts`, `src/themes/tileTextures.ts`, `src/render/backgroundView.ts` | Dùng Debug Cheat "Cycle Theme" kiểm tra cả 5 chủ đề liên tiếp |
| **Mất tiếng trên iPhone Safari / iOS app** | `src/audio/synthEngine.ts` | Kiểm tra `AudioContext.state === 'running'` sau sự kiện `pointerdown` đầu tiên |
| **Không rung Haptic trên iPhone / văng lỗi trên Windows** | `src/platform/haptics.ts` | Kiểm tra `Capacitor.isNativePlatform()` guard |
| **Giao diện bị lẹm vào Dynamic Island / tai thỏ / thanh Home** | `src/render/layout.ts`, `src/ui/hudView.ts`, `index.html` (`viewport-fit=cover`) | Kiểm tra biến CSS `env(safe-area-inset-top/bottom)` |
| **Không lưu được Best High Score sau khi tắt app** | `src/platform/storage.ts` | Kiểm tra key lưu trữ & luồng ghi khi phát sự kiện `RUN_FAILED` |

---

## 5. Đặc Tả Bộ Công Cụ Debug Tích Hợp (`src/debug/`)
Xây dựng sớm từ **Milestone 2** để debug cực sướng trên cả PC lẫn iPhone thật:
- **Cách bật/tắt**:
  - Trên Windows: nhấn phím `D`.
  - Trên iPhone: chạm nhanh **5 lần liên tiếp** vào nhãn `STAGE` (tắt hẳn hoặc khóa cờ `VITE_ENABLE_DEBUG=false` khi build bản phát hành App Store).
- **Tính năng trong Debug Overlay**:
  1. **Perf Meter**: FPS hiện tại, số Particle đang active trong Pool, bộ nhớ JS (nếu trình duyệt hỗ trợ).
  2. **Deterministic Seed Box**: Hiện `Run Seed` hiện tại + nút **Copy Replay JSON** (gồm `seed` + lịch sử nước đi) + ô nhập `Seed` để tái hiện lỗi giống hệt 100%.
  3. **Instant Cheats**:
     - `Next Stage` / `Win Stage` / `Trigger Fail`
     - Chọn nhanh 1 trong 6 **Objective** để test
     - Chọn nhanh 1 trong 5 **Theme** để soi đồ họa & texture
     - Cấp nhanh bất kỳ **Buff Card** nào
     - Bật/tắt **CRT Shader** để đo chênh lệch FPS.
