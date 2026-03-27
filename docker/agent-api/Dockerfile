FROM node:20-slim

RUN apt-get update && \
    apt-get install -y git curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY services/agent-api/package.json ./services/agent-api/
RUN npm ci --legacy-peer-deps && \
    cd services/agent-api && npm install

COPY tsconfig.json ./
COPY lib/ ./lib/
COPY services/agent-api/ ./services/agent-api/

ENV PORT=3001
EXPOSE 3001
CMD ["npx", "tsx", "services/agent-api/server.ts"]
