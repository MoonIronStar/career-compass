# 单进程部署：API + 前台静态文件 + SQLite（挂载 /app/var 持久化）。未在本沙箱构建验证（无 Docker）。
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json tsconfig*.json ./
COPY packages ./packages
COPY apps ./apps
COPY scripts ./scripts
COPY data ./data
RUN npm ci && npm run data:build && npm run build:web
ENV NODE_ENV=production PORT=8787 DB_PATH=/app/var/cc.db
VOLUME /app/var
EXPOSE 8787
HEALTHCHECK CMD node -e "fetch('http://localhost:8787/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "start"]
