FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js jsconfig.json postcss.config.js tailwind.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3001 \
    SMARTHIRE_HOST=0.0.0.0 \
    SMARTHIRE_SERVE_FRONTEND=true

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY server ./server


USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3001/api/health').then(r => { if (!r.ok) process.exitCode = 1; }).catch(() => { process.exitCode = 1; })"]
CMD ["node", "server/index.js"]
