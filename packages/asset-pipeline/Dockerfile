# The asset pipeline HTTP service. Build from this folder:
#   docker build -t site-builder-asset-pipeline packages/asset-pipeline
#   docker run -p 8080:8080 -e PIPELINE_TOKEN=... -e ALLOWED_HOSTS=project.supabase.co site-builder-asset-pipeline
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production

# Every dependency is pinned in package.json. shortcut: transitive dependencies are not locked
# here (the repo's lockfile belongs to the whole workspace), pin them with a lockfile of their own
# when the image is deployed for real.
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY src ./src
COPY server ./server

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server/main.ts"]
