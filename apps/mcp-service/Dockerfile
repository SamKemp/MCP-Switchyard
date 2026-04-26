FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/manager/package.json apps/manager/package.json
COPY apps/mcp-service/package.json apps/mcp-service/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json

RUN npm ci

COPY . .

ENV MCP_PORT=4100

EXPOSE 4100

CMD ["npm", "run", "start:mcp"]