FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/manager/package.json apps/manager/package.json
COPY apps/mcp-service/package.json apps/mcp-service/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json

RUN npm ci

COPY . .

RUN npm run build -w @mcp-switchyard/web

ENV MANAGER_PORT=3000
ENV STATIC_DIR=/app/apps/web/dist

EXPOSE 3000

CMD ["npm", "run", "start:manager"]