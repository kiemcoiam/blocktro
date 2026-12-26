# GAME_DESIGN.md — Tài Liệu Thiết Kế Game **BLOCKTRO**

## 1. Ý Tưởng Cốt Lõi (Elevator Pitch)
**BLOCKTRO** là game xếp hình kéo-thả 8x8 phong cách **Retro CRT Roguelite** (lấy cảm hứng từ cảm giác bùng nổ điểm số, nhịp điệu và thẩm mỹ màn hình CRT của *Balatro*) dành cho **iPhone / iOS**.

Thay vì chơi lặp đi lặp lại một màn duy nhất chỉ tăng điểm trần, mỗi màn (Stage) trong một lượt chơi (Run) đưa ra **một mục tiêu hoàn toàn khác biệt**, **một bối cảnh hình ảnh & texture gạch mới**, và thưởng **Thẻ Buff (Relic)** giữa các màn để người chơi tạo nên các combo phá kỷ lục.

- **Ngôn ngữ trong game**: Song ngữ **English (`EN`) / Tiếng Việt (`VI`)** có dấu gọn, sắc nét (mặc định `EN`, bật/chuyển tức thì `LANGUAGE: EN / VI` trong Settings và lưu bền vững).
- **Nền tảng mục tiêu**: iOS Portrait (iPhone 12–16 Pro Max, hỗ trợ đầy đủ Safe Area / Dynamic Island / Notch), test nhanh qua trình duyệt Windows & Safari iPhone LAN.

---

## 2. Vòng Lặp Chơi Chính (Roguelite Run Loop)

```mermaid
flowchart TD
    A["Title / Start Run (Seeded RNG)"] --> B["Stage Intro Banner (Theme + Objective)"]
    B --> C["Play Stage on Fresh 8x8 Board"]
    C --> D{"Objective Met?"}
    D -- Yes --> E["Stage Clear Fanfare + Bonus Points -> Run Total"]
    E --> F["Pick 1 of 3 Retro Buff Cards"]
    F --> G["Next Stage (New Objective + New Theme + New Tile Texture)"]
    G --> B
    D -- No --> H{"Out of Moves / No Valid Fit / Time Up?"}
    H -- No --> C
    H -- Yes --> I["Run Over: Final Run Score vs Best High Score"]
    I --> A
```

### Quy Tắc Cốt Lõi
- **Lưới chơi**: `8 × 8` ô (chuẩn Block Blast: ô lớn, dễ kéo chính xác bằng ngón tay trên màn hình iPhone, nhịp ăn combo nhanh).
- **Khay gạch (Tray)**: Luôn phát **3 mảnh (pieces)** một đợt. Chỉ phát đợt 3 mảnh mới khi đã đặt hết cả 3 mảnh hiện tại (trừ khi dùng kỹ năng Reroll).
- **Ăn điểm**: Lấp đầy bất kỳ hàng ngang (8 ô) hoặc cột dọc (8 ô) nào -> xóa đồng thời tất cả hàng/cột đầy -> cộng điểm + kích hoạt hiệu ứng nổ + tăng chuỗi **Combo**.
- **Qua màn**: Hoàn thành Mục tiêu màn -> cộng **Stage Clear Bonus** vào **Run Total Score** -> mở màn hình chọn **1 trong 3 Thẻ Buff** -> sang màn mới với **bàn 8×8 sạch hoàn toàn** (Fresh Board), **nền mới**, **texture gạch mới**, **mục tiêu mới**.
- **Thua lượt (Run Over)**:
  - Không còn vị trí hợp lệ nào trên bàn cho các mảnh còn lại trong khay, HOẶC
  - Hết thời gian (ở màn `TIME_ATTACK`) / hết lượt đặt (ở màn `LINE_HUNTER`) mà chưa đạt mục tiêu.
  - Chốt **Run Total Score**, cập nhật **BEST (High Score)** lưu offline, cho phép **NEW RUN** ngay trong 1 chạm.

---

## 3. Hệ Thống Tính Điểm & Combo (Balatro Juice)
- **Đặt gạch**: `+10 pts` × số ô của mảnh gạch vừa đặt.
- **Xóa hàng/cột (Line Clear)**:
  - 1 hàng/cột: `+100 pts`
  - 2 hàng/cột cùng lúc (Double): `+300 pts`
  - 3 hàng/cột cùng lúc (Triple): `+600 pts`
  - 4+ hàng/cột cùng lúc (MEGA!): `+1000+ pts`
- **Combo Multiplier (Chuỗi ăn liên tiếp)**:
  - Mỗi nước đi liên tiếp có ăn hàng/cột (hoặc trong vòng tối đa 3 nước theo kiểu Block Blast — chốt **chuỗi ăn liên tiếp không đứt quá 1 lượt đặt** để giữ căng thẳng cao; dễ cân chỉnh trong config `SCORING_CONFIG`).
  - Hệ số nhân tăng dần: `x1.0 -> x1.5 -> x2.0 -> x2.5 -> x3.0 -> ...`
  - Âm thanh tăng cao độ theo từng bậc combo + chữ nảy `COMBO x3!` + rung nhẹ màn hình + Haptic mạnh dần.
- **All Clear Bonus**: Dọn sạch 100% bàn cờ trong khi đang chơi: `+500 pts` + hiệu ứng chớp CRT.
- **Stage Clear Bonus**: `+250 × StageNumber` cộng thẳng vào **Run Total Score** khi qua màn.

---

## 4. Bộ 10 Mục Tiêu Màn Đa Dạng & Độ Khó (`NORMAL` / `HARD`)
Game là **Endless Roguelite** (chơi vô tận, phá kỷ lục `BEST SCORE` & `BEST STAGE` riêng cho `NORMAL` và `HARD`). Mỗi màn chọn một loại mục tiêu **khác với màn liền trước**, **Boss Stage mỗi 3 màn** (`Màn 3, 6, 9, 12...`), tăng dốc mạnh từ Màn 3+ kèm cụm gạch cản trên bàn cờ ở màn cao (`Màn 4+` Normal / `Màn 2+` Hard; `HARD` thưởng **×1.5 Stage Bonus**):

| ID | Tên Hiển Thị (`EN` / `VI`) | Luật Hoàn Thành | Điều Kiện Thua Riêng | Nhịp Cảm Xúc |
|---|---|---|---|---|
| `SCORE_TARGET` | **SCORE RUSH** / **ĐUA ĐIỂM** | Đạt đủ `X` điểm trong màn này | Hết chỗ đặt gạch | Khởi động, tự do sáng tạo |
| `TIME_ATTACK` | **BEAT THE CLOCK** / **CHẠY ĐUA THỜI GIAN** | Đạt `X` điểm trong `Y` giây | Hết giờ hoặc hết chỗ | Gấp gáp, adrenaline cao |
| `COMBO_STREAK` | **COMBO FEVER** / **CHUỖI COMBO** | Đạt chuỗi Combo `xX` liên tiếp | Hết chỗ đặt gạch | Đều tay, giữ nhịp ăn |
| `BIG_BLAST` | **ONE BIG SHOT** / **MỘT PHÁT BÙNG NỔ** | Ghi `X+` điểm (hoặc ăn `3–4+` hàng) trong **1 nước duy nhất** | Hết chỗ đặt gạch | Xếp mồi, nổ 1 phát cực đã |
| `LINE_HUNTER` | **LINE HUNTER** / **THỢ SĂN HÀNG** | Xóa đủ `X` hàng/cột trong tối đa `Y` lượt | Hết lượt hoặc hết chỗ | Chiến thuật, tính từng nước |
| `CORE_BREAKER` | **CORE BREAKER** / **PHÁ LÕI VÀNG** *(Boss mỗi 3 màn)* | Phá sạch toàn bộ `X` **Gạch Lõi Vàng** trên bàn | Hết chỗ đặt gạch | Giải đố, cảm giác hạ Boss |
| `DOUBLE_TROUBLE` | **DOUBLE TROUBLE** / **ĐÒN KÉP** | Thực hiện `X` pha ăn **≥ 2 hàng/cột cùng lúc** trong `Y` lượt | Hết lượt hoặc hết chỗ | Dàn trận lớn, ăn đôi/ăn ba |
| `GOLD_RUSH` | **GOLD RUSH** / **SĂN GẠCH VÀNG** | Xóa đủ `X` ô **Gạch Vàng** rải sẵn trong `Y` lượt | Hết lượt hoặc hết chỗ | Nhắm mục tiêu, phối hợp Bom/Midas |
| `CROSS_BLITZ` | **CROSS BLITZ** / **CHỮ THẬP** | Xóa đủ **cả `X` hàng ngang VÀ `X` cột dọc** trong cùng màn | Hết chỗ đặt gạch | Cân bằng cả 2 trục lưới |
| `SURVIVAL_WAVE` | **SURVIVAL WAVE** / **ÁP LỰC SINH TỒN** | Xóa đủ `X` hàng khi cứ mỗi `2–3` lượt tự **rơi thêm gạch cản** | Hết chỗ đặt gạch | Sinh tồn áp lực cao |

---

## 5. Bộ 6 Thẻ Buff / Relic Kiểu Balatro (MVP)
Sau khi qua màn, người chơi được chọn **1 trong 3 thẻ ngẫu nhiên** (tối đa mang theo 4–5 thẻ hiển thị gọn trên HUD, có thể cộng dồn cấp độ nếu bốc trùng):

| ID | Tên Thẻ (EN) | Tác Dụng |
|---|---|---|
| `COMBO_AMPLIFIER` | **OVERDRIVE** | Tăng thêm `+0.5x` vào mọi bậc Combo Multiplier |
| `REROLL_TRAY` | **FRESH HAND** | Mở nút **REROLL** (1 lần miễn phí/màn) để đổi 3 mảnh ở khay hiện tại |
| `TIME_WARP` | **CHRONO CHIP** | `+15s` cho màn `BEAT THE CLOCK` và `+3 moves` cho màn `LINE HUNTER` |
| `LINE_SHARPER` | **PRISM EDGE** | `+40%` điểm thưởng khi ăn từ 2 hàng/cột trở lên cùng lúc |
| `SAFETY_BOMB` | **NOVA BLAST** | Mở nút **BOMB** (1 lần/màn): chạm vào 1 ô trên bàn để phá hủy vùng `3×3` khi bí |
| `GOLDEN_TOUCH` | **MIDAS CIRCUIT** | Cứ mỗi 5 nước đặt gạch, 1 ô trên bàn hóa vàng — xóa ô vàng thưởng ngay `+150 pts` |

---

## 6. Bộ 5 Chủ Đề Hình Ảnh Retro CRT (Đổi Mỗi Màn)
Mỗi khi qua màn, game chuyển sang chủ đề mới: **Background mới + Bảng màu CRT mới + Texture gạch mới + Tông nhạc Synth mới**.

| ID | Tên Chủ Đề | Background (Hybrid Retro Art + CRT Shader) | Texture Viên Gạch | Bảng Màu Chủ Đạo |
|---|---|---|---|---|
| `DEEP_SPACE` | **DEEP SPACE** | Tinh vân vũ trụ, sao lấp lánh trôi chậm | Tinh thể neon viền phát sáng | Tím đậm, xanh cyan, hồng magenta |
| `SOLAR_DESERT` | **SOLAR DESERT** | Cồn cát hoàng hôn mặt trời retro chia vạch | Đá khắc cổ đại ánh vàng đồng | Cam cháy, đỏ đất, vàng cát |
| `ABYSSAL_SEA` | **ABYSSAL SEA** | Đáy biển sâu với bọt sáng & tia nước | San hô / ngọc lam trong suốt | Xanh biển sâu, ngọc lục bảo, xanh lơ |
| `MIDNIGHT_SKY` | **MIDNIGHT SKY** | Bầu trời đêm trăng lưỡi liềm & sao băng | Gạch thiên văn viền đồng thau | Xanh chàm đêm, vàng sao, tím nhạt |
| `ALIEN_PLANET` | **ALIEN PLANET** | Hành tinh có vành đai kiểu sci-fi thập niên 80 | Kim loại plasma có rãnh mạch | Xanh độc acid, tím đậm, đỏ cam |

### Phong Cách Đồ Họa & Hiệu Ứng Kiểu Balatro
- **Shader CRT tinh tế** (có nút tắt/bật trong Settings cho người không thích): đường quét scanline mảnh, bo tối viền (vignette), lệch sắc nhẹ (chromatic aberration) khi nổ lớn.
- **Chuyển động có sức sống (Juice)**:
  - Thẻ Buff & tiêu đề dao động nhẹ nhàng (idle float/tilt).
  - Đặt gạch có độ nảy lò xo (squash & stretch) + bụi sáng nhỏ.
  - Ăn hàng/cột: chớp trắng 50ms -> gạch vỡ thành hạt pixel bay tỏa -> màn hình rung nhẹ theo số hàng ăn -> chữ điểm nảy to bật lò xo (`+600`, `COMBO x4!`).

---

## 7. Bố Cục Màn Hình iPhone (Portrait Full-Bleed)

```text
┌────────────────────────────────────┐  <- Safe Area Top (Dynamic Island / Notch)
│ [STAGE 3]   [SCORE]  [TOTAL] [BEST]│  <- Thanh điểm & Kỷ lục (cực gọn)
│ ┌────────────────────────────────┐ │
│ │ 🎯 ONE BIG SHOT: 600 PTS (0/1) │ │  <- Banner Mục Tiêu + Progress Bar / Timer
│ └────────────────────────────────┘ │
│ [Buff1] [Buff2] [Buff3]      [⏸][🔊]│  <- Icon Thẻ Buff đang giữ + Pause/Audio
├────────────────────────────────────┤
│                                    │
│      ┌──────────────────────┐      │
│      │                      │      │
│      │   8 x 8 RETRO GRID   │      │  <- Sát 2 mép màn hình (padding ~12-16px)
│      │  (100% PixiJS WebGL) │      │     Khung viền CRT phát sáng theo chủ đề
│      │                      │      │
│      └──────────────────────┘      │
│                                    │
├────────────────────────────────────┤
│  [REROLL]                [BOMB]    │  <- Nút kỹ năng (chỉ hiện khi có Buff)
│   ┌──────┐   ┌──────┐   ┌──────┐   │
│   │Piece1│   │Piece2│   │Piece3│   │  <- Khay 3 mảnh tiếp theo
│   └──────┘   └──────┘   └──────┘   │
└────────────────────────────────────┘  <- Safe Area Bottom (Home Indicator)
```

### Luật Cảm Giác Kéo Thả Trên iPhone (Touch UX — Cực Quan Trọng)
1. **Touch Offset (+65px)**: Khi ngón tay chạm kéo mảnh ở khay dưới, mảnh phóng to đúng tỷ lệ ô lưới và **nâng cao hơn đầu ngón tay ~65px** để ngón tay **không bao giờ che khuất ô đặt**.
2. **Ghost Preview**: Ngay khi mảnh bay vào vùng hợp lệ trên lưới 8×8, hiện bóng mờ chính xác các ô sẽ đặt.
3. **Clear Highlight Preview**: Nếu vị trí bóng mờ sẽ làm đầy hàng/cột nào, **toàn bộ hàng/cột đó phát sáng nhấp nháy ngay lập tức** trước khi người chơi thả tay!
4. **Smart Piece Spawner**: Thuật toán chia 3 mảnh kiểm tra bàn cờ hiện tại để đảm bảo **ít nhất 1–2 mảnh đặt được** ở các giai đoạn đầu/giữa màn (tránh chia 3 mảnh "chết oan" gây ức chế), vẫn giữ tính thử thách khi bàn đã gần đầy.

---

## 8. Âm Thanh & Rung Phản Hồi (100% Procedural Web Audio + iOS Haptics)
- **Không phụ thuộc file âm thanh nặng**, tạo 100% bằng Web Audio API synthesizer:
  - `sfx_pickup`: Tiếng "bíp" mềm khi nhấc gạch.
  - `sfx_place`: Tiếng "cộp" retro đầm tay + Haptic `ImpactLight`.
  - `sfx_invalid`: Tiếng "tịt" trầm khi thả sai chỗ.
  - `sfx_clear(lines, combo)`: Hợp âm chiptune **tăng cao độ theo từng bậc combo** (chuẩn cảm giác gây nghiện kiểu Balatro) + Haptic `ImpactMedium` / `ImpactHeavy`.
  - `sfx_stage_clear`: Khúc fanfare 8-bit chiến thắng + Haptic `NotificationSuccess`.
  - `sfx_buff_pick`: Tiếng lật bài / nạp năng lượng.
  - `bgm_loop(theme)`: Vòng nhạc nền lo-fi retro synth tối giản, tự đổi thang âm (scale) và âm sắc (waveform) theo 5 chủ đề màn (có nút Mute độc lập BGM/SFX).
