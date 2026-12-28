# Build from this folder: docker build -t afterglow .
FROM node:22-alpine AS web
WORKDIR /src/app
COPY app/package*.json ./
RUN npm ci --ignore-scripts
COPY app/build.mjs ./
COPY game ../game
RUN node build.mjs

FROM node:22-alpine AS deps
WORKDIR /srv
COPY server/package*.json ./
RUN npm ci --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /srv
COPY --from=deps /srv/node_modules node_modules
COPY server/package.json ./
COPY server/src src
COPY --from=web /src/server/public public
USER node
EXPOSE 2567 9100
CMD ["node", "src/index.js"]
