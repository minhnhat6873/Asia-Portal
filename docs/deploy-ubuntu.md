# Deploy Asia Portal trên Ubuntu nội bộ

## Kiến trúc

Nginx trên Ubuntu nhận HTTP tại IP LAN → frontend Next.js và backend Express trong Docker → MongoDB. Compose chỉ publish cổng 3000/4000 trên `127.0.0.1`; nhân viên không truy cập trực tiếp các cổng này. MongoDB chạy trong container `mongodb`, không publish cổng và không seed dữ liệu khi khởi động. Cách dựng và chuyển dữ liệu từ Atlas xem [mongodb-local.md](mongodb-local.md); các bước nhắc tới Atlas bên dưới chỉ còn đúng khi `DATABASE` vẫn trỏ về Atlas.

Cấu hình mẫu dùng Ubuntu `192.168.17.23` và subnet `192.168.16.0/23`. Thay các giá trị nếu IP thay đổi. Nginx chỉ cho subnet này và loopback; đây không phải danh sách mọi VLAN của công ty. Nếu Wi-Fi khách cùng subnet, quy tắc này cũng cho khách truy cập: cần tách VLAN/ACL hoặc giới hạn nguồn cụ thể theo chính sách công ty.

## 1. Chuẩn bị

- Runtime hiện tại: Node.js 26.13.0 LTS, đồng bộ trong Dockerfile backend/frontend, CI, Render, `.node-version` và `.nvmrc`. Chạy trực tiếp trên Windows cần chọn Node 26 trước khi `yarn install`/test/build; không cần cài Node trên host Ubuntu khi chạy bằng Docker.
- Image Node 26 không có sẵn Yarn Classic; các stage cần cài dependency trong Dockerfile cài rõ `yarn@1.22.22` trước khi dùng lockfile.
- Khi nâng TypeScript 6, backend khai báo rõ `types: ["node", "jest"]` để nạp kiểu toàn cục cho Node và Jest; vẫn giữ kiểm tra `strict`.

- Cài Git, Docker Engine và Compose theo https://docs.docker.com/engine/install/ubuntu/.
- Lấy code đã commit/push về Ubuntu bằng Git. Không copy `node_modules` từ Windows.
- Cho phép IP public chiều ra của Ubuntu trong IP Access List của Atlas. Không nhập IP LAN. IP Internet có thể thay đổi hoặc có nhiều WAN, cần kiểm tra với quản trị mạng.
- Atlas, Cloudinary, SMTP cần kết nối ra ngoài; website nội bộ không có nghĩa là chạy hoàn toàn offline.

## 2. Cấu hình secret trên Ubuntu

Tại thư mục dự án, nếu chưa có `backend/.env`, tạo từ mẫu:

```bash
cp -n backend/.env.example backend/.env
chmod 600 backend/.env
nano backend/.env
```

Nhập riêng trên Ubuntu các giá trị thật đang dùng: `DATABASE` (chuỗi Atlas đầy đủ, đúng database), `JWT_SECRET`, `OTP_SECRET`, các biến `CLOUDINARY_*` và `SMTP_*`. Không gửi qua chat, không commit `.env`. Secret chỉ vào backend runtime, không vào frontend/build args/image.

Đặt các biến triển khai:

```dotenv
NODE_ENV=production
PORT=4000
CORS_ALLOWED_ORIGINS=http://192.168.17.23
DOMAIN_FRONTEND=http://192.168.17.23
AUTH_COOKIE_SECURE=false
TRUST_PROXY_HOPS=1
```

HTTP này chỉ là bước kiểm tra LAN, chưa mã hóa mật khẩu/session trên đường truyền. Trước sử dụng chính thức, cấu hình HTTPS bằng chứng chỉ được máy nhân viên tin cậy; đổi origin sang HTTPS và `AUTH_COOKIE_SECURE=true`. Không cần công khai website lên Internet để có HTTPS (có thể dùng CA nội bộ hoặc domain với DNS challenge).

Compose đọc env theo cú pháp của Docker Compose. Nếu secret có ký tự `$`, dùng giá trị single-quoted để không bị nội suy; mật khẩu trong MongoDB URI phải được URL-encode đúng. Không ghi dấu placeholder hay secret rỗng thay cho dữ liệu thật.

Tạo `frontend/.env` từ `frontend/.env.example`. Đặt `NEXT_PUBLIC_TINYMCE_API_KEY` (public key cho trình soạn thảo, cho phép origin triển khai) và `NEXT_PUBLIC_NETWORK_FOLDER_PATH` (đường dẫn UNC, ví dụ `\\192.168.26.11\data\PUBLIC\1_BOD`). Không dùng secret backend. Các lệnh Compose bên dưới dùng `--env-file frontend/.env` để truyền các biến public vào lúc build; file frontend bị loại khỏi Docker build context. Đổi biến `NEXT_PUBLIC_*` cần build lại image.

## 3. Build và chạy ứng dụng

```bash
sudo docker compose --env-file frontend/.env config --quiet
sudo docker compose --env-file frontend/.env up -d --build
sudo docker compose --env-file frontend/.env ps
curl -f http://127.0.0.1:4000/health
curl -I http://127.0.0.1:3000
```

`config --quiet` chỉ validate, không in giá trị secret. Build cần Internet. Backend phải kết nối Atlas thành công thì frontend mới khởi động. Nếu lỗi:

```bash
sudo docker compose --env-file frontend/.env logs --tail=80 backend
sudo docker compose --env-file frontend/.env logs --tail=80 frontend
```

Không gửi log chứa URI/password/token. Không chạy seed trên Atlas đã có dữ liệu. Container tự khởi động lại trừ khi đã dừng thủ công; healthcheck không tự restart một process còn chạy nhưng unhealthy. Ubuntu cần tắt auto-suspend và giữ mạng ổn định nếu chạy 24/24.

## 4. Nginx trên host

```bash
sudo apt install -y nginx
sudo cp deploy/nginx/asia-portal.conf /etc/nginx/sites-available/asia-portal
sudo ln -s /etc/nginx/sites-available/asia-portal /etc/nginx/sites-enabled/asia-portal
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

Nếu file cấu hình/symlink đã có, kiểm tra trước khi ghi đè. Không xóa site của dịch vụ khác. Nếu cổng 80 đang dùng, kiểm tra bằng `sudo ss -ltnp`; không dừng dịch vụ khác tùy tiện. `nginx -t` phải thành công trước khi reload.

Upload ảnh nhân viên gửi cả ảnh gốc và ảnh đã cắt (tối đa 5 MB/file). Đặt `client_max_body_size 12m;` trong site Nginx đang dùng để chứa hai file và phần multipart; sau đó `sudo nginx -t && sudo systemctl reload nginx`. Cập nhật frontend và backend cùng phiên bản để nhận được trường file `avatarOriginal`.

Kiểm tra trên Ubuntu rồi trên máy Windows cùng LAN:

```bash
curl -f http://192.168.17.23/backend-api/health
```

Mở `http://192.168.17.23` và `http://192.168.17.23/admin/login`. Máy khác không nên truy cập được `http://192.168.17.23:3000` hay `:4000`.

Kiểm tra `sudo ufw status verbose`. Nếu UFW đang active, cho đúng subnet vào HTTP:

```bash
sudo ufw allow from 192.168.16.0/23 to any port 80 proto tcp
```

Không bật/tắt firewall hoặc thay đổi toàn bộ rule khi chưa biết quyền truy cập SSH/RDP và dịch vụ đang dùng. Không tạo port forwarding/DMZ/tunnel public; kiểm tra cả firewall/router, VPN và IPv6 theo chính sách công ty. Docker published ports có thể bypass UFW, vì vậy các cổng ứng dụng được bind loopback thay vì tất cả interface.

### Luồng thông báo trực tiếp (SSE)

Trang mở một kết nối giữ lâu `/backend-api/(user|admin)/notifications/stream` để nhận tín hiệu thông báo mới ngay lập tức (âm thanh kể cả khi tab ẩn). Cả hai file Nginx trong `deploy/nginx/` đã có `location` riêng cho đường này: không đệm (`proxy_buffering off`), giữ mở 15 phút. Mỗi trình duyệt chỉ giữ 1 kết nối cho mọi tab (frontend `src/lib/notificationStream.ts`).

Mỗi kết nối qua Nginx dùng 2 connection (trình duyệt và backend). Ubuntu mặc định `worker_connections 768` cho mỗi worker, đủ khoảng 380 trình duyệt mở cùng lúc trên mỗi nhân CPU. Nếu nhiều hơn, tăng trong `/etc/nginx/nginx.conf` (khối `events`), ví dụ `worker_connections 4096;`, rồi `sudo nginx -t && sudo systemctl reload nginx`.

Tín hiệu nằm trong bộ nhớ backend, nên chỉ đúng khi backend chạy **một** container (như `compose.yaml` hiện tại).

### HTTPS và HTTP/2

Khi đã có chứng chỉ cho tên miền (ví dụ `asiafnb.vn`):

1. Chép chứng chỉ vào `/etc/ssl/asia-portal/fullchain.pem` và `privkey.pem` (`chmod 600` cho `privkey.pem`), hoặc sửa đường dẫn trong file cấu hình.
2. Dùng `deploy/nginx/asia-portal-https.conf` thay cho `asia-portal.conf`. Đây là cấu hình public chỉ nghe cổng 443, không còn giới hạn IP LAN: nhân viên ngoài công ty có thể truy cập bằng HTTPS. Firewall công ty chịu trách nhiệm chỉ cho IP Việt Nam tới cổng 443; phải chặn cả những đường truy cập vòng qua firewall đó. Sửa `server_name` và đường dẫn chứng chỉ cho đúng máy thật. Không chép đè cấu hình đang chạy nếu server đã có các tùy chỉnh riêng chưa được đối chiếu. Cần nginx 1.25.1 trở lên cho `http2 on;` (`nginx -v`); bản cũ hơn thì dùng `listen 443 ssl http2;`.
   ```bash
   sudo cp deploy/nginx/asia-portal-https.conf /etc/nginx/sites-available/asia-portal
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. Đổi `backend/.env` sang địa chỉ https và bật cookie bảo mật, rồi khởi động lại backend:
   ```dotenv
   CORS_ALLOWED_ORIGINS=https://asiafnb.vn
   DOMAIN_FRONTEND=https://asiafnb.vn
   AUTH_COOKIE_SECURE=true
   ```
   ```bash
   sudo docker compose --env-file frontend/.env up -d --force-recreate backend
   ```
4. Cho phép HTTPS trên UFW theo đường truy cập thực tế. Nếu Ubuntu nhận trực tiếp IP Internet của khách qua DNAT, dùng `sudo ufw allow 443/tcp`, không giới hạn cổng web này vào subnet LAN. Nếu có reverse proxy phía trước thì giới hạn nguồn theo proxy thực tế. Giữ luật SSH riêng cho Mgmt/VPN được IT xác nhận; không mở SSH ra Internet. Đóng cổng 80 ở firewall công ty và UFW, đồng thời bỏ các site Nginx HTTP cũ/default đang được bật. Kiểm tra `sudo ufw status numbered` để xử lý cả luật cũ hoặc profile có chứa cổng 80; không xóa nhầm luật SSH. Chứng chỉ cần cấp/gia hạn bằng DNS-01 hoặc phương thức không phụ thuộc cổng 80 vì HTTP-01 không hoạt động khi cổng này bị chặn.
5. Kiểm tra HTTP/2 (phải in ra `2`):
   ```bash
   curl -sI --http2 https://asiafnb.vn -o /dev/null -w '%{http_version}\n'
   ```

Khi đã có HTTPS: hiện được thông báo ở góc màn hình (người dùng bật trong Cài đặt tài khoản), tính năng "Lấy vị trí hiện tại" khi đặt xe hoạt động, và HTTP/2 bỏ giới hạn 6 kết nối mỗi trang của trình duyệt.

Kiểm tra từ mạng 4G/5G hoặc mạng nhà tại Việt Nam sau khi triển khai: mở URL HTTPS, đăng nhập bằng tài khoản thử và tải dữ liệu. Khi chưa đăng nhập, API nội bộ vẫn phải từ chối; bỏ giới hạn LAN của Nginx không bỏ xác thực/phân quyền của ứng dụng. Nếu vẫn nhận 403, xem cấu hình Nginx thực tế bằng `sudo nginx -T` và log firewall/access/error để xác định tầng từ chối. IP mà Nginx nhìn thấy có thể thay đổi nếu firewall/proxy dùng SNAT. Thay file trong repo chưa thay đổi cấu hình trên Ubuntu; mọi sửa đổi trên server cần qua `sudo nginx -t` trước khi reload.

## 5. Cập nhật

```bash
git pull --ff-only
sudo docker compose --env-file frontend/.env up -d --build
sudo docker compose --env-file frontend/.env ps
```

Không dùng `reset --hard` để xử lý thay đổi local. Thay backend `.env` cần recreate container (`docker compose up -d`), không chỉ restart. Nếu IP LAN đổi, sửa origin backend và `server_name` Nginx, validate/reload Nginx. Backup Atlas và lên kế hoạch rollback trước khi cập nhật production.
