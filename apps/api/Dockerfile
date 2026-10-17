FROM node:22-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci

COPY apps/api ./apps/api
COPY apps/web ./apps/web
RUN VITE_API_URL=/api npm --workspace apps/web run build

ENV NODE_ENV=production
ENV AUTH_ENABLED=true
ENV HOST=0.0.0.0
ENV STORAGE_DIR=/tmp/roadsense
EXPOSE 3000
CMD ["npm", "--workspace", "apps/api", "start"]
