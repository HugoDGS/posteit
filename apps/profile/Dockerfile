# Image du service profile. À construire depuis la racine du dépôt :
#   docker build -f apps/profile/Dockerfile .
# Même modèle qu'identity : deux étapes, utilisateur node, pnpm à la version
# du champ packageManager de package.json.

FROM docker.io/library/node:26.14.0-alpine3.25 AS build
RUN npm install --global --ignore-scripts pnpm@12.21.0
WORKDIR /repo

# Manifestes d'abord : la couche des dépendances reste en cache tant
# qu'ils ne changent pas.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY packages/ packages/
COPY apps/profile/package.json apps/profile/
# Aucun script d'installation n'est utile ici (husky, binaires optionnels).
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@posteit/profile..."

# contracts et utils sont compilés avant profile, qui importe leur dist/.
COPY apps/profile/ apps/profile/
RUN pnpm --filter "@posteit/profile..." build \
 && pnpm --filter @posteit/profile deploy --prod --legacy --ignore-scripts /out

FROM docker.io/library/node:26.14.0-alpine3.25
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules/ node_modules/
COPY --from=build --chown=node:node /repo/apps/profile/dist/ dist/
# La table des communes, lue au démarrage depuis dist/../data (#92).
COPY --from=build --chown=node:node /repo/apps/profile/data/communes.csv data/
USER node
EXPOSE 50054
# Sonde de santé : healthcheck du service profile dans docker-compose.yml.
CMD ["node", "dist/main.js"]
