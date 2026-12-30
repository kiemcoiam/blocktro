# Hướng Dẫn Build iOS, TestFlight & Nộp App Store Connect — **BLOKBIT · by TomoByte**

> Tài liệu triển khai thực tế từ **Windows + GitHub Actions `macos-latest`** (không cần sở hữu máy Mac).  
> **Luật an toàn tuyệt đối**: Repo `kiemcoiam/blocktro` là **Public** (miễn phí không giới hạn phút build `macos-latest`). **KHÔNG BAO GIỜ** commit file `.p12`, `.p8`, `.mobileprovision`, `ExportOptions.plist`, hay `.env` vào Git — chỉ lưu trong **GitHub Repository Secrets**.

---

## 1. Thông Tin Nhận Diện Đã Khóa Cứng

| Trường | Giá trị chính thức | File đồng bộ |
|---|---|---|
| **App Name** | `BLOKBIT` | `capacitor.config.ts`, `Info.plist` |
| **Bundle ID** | `com.tomobyte.blokbit` | `capacitor.config.ts`, `project.pbxproj` |
| **iOS Minimum Target** | `iOS 16.0` | `project.pbxproj`, `CapApp-SPM/Package.swift` |
| **Orientation** | Portrait only (iPhone) | `ios/App/App/Info.plist` |
| **Export Compliance** | `ITSAppUsesNonExemptEncryption = false` | `ios/App/App/Info.plist` |
| **Privacy Manifest** | `NSPrivacyTracking = false`, `UserDefaults (CA92.1)` | `ios/App/App/PrivacyInfo.xcprivacy` |
| **In-App Purchase (Non-Consumable)** | `com.tomobyte.blokbit.full_unlock` (`$2.99`, 0% Ads) | `src/core/entitlements.ts`, `Blokbit.storekit` |
| **Game Center Leaderboards** | `com.tomobyte.blokbit.lb.{daily,normal,classic}` (`DAILY`, `ROGUELITE`, `CLASSIC`) | `src/platform/gameCenter.ts`, `GameCenterPlugin.swift` |

---

## 2. Thiết Lập App Store Connect & Apple Developer Portal

### Bước A — Apple Developer Portal (`developer.apple.com`)
1. **App ID**: Tạo Explicit App ID `com.tomobyte.blokbit`, bật các Capability:
   - **Game Center**
   - **In-App Purchase**
2. **Distribution Certificate (`.p12`)**:
   - Tạo chứng chỉ **Apple Distribution** (có thể tạo CSR ngay trên Windows bằng OpenSSL hoặc Keychain trên Mac thuê 1 lần), xuất ra file `blokbit_dist.p12` có mật khẩu mạnh.
3. **App Store Distribution Provisioning Profile (`.mobileprovision`)**:
   - Tạo profile loại **App Store Connect** gắn với App ID `com.tomobyte.blokbit` + chứng chỉ **Apple Distribution** vừa tạo, tải về `blokbit.mobileprovision`.

### Bước B — App Store Connect (`appstoreconnect.apple.com`)
1. **Tạo App mới**: Name `BLOKBIT`, Primary Language `English (U.S.)`, Bundle ID `com.tomobyte.blokbit`, SKU `tomobyte-blokbit`.
2. **Tạo 1 gói In-App Purchase duy nhất** (Services → In-App Purchases):
   - Type: **Non-Consumable**
   - Reference Name: `BLOKBIT Full Unlock`
   - Product ID: `com.tomobyte.blokbit.full_unlock`
   - Price: Tier `$2.99` (bật **Family Sharing** nếu muốn).
   - Localization `en-US`: Display Name `BLOKBIT Full Unlock`, Description `One-time lifetime unlock for BLOKBIT. Unlimited runs across all modes and CRT themes with zero ads.`
   - Localization `vi`: Display Name `Mở Khóa Trọn Đời BLOKBIT`, Description `Mở khóa trọn đời BLOKBIT chỉ 1 lần mua. Chơi vô hạn mọi chế độ và trọn bộ chủ đề CRT, 0% quảng cáo.`
   - Gắn gói IAP này vào phiên bản phát hành trước khi Submit for Review.
3. **Tạo 3 Bảng Xếp Hạng Game Center** (Services → Game Center → Leaderboards, Classic/Recurring):
   - `com.tomobyte.blokbit.lb.daily` — Daily Challenge / Hằng Ngày (High to Low, Integer)
   - `com.tomobyte.blokbit.lb.normal` — Roguelite / Vượt Màn (High to Low, Integer — gộp chung Thường & Khó)
   - `com.tomobyte.blokbit.lb.classic` — Classic Endless / Cổ Điển (High to Low, Integer)
4. **App Store Connect API Key (`.p8`)**:
   - Vào **Users and Access → Integrations → App Store Connect API → Generate API Key** (Role: **App Manager**).
   - Lưu lại `Key ID`, `Issuer ID`, và tải file `AuthKey_<KEY_ID>.p8` (chỉ tải được 1 lần duy nhất).
5. **App Privacy & Age Rating**:
   - **App Privacy**: Chọn **"No, we do not collect data from this app"** *(0% quảng cáo, 0% ATT tracking, lưu tiến trình cục bộ trên thiết bị)*. Nếu bật bảng xếp hạng VPS sau này, khai báo thêm Nickname (User Content, Not Linked to Identity, Not Used for Tracking).
   - **Age Rating**: `4+` (không bạo lực, không cờ bạc, không quảng cáo).

---

## 3. Nạp GitHub Encrypted Secrets (Đồng Bộ Tên Chuẩn TomoByte)

> **Tái sử dụng nhanh 6/7 Secrets**: Bộ tên Secret bên dưới đã đồng bộ 100% với quy trình TestFlight iOS của studio TomoByte. Nếu bạn đã có chứng chỉ **Apple Distribution (`.p12`)** và **App Store Connect API Key (`.p8`)** dùng chung cho team Apple Developer, bạn có thể nạp lại **6/7 giá trị** đó — chỉ cần tạo mới duy nhất **Provisioning Profile** cho App ID `com.tomobyte.blokbit`.

Vào **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret** (hoặc nạp nhanh qua `gh secret set`) và thêm **7 Secrets** sau:

| Secret Name | Bắt buộc cho | Nguồn lấy |
|---|---|---|
| `APPLE_TEAM_ID` | `archive-ipa`, `testflight` | Team ID 10 ký tự *(dùng lại từ tài khoản TomoByte)* |
| `APPLE_DIST_CERT_P12_BASE64` | `archive-ipa`, `testflight` | Base64 của file `.p12` Apple Distribution *(dùng lại)* |
| `APPLE_DIST_CERT_PASSWORD` | `archive-ipa`, `testflight` | Mật khẩu giải mã `.p12` *(dùng lại)* |
| `APPLE_PROVISIONING_PROFILE_BASE64` | `archive-ipa`, `testflight` | Base64 file `.mobileprovision` **mới cho `com.tomobyte.blokbit`** |
| `ASC_API_KEY_ID` | `testflight` | Key ID của App Store Connect API Key *(dùng lại)* |
| `ASC_API_ISSUER_ID` | `testflight` | Issuer ID (UUID) trong App Store Connect *(dùng lại)* |
| `ASC_API_KEY_P8_BASE64` | `testflight` | Base64 của file `AuthKey_<KEY_ID>.p8` *(dùng lại)* |

### Cách 1 — Nạp trực tiếp bằng `gh secret set` từ PowerShell (nhanh, không để lại file rác)

```powershell
# 1) Nạp các giá trị text
gh secret set APPLE_TEAM_ID --body "<TEAM_ID>"
gh secret set APPLE_DIST_CERT_PASSWORD --body "<P12_PASSWORD>"
gh secret set ASC_API_KEY_ID --body "<ASC_KEY_ID>"
gh secret set ASC_API_ISSUER_ID --body "<ASC_ISSUER_UUID>"

# 2) Encode & nạp thẳng 3 file nhị phân (đường dẫn trỏ tới thư mục bảo mật ngoài repo)
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\apple_dist.p12")) | gh secret set APPLE_DIST_CERT_P12_BASE64
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\blokbit_appstore.mobileprovision")) | gh secret set APPLE_PROVISIONING_PROFILE_BASE64
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\AuthKey_XXXXXX.p8")) | gh secret set ASC_API_KEY_P8_BASE64

# 3) Xác nhận đủ 7 secret names (chỉ hiện tên, không lộ giá trị)
gh secret list
```

### Cách 2 — Copy Base64 vào Clipboard để dán trên Web GitHub

```powershell
# Encode .p12 -> Clipboard (dán vào APPLE_DIST_CERT_P12_BASE64)
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\apple_dist.p12")) | Set-Clipboard

# Encode .mobileprovision -> Clipboard (dán vào APPLE_PROVISIONING_PROFILE_BASE64)
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\blokbit_appstore.mobileprovision")) | Set-Clipboard

# Encode AuthKey_*.p8 -> Clipboard (dán vào ASC_API_KEY_P8_BASE64)
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\AuthKey_XXXXXX.p8")) | Set-Clipboard
```

> Lưu file chứng chỉ gốc ở thư mục bảo mật ngoài dự án (vd: Password Manager / ổ mã hóa), **tuyệt đối không chép vào `D:\app\xephinh`**.

### Biến môi trường không nhạy cảm (GitHub Actions Repository Variable)

Để bản build iOS/TestFlight tự động kết nối **Online Leaderboard VPS** (ngoài Game Center), cấu hình 1 biến công khai (không cần Secret):

```powershell
gh variable set VITE_LEADERBOARD_API_URL --body "https://blokbit-api.tomobyte.com"
```

Nếu chưa đặt biến này, ứng dụng tự động vận hành ở chế độ Offline Fallback + Apple Game Center mà không báo lỗi.

---

## 4. Chạy Pipeline GitHub Actions (`.github/workflows/ios-build.yml`)

Vào tab **Actions → iOS Build & TestFlight → Run workflow** và chọn 1 trong 3 chế độ:

1. **`verify-unsigned`** *(mặc định — 0 secrets)*:
   - Tự chạy mỗi khi có PR/push đụng `ios/` hoặc bấm tay bất kỳ lúc nào.
   - Chạy `typecheck`, `test`, `build`, `npm run ios:check`, `npx cap sync ios`, và `xcodebuild` Release arm64 không ký để xác nhận 100% Swift/Capacitor/StoreKit 2/GameKit biên dịch sạch.
2. **`archive-ipa`** *(cần 4 Secrets ký)*:
   - Ký bản Release bằng `.p12` + `.mobileprovision`, xuất `.ipa` chuẩn App Store và đính kèm Artifact (tự xóa sau 3 ngày).
3. **`testflight`** *(cần đủ 7 Secrets)*:
   - Ký bản Release, xuất `.ipa`, và upload thẳng lên **App Store Connect / TestFlight** bằng `xcrun altool` (không lưu `.ipa` công khai lên Artifact, tự xóa Keychain & `.p8` ngay khi xong bước `if: always()`).

---

## 5. Checklist Test Thực Tế Trên iPhone (TestFlight) Trước Khi Nộp Duyệt

- [ ] **Hiệu năng & Hiển thị**: Full-bleed tràn 4 mép iPhone (tai thỏ / Dynamic Island / Home Indicator), giữ 60fps cả khi nổ Triple/Quad Clear + CRT shader bật; đổi mượt Dark / Light Mode & đồng bộ màu thanh StatusBar.
- [ ] **Âm thanh & Rung Taptic**: Chạm đầu tiên mở khóa âm thanh không rè; Taptic Engine rung sắc nét khi đặt gạch/ăn hàng/nổ Bom; ẩn app xuống nền tự tắt/dịu nhạc & bật lại sạch khi quay vào.
- [ ] **Production Debug Strip**: Nhấn 5 lần nhãn Stage không mở Debug Overlay (`npm run ios:check` xác nhận 0 mã debug trong `dist/`).
- [ ] **Free-to-Try 20 Ván + StoreKit 2 Sandbox (Apple Guideline 3.1.1)**:
  - Chơi thử đầy đủ không giới hạn tính năng ở 20 ván đầu (không có bộ đếm ép buộc trên Title/HUD).
  - Ván thứ 21 mở Paywall hiển thị giá động từ StoreKit, nút **Mở Khóa Trọn Đời** & **Khôi phục giao dịch (`Restore Purchases`)**.
  - Mua thử bằng tài khoản Apple Sandbox → mở khóa ngay lập tức, tắt mở lại app vẫn giữ trạng thái mở khóa kể cả khi bật Chế độ Máy bay.
  - Xóa app, cài lại từ TestFlight → bấm **Khôi phục giao dịch** trong Pause/Settings hoặc Paywall → mở khóa lại thành công.
- [ ] **Game Center**: Tự xác thực Game Center, nộp điểm sau ván chơi & bấm nút `GAME CENTER` mở bảng xếp hạng native mượt mà.
- [ ] **App Review Notes gợi ý khi nộp Apple**:
  > *"BLOKBIT is a 100% ad-free, offline-friendly retro block-puzzle roguelite. New players receive 20 full-feature free runs across all modes and themes with no ads or tracking. Starting on run 21, a single optional non-consumable purchase (`com.tomobyte.blokbit.full_unlock`) permanently unlocks unlimited play, with a Restore Purchases button available on both the unlock screen and Settings."*
