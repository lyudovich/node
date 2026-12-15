FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY src ./src
COPY db/migrations ./db/migrations
COPY scripts/db.js ./scripts/db.js

ARG RENDER_GIT_COMMIT
ARG APP_COMMIT_SHA
RUN revision="${APP_COMMIT_SHA:-$RENDER_GIT_COMMIT}" && \
    printf '%s\n' "$revision" | grep -Eq '^[0-9a-f]{40}$' && \
    printf '%s\n' "$revision" > REVISION

ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000
USER node
EXPOSE 10000

HEALTHCHECK --interval=5s --timeout=4s --start-period=10s --retries=4 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then(r => { if (!r.ok) process.exitCode = 1 })"]
CMD ["node", "src/index.js", "--migrate"]
