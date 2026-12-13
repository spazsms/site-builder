# The asset pipeline HTTP service. Build from this folder:
#   docker build -t site-builder-asset-pipeline packages/asset-pipeline
#   docker run --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges -p 8080:8080 -e PIPELINE_TOKEN=... -e ALLOWED_HOSTS=project.supabase.co site-builder-asset-pipeline
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production

# The lockfile of this folder pins every dependency, direct and transitive. When package.json
# changes, refresh it: copy package.json to an empty folder, run `npm install --package-lock-only`
# there and copy package-lock.json back (the repo's own lockfile belongs to the whole workspace).
# `npm ci` fails when the two disagree.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY src ./src
COPY server ./server

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server/main.ts"]
