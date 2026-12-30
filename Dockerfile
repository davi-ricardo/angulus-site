FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production DADOS=/app/dados PORT=3000 HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY public ./public
COPY migrations ./migrations
COPY scripts ./scripts
RUN mkdir -p /app/dados && chown node:node /app/dados
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/saude || exit 1
CMD ["node", "src/servidor.js"]
