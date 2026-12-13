# Đối chiếu Swagger cho tư vấn và cơ sở tri thức

Nguồn: `src/types/api-schema.d.ts` trong frontend. Không chỉnh schema sinh tự động, không truy cập Backend.

| Method | Path | Kết quả |
| --- | --- | --- |
| GET | `/api/knowledge-base` | Query camelCase: issueType, approvalStatus, isActive, query, page, pageSize; type từ Swagger |
| POST | `/api/knowledge-base` | Body camelCase: issueType, problemTitle, problemDescription, keywords, diagnosis, solution, severity; type từ Swagger |
| GET | `/api/knowledge-base/{id}` | id dạng number; không body |
| PUT | `/api/knowledge-base/{id}` | Đúng path; Swagger chưa khai báo body |
| PATCH | `/api/knowledge-base/{id}/approve` | Không body |
| PATCH | `/api/knowledge-base/{id}/inactive` | Không body |
| POST | `/api/knowledge-base/match` | Request camelCase, response snake_case; cả hai type từ Swagger |
| GET | `/api/issues` | status, severity, sessionId, page, pageSize; type từ Swagger |
| GET | `/api/issues/{issueId}` | issueId dạng number; không body |
| GET | `/api/consultations` | status, page, pageSize; type từ Swagger |
| GET | `/api/consultations/{consultationId}` | consultationId dạng number; không body |
| GET | `/api/consultations/{consultationId}/treatments` | Service cũ; không render trong tổng quan Admin |

Các endpoint search, deactivate, match-knowledge và respond cũng có trong schema nhưng không được màn hình mới gọi.

## Sửa sau đối chiếu

- Không gửi NEED_MORE_INFO trong filter Consultation: Swagger GET chỉ cho PENDING, IN_PROGRESS, ANSWERED, CLOSED. Vẫn giữ nhãn tương thích khi hiển thị dữ liệu.
- Tách KnowledgeMatch khỏi Knowledge quản lý. Response match chỉ khai báo knowledge_id, issue_type, problem_title, solution, match_score; tất cả optional, kể cả data. Không dựng điểm 0 khi thiếu dữ liệu.
- Query Issue và Consultation dùng type sinh từ Swagger thay vì tự khai báo.

## Các phần chưa đủ hợp đồng để xác minh 100%

- GET Issue/Consultation/Treatment có content?: never: chưa có response DTO để đối chiếu tên và nullability. Giữ view model và parser tương thích snake_case/camelCase hiện có.
- Response Knowledge quản lý dùng Record<string, never> và pagination chưa có properties. Không thể xác minh các trường quản lý chỉ bằng schema.
- PUT Knowledge có requestBody?: never dù mô tả có cập nhật và lỗi payload. Giữ payload theo các trường POST để bảo toàn chức năng chỉnh sửa đã yêu cầu; KnowledgeUpdateInput là kiểu tương thích, không phải DTO PUT sinh từ Swagger.

Không tự sửa các phần thiếu trong schema hoặc tuyên bố chúng đã khớp 100%.
