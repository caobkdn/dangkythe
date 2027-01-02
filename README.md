# Đăng ký thẻ cư dân & gửi xe – West Sky

Trang web cho cư dân các tòa W1–W4 đăng ký các việc sau:

- làm thẻ cư dân (lần đầu, làm thêm, làm lại do mất hoặc hỏng);
- gắn xe gửi tháng vào thẻ;
- hủy thẻ;
- đăng ký gửi xe mới, thay đổi thông tin xe, ngừng gửi xe.

Trang này thay cho Google Form "Phiếu đăng ký thẻ cư dân và phương tiện". Cách làm giống trang `phananh`.

| Tệp | Dùng để |
|---|---|
| `index.html` | Trang cư dân: đăng ký và tra cứu phiếu |
| `quanly.html` | Trang BQLTN: xem phiếu, đổi trạng thái, phản hồi cư dân (cần mật khẩu) |
| `apps-script/Code.gs` | Máy chủ Google Apps Script, ghi dữ liệu vào Google Sheet |
| `test/` | Bài kiểm tra máy chủ, chạy bằng `node test/backend.test.js` |

Đường dẫn sau khi bật GitHub Pages:

- Cư dân: `https://caobkdn.github.io/dangkythe/`
- Mở sẵn một tòa, dùng cho mã QR dán ở sảnh: `https://caobkdn.github.io/dangkythe/?toa=W1`
- BQLTN: `https://caobkdn.github.io/dangkythe/quanly.html`

## Điểm khác so với Google Form

- Cư dân chọn được **nhiều việc trong một phiếu**, ví dụ làm thẻ và gửi xe, hoặc hủy thẻ và ngừng gửi xe.
- Thông tin xe hiện đúng thứ tự "Xe 1, Xe 2…". Bấm "+ Thêm xe" để thêm, tối đa 5 xe.
- Phí làm thẻ được tính ngay khi điền. Thẻ đầu tiên của mỗi căn miễn phí.
- Bắt buộc tích đủ 3 ô xác nhận.
- Ngừng gửi xe: trang cảnh báo nếu báo trước chưa đủ số ngày làm việc.
- Cư dân tra cứu tiến độ bằng **mã phiếu và 4 số cuối điện thoại**, nên người khác không xem được phiếu.
- **Mã phiếu cũng là nội dung chuyển khoản**, có dạng `<tòa>.<căn>-T<ngày tháng>-<số thứ tự>-<3 ký tự ngẫu nhiên>`, ví dụ `W1.0408-T1209-003-K7M`. Nhìn mã là biết ngay tòa và căn khi đối soát sao kê.
- Mỗi phiếu mới được báo vào nhóm Telegram của BQLTN.
- Đăng ký gửi xe mới: mỗi xe (trừ xe đạp) bắt buộc 1 ảnh giấy tờ xe ở mục 3, thiếu thì nút Gửi bị khóa. Việc khác thì ảnh không bắt buộc.
- Cư dân tải được tối đa 6 ảnh giấy tờ. Ảnh lưu trong thư mục Drive riêng của BQLTN.

## Triển khai Apps Script (làm một lần, khoảng 10 phút)

1. Đăng nhập tài khoản Google của BQLTN. Tạo **Google Sheet mới**, đặt tên `Đăng ký thẻ cư dân West Sky`.
2. Trong Sheet, mở **Tiện ích mở rộng → Apps Script**. Xóa code mẫu, dán toàn bộ nội dung `apps-script/Code.gs`, rồi bấm 💾 Lưu.
   Nếu tạo dự án Apps Script riêng, không mở từ Sheet, hãy dán ID của Sheet vào biến `SHEET_ID` ở đầu code. ID là đoạn nằm giữa `/d/` và `/edit` trong link Sheet.
3. Trên thanh công cụ, chọn hàm `caiDat` rồi bấm **Chạy**. Khi Google hỏi quyền, chọn tài khoản rồi chọn **Nâng cao → Đi tới… (không an toàn) → Cho phép**. Code cần ba quyền: Sheet, Drive (lưu ảnh) và gọi web ra ngoài (Telegram).
4. Mở **Nhật ký thực thi** để lấy mật khẩu trang quản lý (`ADMIN_KEY`). Muốn đổi mật khẩu thì vào **Cài đặt dự án (⚙) → Thuộc tính tập lệnh**.
5. Quay lại Sheet:
   - Trang tính **Căn hộ**: điền danh sách căn thật, cột A ghi tòa (`W1`), cột B ghi căn theo dạng tầng + số căn (`1205`, `12A03`). Có thể chép từ danh sách căn của Sheet phản ánh. Nếu để trống, trang nhận mọi số căn đúng dạng.
   - Trang tính **Cấu hình**: kiểm tra hotline, phí làm thẻ, thời gian xử lý và các tòa đang mở.
6. Trong Apps Script, bấm **Triển khai → Tùy chọn triển khai mới**. Ở loại, chọn **Ứng dụng web**, rồi đặt:
   - Thực thi dưới tên: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
7. Bấm Triển khai, rồi sao chép link có dạng `https://script.google.com/macros/s/…/exec`. Dán link này thay cho `DAN_LINK_APPS_SCRIPT_VAO_DAY` trong `index.html` và `quanly.html`.
8. Điền link trang quản lý vào dòng **Link trang quản lý** trong trang tính Cấu hình. Tin Telegram sẽ có link mở thẳng phiếu.

**Khi sửa Code.gs sau này**, vào **Triển khai → Quản lý triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai**. Làm như vậy thì link giữ nguyên, không phải sửa lại trang web.

### Báo Telegram (không bắt buộc)

1. Tạo bot riêng: trong Telegram, nhắn @BotFather lệnh `/newbot`, đặt tên rồi lấy **token**.
2. Thêm bot vào nhóm Telegram nội bộ của BQLTN, rồi gõ `/start` trong nhóm.
3. Trong Apps Script, vào **⚙ Cài đặt dự án → Thuộc tính tập lệnh** và thêm dòng `TELEGRAM_TOKEN` = token vừa lấy.
4. Chạy hàm `ketNoiTelegram`. Hàm tự tìm mã nhóm, lưu vào `TELEGRAM_CHAT_ID` rồi gửi một tin thử vào nhóm.

Đổi nhóm nhận tin: thêm bot vào nhóm mới, gõ `/start` rồi chạy lại `ketNoiTelegram`.

### Bật GitHub Pages

Vào **Settings → Pages → Source: Deploy from a branch → Branch: `main`, thư mục `/ (root)`**.

## Phí

Phí lấy theo Biểu phí gửi xe West Sky và được ghi trong trang tính **Cấu hình**. BQLTN sửa số tiền ở đó, không cần sửa code.

- **Làm thẻ:** 100.000đ/thẻ, đồng giá cho mọi trường hợp (làm mới, làm thêm, làm lại).
- **Gửi xe tháng:**

| Loại xe | Đồng/xe/tháng |
|---|---|
| Xe đạp | 60.000 |
| Xe máy | 80.000 |
| Xe máy điện / xe đạp điện | 120.000 |
| Ô tô đỗ ngoài trời | 500.000 |
| Ô tô đỗ trong nhà | 1.000.000 (riêng W2, W3: 700.000) |

Muốn tòa nào có giá riêng thì thêm một dòng `Phí xe tháng: <loại xe> – <tòa>` vào trang tính Cấu hình. Dòng này được ưu tiên hơn giá chung.

- **Phí dự kiến của phiếu** = phí làm thẻ + phí gửi xe tháng đầu. Đây cũng là số tiền in sẵn trong mã VietQR.

## Bản đang chạy

- Google Sheet: "Đăng ký thẻ cư dân West Sky", trên tài khoản sugbqltn@gmail.com.
- Dự án Apps Script cùng tên, tạo riêng và nối với Sheet qua `SHEET_ID`. Bản triển khai đầu tiên là "Bản 1", ngày 07/12/2026.

## Dữ liệu trong Google Sheet

| Trang tính | Nội dung |
|---|---|
| **Phiếu** | Mỗi phiếu một dòng, cột tách sẵn theo nhóm (tiêu đề tô màu): Phiếu · Cư dân · Việc + Trạng thái · Làm thẻ (số thẻ, lý do, người dùng) · Gửi xe tháng (số xe, loại · biển số · thẻ gắn) · Gắn / Đổi / Ngừng / Hủy · Thanh toán (có cột Tình trạng thanh toán tự tính) · Xử lý. Cột Tóm tắt và Chi tiết (JSON) để máy đọc, được ẩn. Không chèn / xóa / đổi thứ tự cột |
| Xe | Mỗi xe một dòng, để bộ phận bãi xe lọc theo biển số hoặc theo việc (gửi mới, gắn thẻ, ngừng gửi…) |
| Căn hộ | Danh sách căn hợp lệ |
| Cấu hình | Hotline, phí, thời gian xử lý, các tòa đang mở |
| Nhật ký | Ai đổi phiếu nào, lúc nào, đổi gì |

Trạng thái phiếu (từ 21/12/2026): Mới → Đã tiếp nhận → Đã chuyển BPKT → Đã hoàn thành → Đã báo nhận thẻ → Đã nhận thẻ; ngoài ra có Từ chối. Đổi tên trạng thái cũ bằng hàm `doiTrangThaiCu`.

**Sửa trực tiếp trên Sheet.** Dự án Apps Script tạo riêng nên cần trigger "Khi chỉnh sửa": chạy hàm `caiTriggerSua` một lần. Sau đó, đổi Trạng thái ở trang tính Phiếu thì hệ thống tự ghi Cập nhật lúc, đồng bộ trang tính Xe và ghi Nhật ký; sửa Phí thực thu hay Hình thức thanh toán thì cột Tình trạng thanh toán tự tính lại.

**Chuyển từ cấu trúc cũ (trước 21/12/2026):** chạy hàm `chuyenCauTrucPhieu` một lần (hoặc `caiDat`, tự phát hiện). Hàm đọc theo tên cột cũ, ghi lại theo cột mới, sao lưu bản cũ thành trang tính ẩn "Phiếu (bản cũ …)" và xóa trang tính Danh sách phiếu.

## Bảo mật và dữ liệu cá nhân

Phiếu thu họ tên, số điện thoại, biển số xe và ảnh giấy tờ, nên thuộc phạm vi Luật Bảo vệ dữ liệu cá nhân.

- Chỉ chia sẻ Google Sheet và thư mục Drive ảnh cho nhân viên BQLTN phụ trách.
- Mật khẩu trang quản lý chỉ cấp cho người xử lý phiếu. Khi đổi người, đổi luôn `ADMIN_KEY`.
- Repo để công khai được, vì trong repo không có dữ liệu cư dân và không có mật khẩu.
- Máy chủ ghi mọi ô dưới dạng chữ, nên không ai chèn được công thức vào Sheet.
- Máy chủ chặn gửi dồn dập: tối đa 5 phiếu mỗi giờ cho một số điện thoại.
- Máy chủ khóa tạm khi nhập sai nhiều lần ở trang tra cứu và trang quản lý.
- BQLTN nên quy định thời hạn lưu phiếu và ảnh, ví dụ xóa ảnh giấy tờ sau khi hủy thẻ hoặc ngừng gửi xe.

## Kho thẻ: tự cấp thẻ trống (từ 21/12/2026)

Trang tính **Kho thẻ** gộp 4 danh sách thẻ W1–W4, mỗi thẻ vật lý một dòng. Hệ thống đọc theo tên cột:
Tòa, Số thẻ, Tình trạng (Trống / Đã cấp / Cần xem / Không dùng), Căn, Tên chủ nhà, Thẻ thứ, Tên trên danh sách,
Mã thẻ 8 số, Mã thẻ 10 số, Biển số xe, Chưa nhận thẻ, Ngày cấp, Mã phiếu, Ghi chú, Tên cũ (gốc), Căn cũ (gốc).

- **Nhập lần đầu:** trong Google Sheet chọn Tệp → Nhập → Tải lên `Kho-the-W1-W4.xlsx` → **Chèn trang tính mới**. Sau đó chạy `caiDat` (định dạng Kho thẻ, thêm 2 cột vào Phiếu).
- **Sheet Phiếu có thêm 2 cột** trong nhóm LÀM THẺ: **Tên chủ nhà** và **Thẻ đã cấp**. Cư dân không thấy hai cột này khi tra cứu.
- **Tự cấp:** phiếu làm thẻ chuyển sang *Đã chuyển BPKT* (hoặc trạng thái sau đó), trên trang quản lý hay sửa thẳng trên Sheet, sẽ lấy thẻ *Trống* có số nhỏ nhất của tòa. Trang quản lý có thêm link "Cấp thẻ trống ngay".
- **Tên chủ nhà:** lấy theo thứ tự: ô Tên chủ nhà trên phiếu → tên ở thẻ cũ của căn trong Kho → họ tên người đăng ký nếu là chủ sở hữu. Không có thì không cấp và báo để điền.
- **Tên trên danh sách:** 1 tên cho 1 căn, thẻ thứ 1 ghi "Tên", thẻ thứ 2 ghi "Tên 1", thẻ thứ 3 ghi "Tên 2"…
- **Từ chối** → thẻ chưa giao trả về Trống. **Đã nhận thẻ** → bỏ dấu "Chưa nhận thẻ".
- Thẻ hỏng, mất, không muốn cấp: đổi Tình trạng sang **Không dùng**.
