# syntax=docker/dockerfile:1
# Build notification-service from the repository root
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /app

COPY gradlew build.gradle settings.gradle ./
COPY gradle ./gradle
RUN sed -i 's/\r$//' gradlew && chmod +x gradlew

COPY shared/build.gradle ./shared/
COPY shared/src/main ./shared/src/main

COPY notification-service/build.gradle ./notification-service/
COPY notification-service/src/main ./notification-service/src/main

RUN --mount=type=cache,id=hotel-gradle,target=/root/.gradle,sharing=locked \
    ./gradlew :notification-service:bootJar --no-daemon

# Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache curl \
    && addgroup -S spring \
    && adduser -S spring -G spring

COPY --from=builder /app/notification-service/build/libs/*.jar app.jar

USER spring:spring
ENV SERVER_ADDRESS=0.0.0.0
ENV JAVA_TOOL_OPTIONS="-Xms128m -Xmx256m"
EXPOSE 8087

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8087/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]
