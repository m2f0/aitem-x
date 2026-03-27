FROM node:20-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY services/memory-api/package.json ./services/memory-api/
RUN npm ci --legacy-peer-deps && \
    cd services/memory-api && npm install

COPY tsconfig.json ./
COPY lib/ ./lib/
COPY services/memory-api/ ./services/memory-api/

ENV PORT=3002
EXPOSE 3002
CMD ["npx", "tsx", "services/memory-api/server.ts"]
