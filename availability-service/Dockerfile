# syntax=docker/dockerfile:1
# Build availability-service from the repository root
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /app

COPY gradlew build.gradle settings.gradle ./
COPY gradle ./gradle
RUN sed -i 's/\r$//' gradlew && chmod +x gradlew

COPY shared/build.gradle ./shared/
COPY shared/src/main ./shared/src/main

COPY availability-service/build.gradle ./availability-service/
COPY availability-service/src/main ./availability-service/src/main

RUN --mount=type=cache,id=hotel-gradle,target=/root/.gradle,sharing=locked \
    ./gradlew :availability-service:bootJar --no-daemon

# Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache curl \
    && addgroup -S spring \
    && adduser -S spring -G spring

COPY --from=builder /app/availability-service/build/libs/*.jar app.jar

USER spring:spring
ENV SERVER_ADDRESS=0.0.0.0
ENV JAVA_TOOL_OPTIONS="-Xms128m -Xmx256m"
EXPOSE 8084

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8084/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]
