# Java Interview Prep: Next.js server + JDK 21 for compiling, running and tracing Java.

# ---- build the Next.js app
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The question data is committed (generated/, src/data, vendor/), so no sibling folders are needed.
RUN npm run build

# ---- runtime: a JDK plus the Node binary
FROM eclipse-temurin:21-jdk-jammy
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=10000 \
    NEXT_TELEMETRY_DISABLED=1 \
    JAVA_SOLUTIONS_DIR=/app/vendor/java-solutions \
    # Small, fast-starting JVMs for a 512 MB / shared-CPU host. Raise these on a bigger plan.
    JAVA_TOOL_OPTIONS="-XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:MaxRAMPercentage=35" \
    JAVA_RUN_HEAP=192m \
    MAX_JAVA_JOBS=1

COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY generated ./generated
COPY src/data ./src/data
COPY java-runner ./java-runner
COPY vendor ./vendor

# Compile the test runner and tracer once, at build time.
RUN javac -encoding UTF-8 -nowarn -d .cache/shim $(find java-runner -name '*.java') \
 && useradd --create-home --uid 10001 app \
 && mkdir -p data .cache/traces \
 && chown -R app:app data .cache

USER app
EXPOSE 10000
CMD ["node", "server.js"]
