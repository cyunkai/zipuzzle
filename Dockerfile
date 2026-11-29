# Stage 1: Build React + Vite frontend
FROM node:22-slim AS client-builder
WORKDIR /build/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Build Express + TypeScript backend (with better-sqlite3 native module)
FROM node:22-slim AS server-builder
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /build/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npm run build && npm prune --omit=dev

# Stage 3: Production runtime (single container serving static frontend + Express API)
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3001 \
    BASE_PATH="" \
    DB_PATH=/app/data/db/zipuzzle.db \
    STROKE_DATA_DIR=/app/data/zh-stroke-data/json

# Create writable DB directory
RUN mkdir -p /app/data/db

COPY --from=server-builder /build/server/package.json ./server/package.json
COPY --from=server-builder /build/server/node_modules ./server/node_modules
COPY --from=server-builder /build/server/dist ./server/dist
COPY --from=client-builder /build/client/dist ./client/dist

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "const bp=(process.env.BASE_PATH||'').replace(/\/+$/,''); fetch('http://127.0.0.1:'+(process.env.PORT||3001)+bp+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/dist/index.js"]
