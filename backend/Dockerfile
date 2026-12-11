FROM node:22-alpine AS builder

WORKDIR /app

COPY backend/package.json ./
RUN npm install

COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build && cp -r src/db/migrations dist/db/migrations

FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production

COPY backend/package.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY packs ./packs

EXPOSE 4000

CMD ["node", "dist/index.js"]
