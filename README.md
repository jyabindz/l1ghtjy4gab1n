# Hướng dẫn sử dụng hệ thống gửi mail thanh toán phí Giấy chứng nhận — CLB SoDiTEC

Hệ thống sử dụng **Google Apps Script** ([soditec_cert_payment_final.gs](soditec_cert_payment_final.gs)) gắn trực tiếp vào Google Sheet kết quả của Google Form (`Form responses 1`) để tự động tính phí các khóa học có trả phí, cấp mã chuyển khoản riêng và gửi email kèm mã QR thanh toán cho người đăng ký.

---

## 1. Cơ chế hoạt động

- **Khi có người nộp Google Form:** Email được gửi **ngay lập tức (2–5 giây)** nhờ trigger *On form submit*.
- **Khi nhập tay / sửa lỗi / bổ sung dòng:** Hệ thống tự động quét lại mỗi **5 phút** để gửi bù các dòng còn thiếu.
- **Lọc đối tượng:**
  - Chỉ chọn *"Đăng ký miễn phí"* / *"Không đăng ký"* → Tự động ghi trạng thái `Không cần gửi`, **không** cấp mã và **không** gửi mail.
  - Có ít nhất 1 khóa trả phí (VD: *"Bản mềm: 69.000đ"*, *"Bản mềm: 99.000đ"*) → Tự động cộng tổng tiền, cấp mã chạy (`SODITEC001 3KH`, `SODITEC002 1KH`...), gửi email và ghi `Đã gửi`.
- **Chống gửi trùng:** Các dòng đã có trạng thái `Đã gửi` hoặc `Không cần gửi` sẽ luôn được bỏ qua khi chạy lại.

---

## 2. Cài đặt lần đầu

### Bước 1: Mở Google Sheet & dán code
1. Mở Google Sheet gắn với Google Form (hoặc tạo bản sao **Tệp → Tạo bản sao** để test trước).
   > **Lưu ý:** Nếu file đang ở định dạng `.csv`, hãy chọn **Tệp → Lưu dưới dạng Google Trang tính** trước khi làm tiếp.
2. Vào **Tiện ích mở rộng (Extensions) → Apps Script**.
3. Xóa code mặc định (nếu có), dán toàn bộ nội dung file `soditec_cert_payment_final.gs` vào.

### Bước 2: Kiểm tra thông tin trong `CONFIG` (đầu file)
Kiểm tra và chỉnh các dòng trong mục `CONFIG`:
- **Thông tin nhận tiền MoMo (đã cấu hình sẵn theo QR của `LE THI THUY DUNG`):**
  - `BANK_CODE`: `'MoMo'` *(hoặc đổi sang mã ngân hàng nếu chuyển sang dùng STK ngân hàng: `'MB'`, `'VCB'`, `'TCB'`, `'BIDV'`, `'ACB'`, `'TPB'`, `'VPB'`...)*.
  - `MOMO_PHONE`: SĐT MoMo thật dùng để hiển thị cho người dùng copy chuyển khoản tay và nút *"Mở ví MoMo"*.
  - `MOMO_ACCOUNT_NAME`: `'LE THI THUY DUNG'` (viết hoa, không dấu).
  - `MOMO_VIETQR_ACCOUNT` & `MOMO_VIETQR_EXTRA_TAGS`: Đã trích xuất sẵn mã định danh NAPAS gốc (`PSP2632716100000044`) từ QR MoMo để **mọi app Ngân hàng (BIDV, VCB, MB, TCB...) lẫn app MoMo** đều quét được mà không bị lỗi `Napas 332`. *(Nếu đổi sang ví MoMo khác, cần cập nhật lại mã `PSP...` từ QR gốc của ví mới; hoặc nếu dùng STK ngân hàng thì để trống 2 trường này).*
  - `PAYMENT_DEADLINE`: Hạn chuyển khoản nếu có (VD: `'23h59 ngày 15/12/2026'`), để `''` nếu không giới hạn.
- **Email & Chế độ Test:**
  - `ADMIN_EMAIL`: Email nhận cảnh báo khi số lượng mã vượt `999` (để `''` sẽ gửi về email chủ script).
  - `TEST_MODE`:
    - `true` + `TEST_EMAIL_OVERRIDE: ''` → gửi tới email ở cột `Email address` (cột B).
    - Nếu muốn test an toàn hơn, điền email của bạn vào `TEST_EMAIL_OVERRIDE` để dồn toàn bộ mail test về 1 hộp thư.
    - Khi **chạy thật**, đổi `TEST_MODE: false` và để `TEST_EMAIL_OVERRIDE: ''`.
- Nhấn **Lưu (`Ctrl + S`)**.

### Bước 3: Cấp quyền cho Script
1. Tải lại (`F5`) trang Google Sheet, chờ vài giây sẽ thấy menu **`📨 SoDiTEC`** trên thanh công cụ.
2. Bấm **`📨 SoDiTEC → Gửi thử cho tôi`**.
3. Khi hộp thoại **"Phải uỷ quyền"** hiện lên → bấm **OK** → chọn tài khoản Google → bấm **Nâng cao (Advanced)** → **Đi tới ... (không an toàn)** → **Cho phép (Allow)**.

> **Mẹo xử lý lỗi không xác minh được (vòng lặp uỷ quyền):**
> - Nếu trình duyệt đăng nhập nhiều tài khoản Google cùng lúc, hãy mở **Cửa sổ ẩn danh (`Ctrl + Shift + N`)**, chỉ đăng nhập **duy nhất 1 tài khoản** sở hữu Sheet rồi mở lại Sheet để cấp quyền.
> - Nếu dùng email trường/tổ chức (`@hust.edu.vn`, `@sis.hust.edu.vn`...) bị Admin chặn, hãy dùng **Gmail cá nhân (`@gmail.com`)** làm chủ sở hữu bản sao Sheet.

### Bước 4: Bật chế độ tự động
1. Bấm **`📨 SoDiTEC → Cài đặt tự động`** (chỉ cần bấm **1 lần duy nhất**).
2. Khi thấy thông báo *"Đã kết thúc tập lệnh"* là đã chạy xong.
3. Kiểm tra lại bằng cách vào **Apps Script → biểu tượng Đồng hồ (Trình kích hoạt / Triggers)** bên trái, thấy đủ 2 dòng sau là thành công:
   - `onFormSubmitHandler` (*Từ bảng tính - Đang gửi biểu mẫu*)
   - `onTimeTriggerHandler` (*Dựa theo thời gian*)

---

## 3. Các chức năng trên menu `📨 SoDiTEC`

| Mục menu | Công dụng | Khi nào dùng |
| :--- | :--- | :--- |
| **Gửi thử cho tôi** | Gửi 1 email mẫu tới chính tài khoản của bạn | Dùng để kiểm tra giao diện mail và quét thử QR bằng app Ngân hàng & MoMo |
| **Quét & gửi các dòng còn thiếu** | Quét ngay toàn bộ Sheet và gửi cho các dòng chưa xử lý | Dùng khi vừa nhập tay dữ liệu test hoặc muốn gửi ngay không cần đợi chu kỳ 5 phút |
| **Cài đặt tự động** | Cài 2 trigger tự động (Form submit + 5 phút/lần) | Chỉ chạy **1 lần** khi triển khai trên Sheet |

---

## 4. Lưu ý khi người dùng quét QR / bấm link trong mail

- **Ảnh QR trong mail (và nút *"Mở ảnh QR thanh toán"*):** Quét được bằng **cả app MoMo lẫn mọi app Ngân hàng (VietQR / NAPAS 247)**, tự điền sẵn số tiền và nội dung chuyển khoản.
- **Nút *"Mở ví MoMo"* (`nhantien.momo.vn/<SĐT>`):** Chỉ dùng để mở trực tiếp **ví MoMo**. Không dùng app Ngân hàng (như BIDV) quét QR trên trang `nhantien.momo.vn` vì trang đó dùng QR nội bộ của MoMo (sẽ báo lỗi `Napas 332`).

---

## 5. Theo dõi trạng thái & xử lý lỗi trên Sheet

Script tự động tạo 2 cột ở cuối bảng: **`Trạng thái`** và **`Mã CK`**.

| Trạng thái / Ghi chú (Note) | Ý nghĩa | Cách xử lý |
| :--- | :--- | :--- |
| `Đã gửi` *(kèm note giờ gửi)* | Đã gửi email thành công, đã cấp mã ở cột `Mã CK` | Không cần làm gì thêm |
| `Không cần gửi` | Người dùng chỉ chọn miễn phí / không đăng ký | Không cần làm gì thêm |
| *(Ô trống)* + Note: `Lỗi dữ liệu khóa học...` | Ô khóa học có giá trị lạ không đọc được số tiền | Kiểm tra & sửa lại giá trị ô đó theo đúng mẫu (VD: `Bản mềm: 69.000đ`), lần quét sau script sẽ tự gửi |
| *(Ô trống)* + Note: `Lỗi: Thiếu hoặc sai định dạng Email` | Cột Email bị trống hoặc gõ sai cú pháp | Sửa lại email đúng trên Sheet, lần quét sau script sẽ tự gửi |
| *(Ô trống)* + Note: `Chưa gửi — hết hạn mức gửi mail...` | Đã hết quota Gmail trong ngày (100 mail/ngày với Gmail cá nhân) | Đợi sang ngày hôm sau, script sẽ tự quét và gửi tiếp các dòng còn lại |
| *(Ô trống)* + Note: `Lỗi: Đã vượt giới hạn 999 mã CK` | Đã cấp hết mã từ `001` đến `999` | Liên hệ quản trị viên kiểm tra và mở rộng định dạng mã trong `CONFIG` |

---

## 6. Cách tắt tự động khi kết thúc đợt đăng ký

Khi đã đóng Form và không muốn script chạy nền mỗi 5 phút nữa:
- **Cách 1:** Vào **Apps Script → biểu tượng Đồng hồ (Trình kích hoạt)** bên trái → bấm dấu 3 chấm ở cuối mỗi trigger → **Xóa trình kích hoạt**.
- **Cách 2:** Vào **Apps Script**, chọn hàm `removeTriggers` trên thanh công cụ rồi bấm **Chạy (Run)**.
