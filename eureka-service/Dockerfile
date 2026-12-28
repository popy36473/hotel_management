# ==============================
# Build Stage
# ==============================
FROM eclipse-temurin:21-jdk-alpine AS builder

WORKDIR /app

# Copy Gradle Wrapper & configuration
COPY gradlew build.gradle settings.gradle ./
COPY gradle ./gradle

# Fix Windows line endings
RUN sed -i 's/\r$//' gradlew && chmod +x gradlew

# Copy Eureka module
COPY eureka-service/build.gradle ./eureka-service/
COPY eureka-service/src ./eureka-service/src

# Build JAR with Gradle cache
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew :eureka-service:bootJar --no-daemon

# ==============================
# Runtime Stage
# ==============================
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# Install curl for healthcheck
RUN apk add --no-cache curl

# Security: Run as non-root user
RUN addgroup -S spring && adduser -S spring -G spring

# Copy built artifact
COPY --from=builder /app/eureka-service/build/libs/*.jar app.jar

USER spring:spring

EXPOSE 8761

ENV SERVER_ADDRESS=0.0.0.0
ENV JAVA_TOOL_OPTIONS="-Xms128m -Xmx256m"

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8761/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]