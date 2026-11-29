# Dashboard: cancellation và KPI thông báo

## Nguyên nhân

- Socket connect gọi invalidateQueries toàn bộ, mặc định cancelRefetch=true. Với history đã được khôi phục từ localStorage và đang tải lại, TanStack Query hủy request đang chạy rồi bắt đầu lượt mới. Test QueryObserver tái hiện: trước vá 1 abort/2 lượt gọi; sau vá 0 abort/1 lượt gọi. Khoảng ~475 ms do người dùng quan sát phù hợp thời điểm socket handshake/connect, không phải timeout (Axios default hiện là 60 giây). Không có trace production để khẳng định riêng mốc thời gian này, nhưng đường hủy đã được tái hiện bằng test.
- Hook history còn gọi cancelQueries từ cleanup của một observer layout, có thể hủy query dùng chung khi remount. Đã bỏ cleanup này; logout vẫn hủy/xóa history tại QueryProvider, và React Query vẫn quản lý việc hủy khi observer cuối cùng biến mất.
- Interceptor/toast/retry trước đây coi cancellation không có HTTP response là lỗi mạng. Đã thêm nhận diện isCancel, ERR_CANCELED, AbortError và CanceledError tại các lớp này; giữ nguyên rejection cho caller, không toast/refresh/retry, xóa toast pending của request bị hủy.
- KPI từng lấy counts.total từ danh sách cảnh báo dựng bằng 20 items trang đầu. Đây không phải tổng số chưa xử lý.

## Hành vi sau vá

- Reconcile socket bỏ qua history (history giữ lifecycle 5 phút), query khác dùng cancelRefetch=false để dùng chung lượt tải đang chạy.
- History giữ bucketMinutes=15 và AbortSignal. Timeout riêng tăng từ default 60 giây lên 90 giây để chờ Azure cold-start; không giảm xuống 25–30 giây vì thấp hơn cấu hình hiện tại.
- Contract notification.controller: pagination.total là mọi thông báo, meta.unread_count là chưa đọc. KPI “Cảnh báo chờ xử lý” dùng unreadCount, tổng mọi thông báo giữ tại totalCount. Ví dụ items.length=20, pagination.total=206, unread_count=31: KPI hiển thị 31, không phải 20 hoặc tổng 206 đã gồm các mục đã đọc.
- Không thêm request notifications/trang 2–3 cho KPI; dùng metadata của trang đầu đang tải.

## Xác minh

Test bao phủ các dạng cancellation ở toast/interceptor/retry, không refresh token, hủy toast pending; tái hiện request history có snapshot bị connect hủy; hồi quy không hủy query đang chạy; timeout riêng/signal/bucket 15 phút; KPI dùng 31 chưa đọc và giữ tổng 206 khi chỉ có 20 items.

Chỉ sửa frontend, không sửa Backend và chưa deploy lên production.
