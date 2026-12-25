# Cấu hình công khai và ô Hệ thống nội bộ

## Cấu hình công khai

| Method | Endpoint | Quyền |
| --- | --- | --- |
| GET | `/user/site-settings` | Công khai, chỉ đọc |

`data` chỉ có `{ "userRegistrationEnabled": boolean }`, lấy từ biến `USER_REGISTRATION_ENABLED` trong `backend/.env`. Màn hình đăng nhập đọc giá trị này để ẩn hoặc hiện liên kết Đăng ký. API trả `Cache-Control: no-store` và không có endpoint ghi.

## Ô Hệ thống nội bộ

Không còn công tắc bật/tắt trong trang admin và không còn menu WANA trên navbar. Endpoint `/admin/site-settings` đã bị bỏ.

Các hệ thống CRM, Wiki, LMS, ERP (chạy trên wana.vn) nằm ở ô "Hệ thống nội bộ" trong mục Công cụ & Tài nguyên của trang người dùng (`frontend/src/features/resources/InternalSystemPicker.tsx`). Bấm "Chọn hệ thống" mở hộp "Chọn hệ thống nội bộ" gồm 4 link cố định. Liên kết mở tab mới với `noopener noreferrer`. Ô này chỉ dẫn link; quyền truy cập do từng hệ thống tự kiểm soát.

Dữ liệu cũ: collection MongoDB `SiteSettings` (document `_id = public-navigation`) không còn được đọc; có thể xóa tay nếu muốn. Audit log cũ có action `site_settings.updated` và entityType `site_settings` vẫn được giữ trong enum để hiển thị được.

Kiểm tra tự động: `backend/tests/site-settings-security.test.ts` kiểm tra API công khai chỉ trả `userRegistrationEnabled`, có `no-store`, không có endpoint ghi công khai và `/admin/site-settings` trả 404.
