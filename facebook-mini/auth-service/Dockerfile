FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# Tạo user thường để chạy app (Bảo mật container)
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

# Copy file jar đã build sẵn từ thư mục target
COPY target/*.jar app.jar

# Cấu hình tối ưu bộ nhớ cho Java trong Container
ENV JAVA_OPTS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
