# Thư mục tài liệu công ty

## Cách dùng

Bấm vào thẻ **Sổ tay & Tài liệu nội bộ** ở trang chủ để mở hộp hướng dẫn. Hộp này hiện đường dẫn thư mục chung (mặc định `\\192.168.26.11\data\PUBLIC\1_BOD`) và nút **Sao chép đường dẫn**. Người dùng làm theo 3 bước:

1. Bấm **Sao chép đường dẫn**.
2. Nhấn **Windows + R**, hoặc mở File Explorer và bấm vào thanh địa chỉ.
3. Dán đường dẫn bằng Ctrl + V rồi nhấn Enter.

Windows mở thư mục SMB bằng tài khoản Windows đang đăng nhập. Website không đọc hay tải file trong thư mục, và không thay đổi quyền share/NTFS. Máy cần kết nối mạng công ty hoặc VPN, và tài khoản phải có quyền trên thư mục.

Trên website HTTP dùng IP nội bộ, trình duyệt có thể chặn Clipboard API. Khi đó giao diện chọn sẵn đường dẫn để người dùng nhấn Ctrl + C.

Trước đây có file `.reg` cài giao thức `asia-folder://` để mở thẳng File Explorer. Cách này đã bỏ: website không còn cung cấp file cài đặt hay file gỡ. Máy nào đã cài trước đó vẫn còn key `HKEY_CURRENT_USER\Software\Classes\asia-folder`. Key này không còn được dùng và không gây hại. Muốn xóa thì chạy lệnh `reg delete HKCU\Software\Classes\asia-folder /f` bằng đúng Windows user đã cài.

## Các tệp liên quan

- `frontend/.env`: cấu hình `NEXT_PUBLIC_NETWORK_FOLDER_PATH`. Không commit file này.
- `frontend/src/config/networkFolder.ts`: đọc đường dẫn từ biến môi trường.
- `frontend/src/lib/networkFolderPath.ts`: kiểm tra đường dẫn UNC hợp lệ.
- `frontend/src/features/resources/NetworkFolderCard.tsx`: thẻ và hộp hướng dẫn.

## Cấu hình đường dẫn

Đặt biến trong `frontend/.env`:

```dotenv
NEXT_PUBLIC_NETWORK_FOLDER_PATH=\\192.168.26.11\data\PUBLIC\1_BOD
```

Nếu không khai báo biến, frontend dùng đường dẫn mặc định ở trên.

Đường dẫn phải là UNC hợp lệ. Build sẽ báo lỗi nếu đường dẫn rỗng, có dấu nháy, ký tự điều khiển, `%` hoặc ký tự cấm của Windows.

Biến `NEXT_PUBLIC_*` được chốt lúc build và trình duyệt đọc được, nên không dùng để chứa mật khẩu. Khi đổi địa chỉ share, sửa biến rồi khởi động lại `yarn dev`, hoặc build lại frontend trên production.
