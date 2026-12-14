# 💍 Thiệp cưới tương tác

Thiệp cưới online cá nhân hóa theo từng khách mời, có trang quản trị. Chạy được trên web và điện thoại.

## Chạy trên máy

Cần cài [Node.js](https://nodejs.org) bản 18 trở lên.

```bash
npm install
# Windows PowerShell:
$env:ADMIN_PASSWORD="mat-khau-cua-ban"; npm start
# macOS / Linux:
ADMIN_PASSWORD=mat-khau-cua-ban npm start
```

- Thiệp: http://localhost:3000
- Trang quản trị: http://localhost:3000/admin (mật khẩu mặc định `admin123` — nhớ đổi)

## Cách dùng

1. Vào **/admin** → tab **Thông tin**: tên cô dâu/chú rể, ảnh bìa, nhà trai/nhà gái, địa điểm cho từng bên, link Google Maps.
2. Tab **Ảnh & thông điệp**: thêm bao nhiêu ảnh cũng được (chọn nhiều ảnh một lần), mỗi ảnh có ô thông điệp. Dùng ↑ ↓ để sắp xếp, bấm **Lưu**.
3. Tab **Lịch trình**: các mốc của buổi tiệc, có thể chỉ hiện cho khách nhà trai hoặc nhà gái.
4. Tab **Khách mời**: thêm từng khách hoặc dán cả danh sách → mỗi khách có một link riêng dạng `/thiep/ten-khach`. Gửi link đó cho khách.
   - Khách **nhà trai** sẽ thấy địa điểm & tên lễ của nhà trai (Lễ Thành Hôn), khách **nhà gái** thấy của nhà gái (Lễ Vu Quy).
   - Xem ai xác nhận đến, bao nhiêu người, xuất ra Excel (CSV).
5. Tab **Lời chúc & tim**: xem/ẩn/xoá lời chúc, xem số lượt thả tim.
6. Tab **Nhạc & QR**: tải file nhạc nền (.mp3), ảnh QR ngân hàng và số tài khoản của cô dâu, chú rể.

## Đưa lên mạng

Ứng dụng là một server Node.js bình thường, dữ liệu lưu ở `data/db.json`, ảnh/nhạc ở `public/uploads/`.
Có thể chạy trên VPS, Railway, Render, Fly.io…

> ⚠️ Gói miễn phí của nhiều dịch vụ (ví dụ Render free) **xoá ổ đĩa mỗi lần khởi động lại**. Hãy gắn ổ đĩa lưu trữ (persistent disk/volume) và trỏ biến môi trường `DATA_DIR` và `UPLOAD_DIR` vào đó, nếu không ảnh và lời chúc sẽ mất.

Biến môi trường: `PORT`, `ADMIN_PASSWORD`, `DATA_DIR`, `UPLOAD_DIR`.

**Sao lưu**: chỉ cần sao chép thư mục `data/` và `public/uploads/`.
