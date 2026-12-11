# Image du service offer. À construire depuis la racine du dépôt :
#   docker build -f apps/offer/Dockerfile .
# Même modèle que le job-runner : deux étapes, utilisateur node, pnpm à la
# version du champ packageManager de package.json.

FROM docker.io/library/node:26.14.0-alpine3.25 AS build
RUN npm install --global --ignore-scripts pnpm@12.21.0
WORKDIR /repo

# Manifestes d'abord : la couche des dépendances reste en cache tant
# qu'ils ne changent pas.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY packages/ packages/
COPY apps/offer/package.json apps/offer/
# Aucun script d'installation n'est utile ici (husky, binaires optionnels).
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@posteit/offer..."

# contracts et utils sont compilés avant offer, qui importe leur dist/.
COPY apps/offer/ apps/offer/
RUN pnpm --filter "@posteit/offer..." build \
 && pnpm --filter @posteit/offer deploy --prod --legacy --ignore-scripts /out

FROM docker.io/library/node:26.14.0-alpine3.25
# npm ne sert qu'à construire : il est retiré de l'image d'exécution, avec
# les failles de ses dépendances (tar, vues par Trivy).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules/ node_modules/
COPY --from=build --chown=node:node /repo/apps/offer/dist/ dist/
# Ni root ni shell utile à l'exécution : l'utilisateur node de l'image officielle.
USER node
EXPOSE 50052
# Sonde de santé : healthcheck du service offer dans docker-compose.yml
# (podman ignore HEALTHCHECK dans une image au format OCI).
# Node reçoit directement SIGTERM : la connexion Mongo se ferme proprement.
CMD ["node", "dist/main.js"]
