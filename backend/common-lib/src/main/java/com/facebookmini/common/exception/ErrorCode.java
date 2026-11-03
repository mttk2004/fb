package com.facebookmini.common.exception;


import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public enum ErrorCode {

    // ==========================================
    // 0. COMMON & GATEWAY ERRORS (1000 - 1099)
    // ==========================================
    UNCATEGORIZED_EXCEPTION(1001, "Đã có lỗi hệ thống xảy ra", HttpStatus.INTERNAL_SERVER_ERROR),
    INVALID_REQUEST_BODY(1002, "Dữ liệu yêu cầu không hợp lệ hoặc sai định dạng", HttpStatus.BAD_REQUEST),
    UNAUTHORIZED(1003, "Yêu cầu chưa được xác thực", HttpStatus.UNAUTHORIZED),
    FORBIDDEN(1004, "Bạn không có quyền thực hiện hành động này", HttpStatus.FORBIDDEN),
    TOO_MANY_REQUESTS(1005, "Bạn thao tác quá nhanh, vui lòng thử lại sau", HttpStatus.TOO_MANY_REQUESTS),
    SERVICE_UNAVAILABLE(1006, "Dịch vụ tạm thời không khả dụng, vui lòng thử lại sau", HttpStatus.SERVICE_UNAVAILABLE),
    ACCESS_DENIED_DIRECT_CALL(1007, "Từ chối truy cập: Yêu cầu bắt buộc phải đi qua API Gateway", HttpStatus.FORBIDDEN),

    // ==========================================
    // 1. AUTH SERVICE (1100 - 1199)
    // ==========================================
    USERNAME_ALREADY_EXISTS(1101, "Tên đăng nhập đã tồn tại trong hệ thống", HttpStatus.CONFLICT),
    EMAIL_ALREADY_EXISTS(1102, "Email đã tồn tại trong hệ thống", HttpStatus.CONFLICT),
    INVALID_CREDENTIALS(1103, "Sai tên đăng nhập hoặc mật khẩu", HttpStatus.UNAUTHORIZED),
    ACCOUNT_LOCKED(1104, "Tài khoản của bạn đã bị khóa do vi phạm chính sách", HttpStatus.FORBIDDEN),
    TOKEN_EXPIRED(1105, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại", HttpStatus.UNAUTHORIZED),
    INVALID_TOKEN(1106, "Token xác thực không hợp lệ", HttpStatus.UNAUTHORIZED),
    REFRESH_TOKEN_EXPIRED(1107, "Refresh token đã hết hạn, vui lòng đăng nhập lại", HttpStatus.UNAUTHORIZED),
    ACCOUNT_NOT_VERIFIED(1108, "Tài khoản chưa được kích hoạt qua email", HttpStatus.FORBIDDEN),
    INVALID_OTP(1109, "Mã OTP khôi phục mật khẩu không chính xác hoặc đã hết hạn", HttpStatus.BAD_REQUEST),
    OTP_COOLDOWN(1110, "Vui lòng chờ 1 phút trước khi yêu cầu mã OTP mới", HttpStatus.TOO_MANY_REQUESTS),
    NEW_PASSWORD_SAME_AS_OLD(1111, "Mật khẩu mới không được trùng với mật khẩu cũ", HttpStatus.BAD_REQUEST),
    OTP_ATTEMPTS_EXCEEDED(1112, "Bạn đã nhập sai mã OTP quá số lần cho phép (tối đa 5 lần). Vui lòng yêu cầu mã mới", HttpStatus.TOO_MANY_REQUESTS),
    ACCOUNT_ALREADY_VERIFIED(1113, "Tài khoản đã được kích hoạt trước đó", HttpStatus.BAD_REQUEST),
    INVALID_VERIFY_OTP(1114, "Mã OTP kích hoạt tài khoản không chính xác hoặc đã hết hạn", HttpStatus.BAD_REQUEST),
    GOOGLE_AUTH_FAILED(1115, "Xác thực tài khoản Google thất bại hoặc token không hợp lệ", HttpStatus.UNAUTHORIZED),
    OAUTH_ACCOUNT_CANNOT_CHANGE_PASSWORD(1116, "Tài khoản đăng nhập bằng Google không sử dụng mật khẩu cục bộ", HttpStatus.BAD_REQUEST),

    // ==========================================
    // 2. USER & PROFILE SERVICE (1200 - 1299)
    // ==========================================
    USER_NOT_FOUND(1201, "Không tìm thấy hồ sơ người dùng", HttpStatus.NOT_FOUND),
    PROFILE_UPDATE_FAILED(1202, "Cập nhật thông tin cá nhân thất bại", HttpStatus.BAD_REQUEST),
    INVALID_DOB(1203, "Ngày sinh không hợp lệ (người dùng phải từ 13 tuổi trở lên)", HttpStatus.BAD_REQUEST),
    TARGET_USER_BLOCKED(1204, "Người dùng này hiện không khả dụng", HttpStatus.FORBIDDEN),
    ALREADY_VERIFIED(1205, "Tài khoản của bạn đã sở hữu huy hiệu tích xanh", HttpStatus.BAD_REQUEST),
    PAYMENT_FAILED(1206, "Giao dịch thanh toán không thành công hoặc chữ ký không hợp lệ", HttpStatus.BAD_REQUEST),
    MOCK_PAYMENT_DISABLED(1207, "Tính năng thanh toán thử nghiệm (Mock) hiện đang bị vô hiệu hóa", HttpStatus.FORBIDDEN),

    // ==========================================
    // 3. FRIENDSHIP SERVICE (1300 - 1399)
    // ==========================================
    SELF_FRIEND_REQUEST(1301, "Không thể gửi lời mời kết bạn cho chính mình", HttpStatus.BAD_REQUEST),
    FRIEND_REQUEST_ALREADY_SENT(1302, "Lời mời kết bạn đã tồn tại và đang chờ phản hồi", HttpStatus.CONFLICT),
    ALREADY_FRIENDS(1303, "Hai người dùng đã là bạn bè", HttpStatus.CONFLICT),
    FRIEND_REQUEST_NOT_FOUND(1304, "Không tìm thấy lời mời kết bạn", HttpStatus.NOT_FOUND),
    USER_IS_BLOCKED(1305, "Không thể kết bạn do một trong hai người đã chặn người kia", HttpStatus.FORBIDDEN),
    FRIEND_LIMIT_EXCEEDED(1306, "Đã đạt giới hạn số lượng bạn bè tối đa (5,000)", HttpStatus.BAD_REQUEST),
    FRIEND_REQUEST_COOLDOWN(1307, "Bạn cần đợi 24 giờ kể từ khi bị từ chối để có thể gửi lại lời mời",
            HttpStatus.BAD_REQUEST),
    NOT_FRIENDS(1308, "Hai người dùng không là bạn bè", HttpStatus.CONFLICT),
    CANNOT_BLOCK_SELF(1309, "Không thể tự chặn chính mình", HttpStatus.BAD_REQUEST),
    USER_NOT_BLOCKED(1310, "Người dùng này hiện không bị chặn", HttpStatus.BAD_REQUEST),

    // ==========================================
    // 4. POST & WALL SERVICE (1400 - 1499)
    // ==========================================
    POST_NOT_FOUND(1401, "Bài viết không tồn tại hoặc đã bị xóa", HttpStatus.NOT_FOUND),
    POST_CONTENT_EMPTY(1402, "Nội dung bài viết không được để trống", HttpStatus.BAD_REQUEST),
    POST_ACCESS_DENIED(1403, "Bạn không có quyền xem hoặc chỉnh sửa bài viết này", HttpStatus.FORBIDDEN),
    POST_MEDIA_LIMIT_EXCEEDED(1404, "Số lượng ảnh hoặc video đính kèm vượt quá giới hạn cho phép", HttpStatus.BAD_REQUEST),
    WALL_POST_NOT_ALLOWED(1405, "Người dùng này đã tắt tính năng đăng bài lên trang cá nhân", HttpStatus.FORBIDDEN),

    // ==========================================
    // 5. INTERACTION SERVICE (1500 - 1599)
    // ==========================================
    COMMENT_NOT_FOUND(1503, "Bình luận không tồn tại hoặc đã bị xóa", HttpStatus.NOT_FOUND),
    COMMENT_DEPTH_EXCEEDED(1504, "Bình luận đã vượt quá cấp độ lồng nhau tối đa", HttpStatus.BAD_REQUEST),
    COMMENT_BLOCKED_BY_AUTHOR(1505, "Chủ bài viết đã tắt tính năng bình luận", HttpStatus.FORBIDDEN),

    // ==========================================
    // 6. FEED SERVICE (1600 - 1699)
    // ==========================================
    FEED_GENERATE_FAILED(1601, "Không thể tổng hợp dữ liệu bản tin, vui lòng thử lại sau", HttpStatus.INTERNAL_SERVER_ERROR),
    FEED_CACHE_UNAVAILABLE(1602, "Bộ nhớ đệm Feed tạm thời không phản hồi", HttpStatus.SERVICE_UNAVAILABLE),

    // ==========================================
    // 7. MEDIA SERVICE (1700 - 1799)
    // ==========================================
    FILE_TOO_LARGE(1701, "Kích thước tập tin vượt quá giới hạn tối đa cho phép", HttpStatus.PAYLOAD_TOO_LARGE),
    INVALID_FILE_TYPE(1702, "Định dạng tập tin không được hỗ trợ (chỉ chấp nhận JPG, PNG, MP4)", HttpStatus.UNSUPPORTED_MEDIA_TYPE),
    PRESIGNED_URL_FAILED(1703, "Không thể khởi tạo đường dẫn tải lên tài nguyên", HttpStatus.INTERNAL_SERVER_ERROR),
    FILE_EMPTY(1704, "Tập tin không có nội dung", HttpStatus.BAD_REQUEST),
    TOO_MANY_FILES(1705, "Số lượng tập tin tải lên vượt quá giới hạn tối đa (tối đa 10 tệp)", HttpStatus.BAD_REQUEST),

    // ==========================================
    // 8. NOTIFICATION SERVICE (1800 - 1899)
    // ==========================================
    NOTIFICATION_NOT_FOUND(1801, "Không tìm thấy thông báo được yêu cầu", HttpStatus.NOT_FOUND),
    SSE_CONNECTION_FAILED(1802, "Không thể thiết lập kết nối thời gian thực (SSE)", HttpStatus.INTERNAL_SERVER_ERROR);

    private final int code;
    private final String message;
    private final HttpStatus httpStatus;

    ErrorCode(int code, String message, HttpStatus httpStatus) {
        this.code = code;
        this.message = message;
        this.httpStatus = httpStatus;
    }
}
