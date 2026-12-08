FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY database ./database
COPY documents ./documents
COPY scripts ./scripts
COPY src ./src

EXPOSE 3000

CMD ["node", "src/api/server.js"]