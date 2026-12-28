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

# Copy shared module
COPY shared/build.gradle ./shared/
COPY shared/src ./shared/src

# Copy API Gateway module
COPY api-gateway/build.gradle ./api-gateway/
COPY api-gateway/src ./api-gateway/src

# Build JAR
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew :api-gateway:bootJar --no-daemon

# ==============================
# Runtime Stage
# ==============================
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# Install curl
RUN apk add --no-cache curl

# Create non-root user
RUN addgroup -S spring && adduser -S spring -G spring

# Copy built artifact
COPY --from=builder /app/api-gateway/build/libs/*.jar app.jar

USER spring:spring

EXPOSE 8080

ENV SERVER_ADDRESS=0.0.0.0
ENV JAVA_TOOL_OPTIONS="-Xms128m -Xmx256m"

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]