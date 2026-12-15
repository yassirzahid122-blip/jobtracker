# ---------- Build stage ----------
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app

COPY .mvn .mvn
COPY mvnw pom.xml ./
# mvnw may have Windows line endings
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -q dependency:go-offline

COPY src src
RUN ./mvnw -q package -DskipTests

# ---------- Run stage ----------
FROM eclipse-temurin:21-jre
WORKDIR /app

RUN useradd --system --no-create-home jobtracker
COPY --from=build /app/target/*.jar app.jar
USER jobtracker

EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
