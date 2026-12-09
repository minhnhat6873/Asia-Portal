# Xác thực, phân quyền và OTP

Lỗi kết nối MongoDB khi xác thực, đăng nhập, refresh hoặc đăng xuất trả `503` với thông báo chung, không trả chi tiết kết nối và không xóa cookie. API vẫn chặn truy cập khi chưa xác thực được; khi dữ liệu phục hồi, có thể thử lại với cookie cũ nếu phiên còn hiệu lực. Chỉ token sai/hết hạn hoặc phiên thực sự không hợp lệ mới trả `401`; lỗi máy chủ khác trả `500`. Frontend giữ phiên và cho thử lại khi nhận `503`, không tự coi đây là sai mật khẩu hoặc hết phiên.

Cập nhật lần cuối: 2026-10-19. File nguồn đã đọc: `backend/src/config/auth.config.ts`, `backend/src/config/security.config.ts`, `backend/src/routes/index.route.ts`, `backend/src/routes/admin/auth.route.ts`, `backend/src/middlewares/auth.middleware.ts`, `backend/src/services/admin/auth.service.ts`, `backend/src/services/user/*otp.service.ts`, `backend/src/models/*otp.model.ts`.

Bộ đếm nhập sai dùng chung cho cổng user và admin: 5 lần sai → chờ 10 phút, 5 lần tiếp theo sau thời gian chờ → chờ 30 phút, 5 lần tiếp theo → khóa tài khoản và thu hồi phiên. Việc tăng bộ đếm, kết thúc lượt và áp dụng thời gian chờ/khóa dùng một cập nhật nguyên tử có điều kiện; các yêu cầu đồng thời không thể bỏ qua thời gian chờ. Đăng nhập đúng mật khẩu chỉ xóa bộ đếm khi tài khoản còn hoạt động, hết thời gian chờ và mật khẩu/authVersion chưa thay đổi từ lúc bắt đầu kiểm tra.

## JWT và cookie

Hai tài liệu nội bộ không nằm trong `frontend/public`: mẫu nhập nhân viên và mẫu chữ ký email được lưu tại `backend/private-assets`, được chép vào image backend production. `GET /admin/resources/employee-template` đi qua phiên admin và quyền `employees:create`; `GET /user/resources/email-signature` đi qua phiên user. Mọi response của nhóm tài liệu có `Cache-Control: private, no-store`, `Vary: Cookie` và `nosniff`, kể cả lỗi xác thực. Cookie giả, token hết hạn, phiên bị thu hồi hoặc authVersion cũ không tải được file. Frontend rewrite hai URL tĩnh cũ sang API tương ứng để bookmark cũ cũng bắt buộc xác thực. Cần build và cập nhật cả backend/frontend khi triển khai thay đổi này.

Quên mật khẩu (cả hai cổng, `services/user/password-reset-guard.service.ts`): mỗi mã 3 phút, nhập sai 5 lần thì mã bị hủy; mã mới thay mã cũ (mã cũ hết dùng được) và được 5 lần nhập mới; xin mã mới phải chờ 60 giây, trừ khi mã trước đã bị hủy do sai 5 lần. Mỗi email tối đa 5 mã trong 2 giờ tính từ mã đầu, dùng chung cho trang user và trang quản trị; hết lượt trả 429 kèm thời gian chờ. Đặt mật khẩu thành công thì đếm lại từ đầu. Không khóa tài khoản. Bộ đếm (`password_reset_guards`, email lưu dạng HMAC) được giữ cho **mọi** email được hỏi, có hay không có tài khoản, nên mọi câu trả lời (gửi mã, chờ, hết lượt, "còn N lần thử" 400, "mã đã hết hạn/đã bị hủy" 410) giống nhau và không lộ email nào có tài khoản. Theo IP: `RESET_RATE_LIMIT_MAX` (mặc định 30) lần / 15 phút cho cả 4 bước, chỉ để chặn một máy dò nhiều email.

Các thao tác khôi phục có thời gian phản hồi tối thiểu 300 ms để che khác biệt truy vấn thông thường; không bảo đảm thời gian cố định khi DB chậm. SMTP chạy độc lập với phản hồi HTTP; lỗi gửi thư được ghi bằng sự kiện `PASSWORD_RESET_DELIVERY_FAILED` không chứa email/OTP/secret, và xóa/khôi phục đúng thế hệ challenge. Đây là tác vụ trong tiến trình, chưa có hàng đợi bền vững: nếu tiến trình dừng giữa lúc gửi, người dùng cần gửi lại sau cooldown. Không thay thế challenge còn hạn khi yêu cầu đầu bị lặp, tránh đặt lại số lần thử OTP. Reset mật khẩu không vô hiệu hóa MFA.

Mật khẩu đặt mới dùng một schema chung tại `validates/admin/password.validate.ts`: 8–32 ký tự, bắt buộc chữ hoa ASCII, chữ thường ASCII, số và ký tự đặc biệt; cấm mọi khoảng trắng (gồm space/tab/xuống dòng/NBSP), không trim hoặc tự thay ký tự. Áp dụng đăng ký, tạo tài khoản, quên mật khẩu, Admin reset, tự đổi mật khẩu và script tạo Admin đầu tiên. Frontend dùng chung `lib/password-validation.ts` và giới hạn 32 ở ô mật khẩu mới/xác nhận. Đăng nhập và xác minh mật khẩu hiện tại vẫn đối chiếu nguyên văn mật khẩu cũ (tối đa 100 ký tự) để tài khoản cũ không bị khóa bởi thay đổi chính sách; không đổi dữ liệu mật khẩu đã lưu.

- Access JWT ký HS256 bằng JWT_SECRET, chứa sub, sid (phiên), version và tokenType; hết hạn sau 15 phút. Mỗi request kiểm tra account active, phiên còn hạn/chưa bị thu hồi và authVersion khớp; role/quyền luôn lấy từ DB.
- Login luôn cấp access + refresh. Có rememberMe: cookie bền và phiên tối đa 3 ngày. Không chọn: cả hai là session cookie, phiên tối đa 10 giờ. Giữ HttpOnly, SameSite=Lax, host-only, path=/; Secure theo AUTH_COOKIE_SECURE; bỏ trống thì production tự bật (`isAuthCookieSecure`), production mà đặt false thì backend cảnh báo khi khởi động.
- Collection authsessions lưu ID phiên, accountId, phiên bản xác thực, hạn tuyệt đối và SHA-256 của refresh token. TTL chỉ dọn rác; logic vẫn kiểm tra expiresAt. Không trả các trường nội bộ qua API.
- Refresh dùng compare-and-swap để thay token. Các yêu cầu đồng thời trong 5 giây nhận cùng token kế tiếp, không tạo nhánh hoặc gia hạn phiên. Token trước bị dùng lại ngoài cửa sổ này làm thu hồi cả phiên. Cửa sổ 5 giây cố ý dung hòa retry/nhiều tab và phát hiện replay; không ngăn kẻ trộm dùng token trong khoảng này.
- Logout thu hồi phiên trên server rồi xóa cả hai cookie. Bản sao access/refresh của phiên đó bị từ chối ngay ở request tiếp theo. Các phiên đăng nhập độc lập khác không bị ảnh hưởng.
- Cả ba luồng đổi/reset mật khẩu tăng authVersion cùng thao tác ghi password, nên mọi phiên cũ (kể cả phiên hiện tại) mất hiệu lực; người dùng đăng nhập lại. Khóa tài khoản cũng tăng version, tránh token sống lại khi mở khóa.
- Auth responses dùng Cache-Control: no-store. Frontend đồng bộ refresh trong tab, dùng Web Locks khi trình duyệt hỗ trợ, tự refresh và thử lại một lần khi API được bảo vệ trả 401. Không tự gửi lại mutation vì lỗi mạng.
- Khi triển khai lần đầu, token cũ không có sid/version bị từ chối và cần đăng nhập lại. Không xóa dữ liệu tài khoản/nhân viên; không cần migration phá dữ liệu.

## Chống CSRF cho API admin

Mọi POST/PATCH/PUT/DELETE dưới /admin (gồm login, refresh, logout và multipart upload) bắt buộc header X-Requested-With: AsiaPortal. Kiểm tra Origin theo danh sách CORS chính xác; nếu thiếu thì kiểm tra Referer khi có. Origin null/lạ hoặc thiếu/sai custom header trả 403. GET/HEAD/OPTIONS không thay đổi dữ liệu và được miễn. Header không phải bí mật hay token xác thực: nó buộc JavaScript từ origin khác phải qua CORS preflight, còn HTML form không tự gắn được. SameSite=Lax tiếp tục là lớp bổ sung. Giữ danh sách origin hẹp, không wildcard. curl/Postman phải gửi header này và vẫn cần cookie hợp lệ; CSRF không nhằm chống người đã đánh cắp token hoặc XSS trên origin tin cậy.

Frontend và backend phải triển khai cùng phiên bản để tránh client cũ thiếu header nhận 403. HTTP nội bộ vẫn chạy được, nhưng chống CSRF/thu hồi phiên không thay thế HTTPS.


Khi mở lại trình duyệt chỉ còn refresh cookie, frontend kiểm tra /admin/auth/me rồi khôi phục bằng /admin/auth/refresh khi cần. Luồng xác minh giới hạn 15 giây; hết thời gian hủy request, giải phóng trạng thái chờ và hiện Thử lại. 401/403 chuyển về đăng nhập; lỗi mạng/429 không xóa phiên hay mất nội dung form đang chỉnh. Sự kiện online, focus và mỗi 60 giây kích hoạt kiểm tra lại.

## Role và permission

| Thành phần | Cách hoạt động |
| --- | --- |
| Role | `admin`, `manager`, `user`; account `user` không vào admin. |
| Admin gốc | Account có role `admin`, có toàn bộ `PERMISSION_ACTIONS` bất kể nhóm quyền. Các Admin gốc ngang quyền và quản lý được tài khoản của nhau. |
| Manager | Quyền là hợp các `actions` của nhóm quyền active được gán. |
| `requireAdminRole` | Được route dùng cho audit log, account, permission group; hiện yêu cầu `admin`. |
| `requirePermissions` | Tất cả quyền truyền vào phải có; dashboard và employee dùng middleware này. |
| Update employee | `employees:update` bao gồm thông tin, trạng thái làm việc và ảnh sơ đồ. |
| Media | Xem/tạo/xóa cần lần lượt `media:view`, `media:create`, `media:delete`. PATCH đổi `status` cần `media:publish`; PATCH nội dung khác cần `media:update`; body gồm cả status và nội dung cần cả hai quyền. POST bài published cần thêm `media:publish`. |

Danh mục chuẩn nằm trong `backend/src/config/permission-catalog.ts`, trả qua GET `/admin/permission-groups/catalog` (admin only), gồm 16 quyền:

- Dashboard: `dashboard:view`.
- Nhân sự: `employees:view`, `employees:view-birth-date`, `employees:create`, `employees:update`, `employees:delete`, `employees:trash`.
- Truyền thông: `media:view/create/update/publish/delete`.
- Lịch họp: `meetings:view/create/update/delete`.

`employees:delete` chỉ chuyển nhân viên vào thùng rác. `employees:trash` bao gồm xem, khôi phục và xóa vĩnh viễn. Không tách quyền cho trạng thái “Đã nghỉ việc”.

Mọi response employee admin (kể cả create/update/delete/restore, list và trash) loại bỏ `birthDate` nếu thiếu `employees:view-birth-date`. API public tiếp tục không trả ngày sinh với bất kỳ tài khoản nào.

Mỗi request nạp account và các nhóm active từ MongoDB, hợp nhất quyền và loại mã quyền cũ/không hợp lệ; không tin role/actions từ JWT hoặc localStorage. Thay đổi nhóm, gán nhóm và khóa tài khoản có hiệu lực ngay ở request tiếp theo. Nhóm cũ không tự nhận quyền xem ngày sinh/quản lý thùng rác mới; admin cần chọn và lưu nếu muốn cấp.

Frontend tạo/gán/sửa/vô hiệu hóa nhóm qua API, chỉ thông báo thành công sau khi lưu; hỗ trợ nhiều nhóm mỗi tài khoản. Không còn tài khoản, nhóm hay thùng rác giả lưu trong trình duyệt. Chỉ metadata phiên được cache cho UI; route được xác minh bằng /auth/me trước khi hiển thị, khi focus và mỗi 60 giây.

## Đổi mật khẩu khi đã đăng nhập

Áp dụng cho cả Admin gốc và Quản lý. POST `/admin/auth/password/request-otp` nhận `{ currentPassword, newPassword }`, xác minh mật khẩu hiện tại bằng bcrypt; mật khẩu mới 8–32 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt, không có khoảng trắng và khác hiện tại. Chưa cập nhật password ở bước này. OTP chỉ gửi đến email lấy từ tài khoản hiện tại trong MongoDB, không nhận email đích từ client.

Client nhận `{ requestId, email, expiresInSeconds, resendAfterSeconds }` và hiển thị ô nhập OTP. PATCH `/admin/auth/password` bắt buộc `{ requestId, code }` (UUID và 6 chữ số); payload đổi trực tiếp cũ bị từ chối. Không lưu mật khẩu/OTP trong localStorage; sau khi gửi mã thành công, giao diện xóa các ô mật khẩu khỏi state.

Mã ngẫu nhiên 6 số được HMAC-SHA256 bằng OTP_SECRET với mục đích, account ID và request ID; bản ghi riêng lưu hash OTP, hash bcrypt của mật khẩu mới và hash mật khẩu hiện tại, cả ba đều select:false. TTL dọn bản ghi và service vẫn kiểm tra hạn 3 phút. Sai tối đa 5 lần cho mỗi yêu cầu, kể cả sau gửi lại; bộ đếm cập nhật nguyên tử. POST `/admin/auth/password/resend-otp` nhận `{ requestId }`, chờ 60 giây, tối đa 3 lần; gửi lại tạo mã mới và vô hiệu mã trước. Yêu cầu mới thay thế yêu cầu cũ, cũng chịu cooldown 60 giây.

Xác nhận dùng transaction để xóa OTP một lần và cập nhật password có điều kiện: tài khoản vẫn active/admin hoặc manager, email và hash password cũ chưa thay đổi. OTP của tài khoản khác, hết hạn, đã dùng hoặc đã bị thay thế đều bị chặn; hai xác nhận đồng thời chỉ một lần thành công. Nếu tài khoản/password thay đổi, transaction rollback và yêu cầu nhập lại mật khẩu. Lỗi SMTP trả 503; gửi lần đầu thất bại xóa đúng yêu cầu, gửi lại thất bại khôi phục mã trước nếu chưa có yêu cầu mới thay thế.

Limiter theo account: gửi mới/gửi lại dùng chung 10 lượt trong rateLimitWindowMs; xác nhận 30 lượt trong cùng cửa sổ (mặc định 15 phút). Dùng SMTP và OTP_SECRET hiện có. Việc Admin đặt lại mật khẩu cho tài khoản khác vẫn qua API quản trị riêng theo chính sách Admin gốc.

## OTP đăng ký và đặt lại mật khẩu

Luồng quên mật khẩu dùng generation `requestId` nội bộ mới cho mỗi lượt phát hành OTP, đưa ID này vào HMAC-SHA256. API vẫn nhận email/code và không trả ID/hash/mã. Các bản ghi cũ chưa có ID được hỗ trợ đến khi hết hạn, nhưng chỉ so khớp với bản ghi còn thiếu ID để không tác động yêu cầu mới.

Nhập sai tăng `otpAttempts` bằng `$inc` có điều kiện khớp email/generation/hash, còn hạn và dưới 5 lần; lần thứ 5 và các lần tiếp theo bị từ chối 429. Không xóa bản ghi khi đạt ngưỡng để tránh làm mất trạng thái khóa. Gửi lại giữ số lần sai, đổi generation/code nguyên tử, giới hạn 3 lần và chờ 60 giây. Bắt đầu yêu cầu mới cũng phải qua cooldown theo email để không ghi đè yêu cầu đang chờ từ nhiều IP. SMTP lỗi chỉ dọn/khôi phục đúng generation, không ghi đè bộ đếm nhập sai hay mã được phát hành sau đó.

Đặt lại mật khẩu băm mật khẩu trước rồi dùng MongoDB transaction để tiêu thụ OTP bằng `findOneAndDelete` có điều kiện (generation/hash/hạn/số lần sai), tìm account và cập nhật password + tăng authVersion trong cùng transaction. Hai yêu cầu đồng thời chỉ một lần được commit. OTP hết hạn, bị thay thế hoặc đạt ngưỡng trong lúc băm sẽ bị từ chối trước khi ghi password. Nếu ghi account lỗi, transaction rollback cả việc tiêu thụ OTP. Chạy trên MongoDB replica set/mongos hỗ trợ transaction, giống các luồng đổi mật khẩu và quản trị tài khoản; không fallback sang hai thao tác độc lập.

- Cả hai dùng mã ngẫu nhiên 6 số, HMAC-SHA256 với `OTP_SECRET`, hạn 3 phút, tối đa 5 lần sai, cooldown gửi lại 60 giây và tối đa 3 lần resend ([registration-otp.service.ts](/D:/Vscode/Asia-Portal/backend/src/services/user/registration-otp.service.ts:13), [password-reset-otp.service.ts](/D:/Vscode/Asia-Portal/backend/src/services/user/password-reset-otp.service.ts:13)).
- DB chỉ lưu hash OTP (`select: false`); document có TTL index tại `otpExpiresAt` ([password-reset-otp.model.ts](/D:/Vscode/Asia-Portal/backend/src/models/password-reset-otp.model.ts:7)). Service vẫn chủ động kiểm tra hạn và xóa bản ghi hết hạn.
- Đăng ký lưu mật khẩu bcrypt hash trong pending registration, gửi email rồi xác nhận để tạo account `user/pending`; nếu gửi email thất bại service cố xóa pending tương ứng ([registration-otp.service.ts](/D:/Vscode/Asia-Portal/backend/src/services/user/registration-otp.service.ts:48)).
- Đặt lại mật khẩu chỉ cập nhật password sau khi OTP khớp, rồi xóa OTP ([password-reset-otp.service.ts](/D:/Vscode/Asia-Portal/backend/src/services/user/password-reset-otp.service.ts:101)). SMTP lỗi được map 503 bởi `emailService`.

## Bảo mật/rate limit liên quan

Whitelist CORS bỏ `*`, cho request không có `Origin`; Helmet, body limit 1 MB và mongo sanitize `body`/`params` nằm ở [index.ts](/D:/Vscode/Asia-Portal/backend/index.ts:26). Register dùng 5 lần/15 phút theo IP; login 30 lần sai/15 phút theo IP (`LOGIN_RATE_LIMIT_MAX`, chỉ để chặn một máy dò nhiều tên đăng nhập) cộng luật riêng theo tài khoản bên dưới; refresh 60; API public 300, admin đã xác thực 600 theo account ([security.config.ts](/D:/Vscode/Asia-Portal/backend/src/config/security.config.ts:20)).

### Tên đăng nhập và nhập sai mật khẩu

- **Đăng nhập bằng tên đăng nhập** (`username`, chữ thường, duy nhất, kể cả tài khoản trong thùng rác), không phải email. Cả `/admin/auth/login` và `/user/auth/login` nhận `{ username, password, rememberMe }`. Tài khoản mới mặc định `username = email`. Tài khoản cũ được gán `username = email` khi backend khởi động (`fillMissingUsernames`, chạy lại không đổi gì).
- **Đổi tên đăng nhập:** người quản lý tài khoản đổi ở PATCH `/admin/accounts/:id` (`username`), 3–100 ký tự `a-z 0-9 . _ - @ +`, không phân biệt hoa thường. Dùng khi có người cố dò mật khẩu một tài khoản: đổi sang tên khác rồi báo cho chủ tài khoản. Email giữ nguyên, phiên đăng nhập không bị đăng xuất, không gửi email báo.
- **Nhập sai mật khẩu** (theo tài khoản, chung cho hai cổng; `services/admin/login-guard.service.ts`, trường nội bộ `loginGuard`):
  - Sai 5 lần: chờ 10 phút. Sai thêm 5 lần: chờ 30 phút. Sai thêm 5 lần: tài khoản bị khóa như nút ổ khóa (`status = inactive`, `lock.kind = "login-failed"`, tăng `authVersion`). Admin gốc cũng bị khóa theo luật này.
  - Trong lúc chờ hoặc khi đã khóa, mật khẩu không được thử (kể cả đúng). Vòng cuối báo "Còn N lần thử trước khi tài khoản bị khóa"; các vòng trước chỉ báo chung "Tên đăng nhập hoặc mật khẩu không chính xác." để không lộ tên đăng nhập nào tồn tại.
  - Đăng nhập đúng, hoặc 24 giờ không sai lần nào, thì đếm lại từ đầu. Tên đăng nhập không tồn tại chỉ bị giới hạn theo IP.
  - Mở khóa: chỉ admin bấm mở khóa. Người dùng và Quản lý dù đặt lại mật khẩu qua "Quên mật khẩu" vẫn bị khóa (tài khoản `user` bị khóa còn không nhận được mã). Riêng **Admin gốc** tự mở khóa được bằng "Quên mật khẩu" (cả hai cổng), vì không còn ai khác mở khóa cho Admin gốc; chỉ áp dụng loại `login-failed`, không mở khóa tay hay khóa do nhân viên nghỉ việc/xóa hồ sơ.
- **Email mã "Quên mật khẩu"** ghi kèm tên đăng nhập, để người quên tên đăng nhập vẫn vào lại được.

Meeting admin bổ sung meetings:view/create/update/delete. Mọi route qua cổng requireAdminAuth; thu hồi OTP dùng meetings:delete, không xác thực OTP thay người dùng. Chi tiết tại [admin-meetings.md](admin-meetings.md).

## Giao diện quản lý nhóm quyền

Danh sách hiển thị trạng thái trực tiếp từ MongoDB: active là “Đang sử dụng”, inactive là “Đã vô hiệu hóa”, độc lập số tài khoản được gán. Nút khóa mở hộp xác nhận có Hủy và Xác nhận; chỉ gọi PATCH sau khi xác nhận. Nút bút dẫn tới `/admin/access-control/roles/[id]/edit`. Trang này nạp nhóm từ API, điền sẵn tên, mô tả và các checkbox quyền; lưu cả ba trường qua PATCH `/admin/permission-groups/:id`, giữ nguyên trạng thái hiện tại. Khi API lỗi, giữ nguyên form/hộp xác nhận để thử lại.

Trang `/admin/access-control` là trang chọn chức năng bằng ba thẻ. Quản lý tài khoản chuyển đến `/admin/access-control/accounts`; danh sách nhóm và tạo nhóm lần lượt ở `/admin/access-control/roles` và `/admin/access-control/roles/new`. Các trang con không hiển thị thanh tab; nút Phân quyền quản lý trên sidebar quay về trang chọn chức năng. Các route này tiếp tục chỉ dành cho Admin và dữ liệu các trang con được tải từ API.

Nút Thêm tài khoản dẫn đến `/admin/access-control/accounts/new`, là trang riêng trong giao diện admin. Form giữ kiểm tra email công ty, số điện thoại Việt Nam, mật khẩu/xác nhận và chỉ cho chọn nhóm active tải từ API. Lưu thành công qua POST `/admin/accounts` thì quay về danh sách đã tải lại; API lỗi giữ nguyên dữ liệu form. Mũi tên quay lại và Hủy về trang quản lý tài khoản.

Email/số điện thoại được kiểm tra trực tiếp từ MongoDB qua POST `/admin/accounts/check-contacts` (admin only) khi rời ô nhập; POST tạo luôn kiểm tra lại và unique index ngăn tạo trùng đồng thời. Kết quả chỉ có boolean khả dụng. Số +84/0 và số có khoảng trắng/chấm/gạch nối được chuẩn hóa và so khớp cả dữ liệu cũ. Lỗi 409 có fieldErrors để hiển thị tại đúng ô, không chuyển về danh sách khi thất bại. Các tài khoản đã trùng trước đó được giữ nguyên; backend chặn thêm tài khoản dùng cùng số.

Danh sách tài khoản có cột Loại tài khoản riêng: Admin gốc hoặc Quản lý. Nhấn Chỉnh sửa để chọn và lưu qua PATCH. Chỉ Admin gốc có quyền thao tác; tài khoản đang đăng nhập không có nút tự sửa loại/khóa/xóa. Admin gốc khác vẫn có nút chỉnh sửa và xóa có xác nhận. Form thêm mặc định Quản lý; chọn Admin gốc ẩn phần gán nhóm, thông báo có toàn quyền và gửi role admin. Vai trò admin được lưu ở account, không suy ra từ tên nhóm hoặc số quyền đã tích.

Backend chặn tự hạ quyền, tự khóa, tự xóa và mất Admin gốc active cuối cùng. Các thay đổi tài khoản dùng transaction và một khóa ghi chung; actor được kiểm tra lại sau khi nhận khóa để ngăn request đồng thời của người vừa bị hạ quyền. Quyền quản lý đủ 17 action không bao gồm quyền đổi loại tài khoản; cổng role admin luôn được giữ. Quyền `media:trash` mới dành riêng cho xem, khôi phục và xóa vĩnh viễn trong thùng rác truyền thông; nhóm cũ không tự được cấp thêm quyền này. Chi tiết contract và concurrency tại `api-response.md` và `media-trash.md`.

Form tạo/chỉnh sửa có màu sắc, icon và xem trước nhãn; hai giá trị được lưu qua POST/PATCH và dùng cho nhãn ở danh sách nhóm/tài khoản. Nút thùng rác mở hộp xác nhận xóa có tên nhóm và số tài khoản đang gán. Sau xác nhận, DELETE xóa nhóm và gỡ nhóm khỏi tài khoản; tài khoản giữ nguyên, quyền từ các nhóm còn lại vẫn được hợp như trước. Quyền nhóm đã xóa bị thu hồi ở request xác thực kế tiếp.

## Đổi email khi đã đăng nhập

Admin gốc và Quản lý đều được đổi email của chính mình tại `/admin/account/change-email`, mở từ mục Đổi email trong Tài khoản của tôi. POST `/admin/auth/email/request-otp` nhận `{ newEmail }`; backend lấy chủ tài khoản từ cookie, không cho chọn account ID khác. Email mới dùng chung schema email công ty khi tạo tài khoản: trim/lowercase, đúng định dạng, tối đa 150 ký tự, đuôi chính xác @asiafnb.com. Đã bật lại giới hạn tên miền sau khi kiểm thử. Từ chối email giống hiện tại (400) hoặc đã có ở bất kỳ tài khoản/trạng thái nào (409).

OTP được gửi đến email mới. Email tài khoản vẫn giữ nguyên đến khi PATCH `/admin/auth/email` nhận đúng `{ requestId, code }`. Mã 6 số dùng HMAC-SHA256 với OTP_SECRET, mục đích email-change, chủ tài khoản, UUID yêu cầu và email đích; DB chỉ lưu hash OTP, snapshot email hiện tại và hash password (select:false). TTL và service kiểm tra hạn 3 phút. Tối đa 5 lần sai mỗi yêu cầu, giữ số lần sai khi gửi lại; cooldown 60 giây, tối đa 3 gửi lại. Limiter riêng theo account: request/resend chung 10, confirm 30 trong cửa sổ cấu hình (mặc định 15 phút).

Gửi lại tạo mã khác và vô hiệu mã trước; tạo yêu cầu mới thay thế yêu cầu trước. Lỗi SMTP gửi lần đầu xóa đúng yêu cầu, lỗi gửi lại khôi phục mã trước nếu vẫn là cùng phiên. Không trả OTP/hash trong response.

Xác nhận dùng transaction: tiêu thụ OTP một lần, kiểm tra lại email chưa bị chiếm, rồi cập nhật email có điều kiện tài khoản còn active/admin hoặc manager, email/password cũ chưa đổi. Unique index account.email chặn hai tài khoản đồng thời nhận cùng địa chỉ; lỗi trả 409 và rollback. Các trường role/status/nhóm quyền/password không bị thay đổi. Chỉ tài khoản đang đăng nhập được tác động, nên Quản lý không thể dùng API này để sửa Admin gốc.

Sau thành công, response `{ email }` cập nhật metadata phiên và thông tin tài khoản. Middleware lấy email hiện tại từ MongoDB theo JWT sub, nên cookie hiện tại tiếp tục hoạt động; lần đăng nhập sau dùng email mới và password cũ. Email cũ không còn đăng nhập được. OTP đổi mật khẩu đã phát hành cho email cũ bị snapshot check từ chối.

Mật khẩu đặt mới còn bị giới hạn tối đa 72 byte UTF-8 ở cả frontend và backend, vì bcrypt bỏ qua phần vượt giới hạn này. Giới hạn ký tự 8–32 và các yêu cầu độ mạnh vẫn giữ nguyên. Không áp dụng quy tắc mới lên luồng kiểm tra mật khẩu cũ; hash cũ không tự được sửa, mật khẩu cũ vượt 72 byte cần được đặt lại để loại bỏ việc cắt ngắn trước đây.

## Quản lý phiên đăng nhập

Hai yêu cầu GET tải danh sách phiên và danh sách tài khoản trong bộ chọn có hạn chờ tổng 15 giây, gồm đọc response, retry và khôi phục xác thực. Hết hạn sẽ hủy request, hiện lỗi cùng nút thử lại; không xóa cookie. Hủy do chuyển tài khoản/rời trang không hiển thị lỗi và không ghi đè dữ liệu của tài khoản mới.

Trang `/admin/sessions` cho Admin gốc và Quản lý xem/thu hồi phiên của chính mình. Admin gốc được chọn tài khoản khác; Quản lý bị chặn ở service khi truyền `accountId` của người khác, kể cả biết ID bản ghi phiên. Đây là chức năng riêng, không cấp quyền vào trang Phân quyền quản lý.

Danh sách chỉ gồm phiên còn hạn, đúng authVersion của tài khoản còn được vào admin. Hiển thị trình duyệt/hệ điều hành (suy từ User-Agent, có thể giả mạo), IP đăng nhập và IP server quan sát gần nhất, thời điểm tạo/hoạt động/hết hạn, nhãn phiên hiện tại. Không định vị địa lý, lấy MAC, hostname hoặc ràng buộc xác thực vào IP. Phiên cũ thiếu metadata hiển thị Chưa xác định. Hoạt động gần nhất cập nhật tối đa khoảng mỗi phút khi có request hợp lệ; không có nghĩa là người dùng đang trực tuyến.

Thu hồi một phiên dùng ID bản ghi MongoDB với điều kiện accountId; không trả mã phiên JWT, hash, nonce hoặc token. Thu hồi các phiên khác giữ mã phiên hiện tại. Thu hồi tất cả tăng authVersion nguyên tử rồi dọn phiên có version cũ, tránh xóa phiên đăng nhập mới được tạo đồng thời. Thu hồi phiên hiện tại xóa cả hai cookie và UI chuyển về đăng nhập. Mọi thao tác có hộp xác nhận, giữ hộp và báo lỗi khi API thất bại. Audit dùng action session.revoked/session.revoked_others/session.revoked_all, entity account; không ghi mã phiên/token. Không thêm OTP đăng nhập.

## Chỉnh sửa tài khoản quản lý

Nút Chỉnh sửa mở /admin/access-control/accounts/[id]/edit, gồm Thông tin tài khoản, Phân quyền và Mật khẩu. Chỉ Admin gốc được truy cập UI/API này; Quản lý bị từ chối kể cả có đủ quyền nghiệp vụ. Email vẫn là định danh đăng nhập, không có tên đăng nhập riêng và không có ô Ghi chú.

Admin gốc đổi email của tài khoản khác qua PATCH /admin/accounts/:id không cần OTP. Đổi email của chính mình bắt buộc dùng quy trình OTP đến email mới; API quản trị chặn tự đổi email để tránh bỏ qua xác nhận. Các quy tắc bảo vệ Admin cuối cùng, tự khóa/hạ quyền/xóa vẫn giữ nguyên.

Form dùng chung validate với tạo tài khoản: họ tên 2–100 ký tự theo quy tắc tên, email công ty @asiafnb.com được trim/lowercase, số Việt Nam chuẩn hóa +84/0 và định dạng dấu cách/chấm/gạch. Kiểm tra trùng khi blur cho contact thay đổi, API lưu luôn kiểm tra lại. Hiển thị fieldErrors tại ô tương ứng; không làm mất dữ liệu khi lỗi.

Tab Mật khẩu gọi PATCH /admin/accounts/:id/password với password, confirmPassword bắt buộc, notifyUser tùy chọn. Mật khẩu 8–32 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt, không chứa khoảng trắng và xác nhận trùng chính xác. Không xem hoặc gửi mật khẩu qua email; tùy chọn thông báo chỉ gửi sự kiện đặt lại. Lỗi gửi mail sau khi đã lưu được báo riêng bằng notificationSent=false. Không có tính năng bắt buộc đổi mật khẩu lần đăng nhập sau, các cờ dữ liệu cũ bị bỏ qua.

Thay đổi thông tin, quyền hoặc mật khẩu chưa lưu đều kích hoạt hộp hỏi chung khi Hủy/quay lại/sidebar/browser Back/reload/đóng tab. Form chưa sửa hoặc đã lưu thành công không hỏi. Lưu và rời trang kiểm tra toàn bộ các phần đang sửa trước khi gọi API. Ghi audit account.updated/account.password_reset, không ghi mật khẩu.

## Tài khoản Người dùng và quyền quản lý tài khoản

- **Loại tài khoản:** `admin` (Admin gốc), `manager` (Quản lý), `user` (Người dùng). Người dùng đăng nhập ở trang chính (`/user/auth`), không vào được trang quản trị. Chỉ tài khoản `manager` mang nhóm quyền; tạo hoặc đổi sang `admin`/`user` luôn xóa nhóm quyền.
- **Quyền `accounts:manage-users`:** Admin gốc có sẵn. Admin gốc cấp quyền này cho nhóm (ví dụ HR) để Quản lý trong nhóm vào `/admin/access-control/accounts`. Quản lý có quyền này chỉ thấy và thao tác tài khoản `user`: tạo, sửa, khóa, duyệt, xóa, đặt lại mật khẩu. Họ không đổi được loại tài khoản, không gán nhóm quyền và không đụng tới tài khoản Quản lý hay Admin gốc. `adminAccountService` kiểm tra lại quyền sau khi nhận khóa ghi, nên gỡ quyền khỏi nhóm có hiệu lực ngay.
- **Liên kết hồ sơ nhân viên:** tài khoản và hồ sơ nhân viên là hai bản ghi riêng, khớp nhau bằng email. Form tạo tài khoản dùng `GET /admin/accounts/employee-lookup` để chọn nhân viên và tự điền họ tên, email, số điện thoại.
- **Đồng bộ khi nhân viên rời đi** (`employee.controller` gọi `employeeAccountLinkService`):

  | Thao tác với hồ sơ nhân viên | Tài khoản cùng email |
  | --- | --- |
  | Đổi trạng thái sang `inactive` (lần đầu) | Khóa (`inactive`, `lock.kind = employee-left`) và tăng `authVersion` để đăng xuất mọi phiên |
  | Chuyển vào thùng rác | Khóa như trên (`lock.kind = employee-deleted`) |
  | Khôi phục, hoặc đổi lại đang làm việc | Không đổi; Admin tự mở khóa |
  | Xóa vĩnh viễn | Chuyển tài khoản vào thùng rác tài khoản |

  Tài khoản Admin gốc không bao giờ bị khóa hoặc xóa tự động; response chỉ nhắc admin kiểm tra. Mỗi lần khóa hoặc chuyển vào thùng rác tự động ghi audit `account.auto_locked` / `account.auto_trashed`. Response của cập nhật, xóa và xóa vĩnh viễn nhân viên có `data.linkedAccount` (`none`, `locked`, `trashed`, `admin-skipped`) để giao diện hiện toast tương ứng; `admin-skipped` hiện cảnh báo nhắc khóa tay. Nếu bước này lỗi sau khi hồ sơ đã lưu, API trả 500 kèm hướng dẫn xử lý thủ công.
- **Tự đăng ký:** tắt mặc định. Bật bằng `USER_REGISTRATION_ENABLED=true` trong `backend/.env` rồi khởi động lại backend. Khi tắt, `/user/auth/register*` trả 404; `GET /user/site-settings` trả `userRegistrationEnabled` để frontend ẩn liên kết Đăng ký và chuyển `/register` về `/login`.
- **Khóa tài khoản:** `POST /admin/accounts/:id/lock` (lý do không bắt buộc, tối đa 200 ký tự) và `/unlock`. Admin gốc khóa được mọi tài khoản, kể cả Admin gốc khác, trừ chính mình và Admin gốc active cuối cùng; Quản lý chỉ khóa được tài khoản `user`. Tài khoản bị khóa lưu `lock = { kind, note?, byName?, at }`: `manual` (khóa tay, gồm cả đổi trạng thái ở form sửa), `employee-left`, `employee-deleted`, `restored`, `login-failed` (nhập sai mật khẩu quá nhiều lần, xem mục Tên đăng nhập và nhập sai mật khẩu). Mở khóa xóa `lock`; lịch sử nằm trong audit log. Giao diện hỏi xác nhận thêm khi mở khóa `employee-left`/`employee-deleted`.
- **Thùng rác tài khoản:** xóa ở danh sách là **xóa mềm** (`isDeleted`, `deletedAt`, `deletedBy`, status `inactive`, tăng `authVersion`). Tài khoản trong thùng rác không đăng nhập được (`findByUsernameWithPassword`, `findActiveById` loại trừ), không hiện trong danh sách và số liệu, nhưng vẫn giữ email/số điện thoại. Quyền `accounts:trash` (kèm `accounts:manage-users`) cho xem thùng rác, khôi phục (về trạng thái khóa, `lock.kind = restored`) và xóa vĩnh viễn; Quản lý chỉ thao tác tài khoản `user`.
- **Luật mật khẩu mới** (`newPasswordSchema`, dùng cho đăng ký, tạo, đặt lại và tự đổi mật khẩu ở cả trang quản trị và người dùng): 8–32 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt, **chỉ ký tự ASCII in được** (không dấu, không emoji), không khoảng trắng. Đăng nhập và ô "mật khẩu hiện tại" không áp luật này, nên mật khẩu cũ có dấu vẫn đăng nhập được.
- **Quản lý phải có nhóm quyền:** tạo tài khoản `manager` cần ít nhất một nhóm quyền (Joi `createAccountSchema` và `adminAccountService`). Khi sửa, đổi sang `manager` hoặc gửi `permissionGroupIds` cho một Quản lý cũng phải còn ít nhất một nhóm; Quản lý tạo trước luật này vẫn sửa được các trường khác. Quản lý có quyền `accounts:manage-users` không thấy ô chọn loại tài khoản: tài khoản họ tạo luôn là Người dùng.

## Xác thực 2 bước (TOTP) cho trang quản trị

Mọi tài khoản vào trang quản trị (Admin gốc và Quản lý) phải qua 2 bước; cổng người dùng không đổi.

- **Đăng nhập:** `POST /admin/auth/login` chỉ kiểm tra mật khẩu và trả `challengeToken` (hết hạn 5 phút, lưu dạng hash trong `AdminMfaChallenge`), chưa có cookie. `POST /admin/auth/mfa/verify` nhận mã 6 số từ Google/Microsoft Authenticator hoặc một mã khôi phục, đúng mới cấp phiên. Đổi mật khẩu giữa hai bước hủy challenge.
- **Nhập sai mã** (đăng nhập và trang tài khoản) theo đúng các vòng của sai mật khẩu (`login-guard.config.ts`): sai 5 → chờ 10 phút, sai thêm 5 → chờ 30 phút, sai thêm 5 (tổng 15) → khóa tài khoản như sai mật khẩu (`lock.kind = "login-failed"`, `note` ghi lý do mã xác thực; mở khóa như cũ, Admin gốc tự mở bằng "Quên mật khẩu"). Bộ đếm riêng theo tài khoản (`AdminMfaGuard`, mọi IP): nhập đúng **mật khẩu không xóa** bộ đếm, chỉ nhập đúng **mã** (hoặc 24 giờ không sai) mới xóa. Mỗi lần hết một vòng: email cảnh báo cho chủ tài khoản ("có người nhập đúng mật khẩu nhưng sai mã", kèm IP và thiết bị) và ghi audit `account.mfa_failures`, hiện trong tab Xác thực 2 bước.
- **Lần đầu:** chưa liên kết thì bước 1 trả kèm `setup` (khóa base32 + `otpauth://` để vẽ QR). Mã đầu tiên đúng thì lưu liên kết (`AdminMfa`) và trả **10 mã khôi phục**, chỉ hiện một lần.
- **Mã TOTP:** RFC 6238, SHA-1, 30 giây, 6 số, chấp nhận lệch ±1 bước; mỗi bước chỉ dùng một lần (`lastUsedStep`). Viết bằng `crypto` của Node (`utils/auth/totp.ts`), không dùng thư viện ngoài. **Đồng hồ máy chủ phải đúng giờ (NTP)**, lệch quá ~1 phút là mã luôn sai.
- **Lưu trữ:** khóa TOTP mã hóa AES-256-GCM, mã khôi phục lưu HMAC; khóa dẫn xuất từ `OTP_SECRET` (`utils/auth/mfaSecrets.ts`). Đổi `OTP_SECRET` thì mọi liên kết cũ không đọc được: chạy `yarn mfa:reset --all` để mọi người liên kết lại.
- **Tự phục vụ** (Thông tin tài khoản → Xác thực 2 bước): đổi điện thoại (mật khẩu + mã máy cũ hoặc mã khôi phục → quét QR → mã máy mới; máy cũ chỉ hết hiệu lực khi xác nhận xong), tạo lại 10 mã khôi phục. Không có nút tắt 2 bước.
- **Mất cả điện thoại lẫn mã khôi phục:** Admin gốc khác bấm "Đặt lại xác thực 2 bước" ở trang sửa tài khoản (không tự làm cho chính mình). Người đó bị đăng xuất mọi nơi và liên kết lại ở lần đăng nhập tới. Nếu mọi Admin gốc đều mất: trên máy chủ chạy `yarn mfa:reset --email ten@asiafnb.com`.
- **Email báo liên kết:** liên kết điện thoại lần đầu hoặc đổi điện thoại thì chủ tài khoản nhận email (tên điện thoại, thời điểm, IP, thiết bị) kèm lời dặn "nếu không phải bạn, báo bộ phận IT ngay".
- **Nhật ký:** `account.mfa_enabled`, `account.mfa_changed`, `account.mfa_recovery_used`, `account.mfa_recovery_regenerated`, `account.mfa_reset`, `account.mfa_failures`.

## Cổng người dùng khi website mở ra Internet

- Danh bạ nhân viên, sơ đồ tổ chức (phần nhân viên theo phòng), lịch họp, đặt/hủy phòng, góp ý, hồ sơ, cài đặt và thông báo đều qua `requireUserAuth` (`backend/src/middlewares/user-auth.middleware.ts`). Giao diện ẩn các phần này với khách, nhưng chính API mới là nơi chặn.
- `/user/media` cũng qua `requireUserAuth`: toàn bộ cổng là nội bộ, mọi bài truyền thông chỉ dành cho tài khoản đã đăng nhập. Chỉ `/user/auth/*` và `/user/site-settings` (màn hình đăng nhập cần đọc) là công khai.
- Chỉ nhận cookie `asia_user_token` (JWT `aud: "asia-user"`); token cổng quản trị bị từ chối. Phiên vẫn kiểm tra `authVersion` và bản ghi `AuthSession` như cổng quản trị.
- `GET /user/auth/me` và `/refresh` trả thêm `canAccessAdmin` (role admin/manager), `position`, `department`, `avatar` từ hồ sơ nhân viên cùng email. `canAccessAdmin` chỉ để hiện liên kết "Vào trang quản trị" (mở tab mới); trang quản trị vẫn bắt đăng nhập riêng và phiên cổng người dùng luôn có `permissions: []`.
- Đổi mật khẩu ở cổng người dùng cần mật khẩu hiện tại, dùng chung chính sách mật khẩu; sau khi đổi, `authVersion` tăng nên mọi phiên khác bị đăng xuất, thiết bị hiện tại được cấp phiên mới.
- Đặt phòng họp không còn OTP: danh tính đã được xác thực bằng đăng nhập, tên và email lấy từ tài khoản.
