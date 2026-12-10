# Image du job-runner. À construire depuis la racine du dépôt :
#   docker build -f apps/job-runner/Dockerfile .
# Node 26 n'embarque plus corepack : pnpm est installé à la version du
# champ packageManager de package.json.

FROM docker.io/library/node:26.14.0-alpine3.25 AS build
RUN npm install --global --ignore-scripts pnpm@12.21.0
WORKDIR /repo

# Manifestes d'abord : la couche des dépendances reste en cache tant
# qu'ils ne changent pas.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY packages/ packages/
COPY apps/job-runner/package.json apps/job-runner/
# Aucun script d'installation n'est utile ici (husky, binaires optionnels).
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@posteit/job-runner..."

COPY apps/job-runner/ apps/job-runner/
RUN pnpm --filter @posteit/job-runner build \
 && pnpm --filter @posteit/job-runner deploy --prod --legacy --ignore-scripts /out

FROM docker.io/library/node:26.14.0-alpine3.25
# npm ne sert qu'à construire : il est retiré de l'image d'exécution, avec
# les failles de ses dépendances (tar, vues par Trivy).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules/ node_modules/
COPY --from=build --chown=node:node /repo/apps/job-runner/dist/ dist/
# Ni root ni shell utile à l'exécution : l'utilisateur node de l'image officielle.
USER node
# Node reçoit directement SIGTERM : l'arrêt propre des workers en dépend.
CMD ["node", "dist/main.js"]
