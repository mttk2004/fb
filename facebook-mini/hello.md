# Project: Facebook-Mini (Spring Boot Learning Journey)

Chào mừng bạn đến với kho lưu trữ của dự án **facebook-mini**! Đây là dự án thực hành cá nhân được xây dựng với mục tiêu học tập và làm chủ framework **Spring Boot** từ con số 0 theo phương pháp *Learning by Doing* (học qua thực hành).

---

## 🎯 1. Mục tiêu & Định hướng dự án

* **Đối tượng**: Dành cho người mới bắt đầu học lập trình Backend với Java & Spring Boot.
* **Lộ trình**: Xây dựng từng bước một hệ thống API mô phỏng các tính năng cốt lõi của mạng xã hội (người dùng, bài viết, tương tác, v.v.) dựa trên lộ trình ngắn hạn được thiết kế bài bản.
* **Mục đích cốt lõi**:
    * Tiếp cận và nắm vững các khái niệm nền tảng trong Spring Boot (IoC, DI, Spring MVC, Spring Data JPA, Spring Security,...).
    * Hiểu và áp dụng các quy chuẩn lập trình (*Best Practices*), chuẩn thiết kế kiến trúc (*Clean Architecture / Layered Architecture*), các *Design Patterns* thông dụng.
    * Nhận diện và phòng tránh các "cạm bẫy" (*Anti-patterns / Common Pitfalls*) thường gặp trong phát triển phần mềm thực tế.
    * Tự tay xây dựng, vấp ngã và sửa lỗi để chuyển hóa kiến thức thành kỹ năng thực chiến.

> 💡 *Trạng thái hiện tại của mã nguồn có thể còn non nớt và đơn giản, nhưng đây là những viên gạch đầu tiên trên hành trình học hỏi nghiêm túc.*

---

## 🧭 2. Hướng dẫn & Nguyên tắc làm việc dành cho AI / Reviewer

Để tối đa hóa hiệu quả học tập, khi bạn (AI Assistant / Code Reviewer) đồng hành cùng tôi trong dự án này, vui lòng tuân thủ nghiêm ngặt các nguyên tắc sau:

### 🔍 2.1. Đóng góp ý kiến & Review chi tiết
* **Phạm vi nhận xét**: Hãy soi xét và góp ý toàn diện về:
    * Cách đặt tên (biến, hàm, class, package) theo chuẩn Java/Spring naming conventions.
    * Thiết kế RESTful API (HTTP methods, resource naming, status codes, response structure).
    * Cấu trúc tổ chức dự án (Package structure: Controller, Service, Repository, DTO, Entity, Mapper, Exception,...).
    * Tư duy viết clean code, xử lý ngoại lệ (*Global Exception Handling*), validation, logging.
    * Các Design Patterns và kiến trúc nên áp dụng thay vì cách viết sơ khai hiện tại.
    * Cách các kỹ sư chuyên nghiệp (Experts) trong doanh nghiệp thực tế đang triển khai.

### 🧠 2.2. Giải thích từ gốc rễ (First-Principles Thinking)
* **Tâm thế người học**: Hãy giải thích với giả định rằng **tôi chưa biết gì** về khái niệm đó. Tránh dùng thuật ngữ chuyên sâu mà không làm rõ định nghĩa.
* **So sánh đa chiều**: Luôn phân tích cặn kẽ:
    * *Vì sao nên làm cách A / cách B mà không nên làm cách C?*
    * *Ưu điểm, nhược điểm và ngữ cảnh áp dụng của từng cách là gì?*
* **Minh họa trực quan**: Luôn đi kèm ví dụ cụ thể, đối chiếu trước và sau (*Before vs. After*) để tôi dễ hình dung và ghi nhớ.

### 🚫 2.3. Nguyên tắc vàng về can thiệp mã nguồn (Crucial)
* **TUYỆT ĐỐI KHÔNG tự ý sửa trực tiếp code** trong source chính (`src/...`) trừ khi tôi có yêu cầu rõ ràng.
* Tôi muốn tự mình gõ từng dòng lệnh, tự tìm hiểu nguyên nhân lỗi và tự tay sửa chữa để trải nghiệm trọn vẹn quá trình debug và cải thiện kỹ năng.
* **Vị trí tạo file**: Nếu cần tạo tài liệu hướng dẫn, ghi chú review, hoặc code mẫu tham khảo, hãy lưu toàn bộ vào thư mục `review/`.

### 📝 2.4. Quy chuẩn Git Commit
* Khi tôi yêu cầu bạn viết hoặc thực hiện commit, hãy sử dụng **tiếng Anh ngắn gọn, súc tích**, tuân thủ chuẩn **Conventional Commits** (ví dụ: `feat: ...`, `fix: ...`, `refactor: ...`, `docs: ...`, `chore: ...`).

---
