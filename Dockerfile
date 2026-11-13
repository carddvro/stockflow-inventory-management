# ---- StockFlow application image ----
FROM node:20-alpine

# Run as the unprivileged "node" user that the base image provides
WORKDIR /app

# Install production dependencies first so this layer is cached
COPY package*.json ./
RUN npm ci --omit=dev

# Copy application source
COPY src ./src
COPY db ./db
COPY public ./public

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

USER node
CMD ["node", "src/server.js"]
