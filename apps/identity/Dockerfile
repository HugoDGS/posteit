# Image du service identity. À construire depuis la racine du dépôt :
#   docker build -f apps/identity/Dockerfile .
# Même modèle que le job-runner : deux étapes, utilisateur node, pnpm à la
# version du champ packageManager de package.json.

FROM docker.io/library/node:26.14.0-alpine3.25 AS build
RUN npm install --global --ignore-scripts pnpm@12.21.0
WORKDIR /repo

# Manifestes d'abord : la couche des dépendances reste en cache tant
# qu'ils ne changent pas.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY packages/ packages/
COPY apps/identity/package.json apps/identity/
# Aucun script d'installation n'est utile ici (husky, binaires optionnels).
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@posteit/identity..."

# contracts et utils sont compilés avant identity, qui importe leur dist/.
COPY apps/identity/ apps/identity/
RUN pnpm --filter "@posteit/identity..." build \
 && pnpm --filter @posteit/identity deploy --prod --legacy --ignore-scripts /out

FROM docker.io/library/node:26.14.0-alpine3.25
# npm ne sert qu'à construire : il est retiré de l'image d'exécution, avec
# les failles de ses dépendances (tar, vues par Trivy).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules/ node_modules/
COPY --from=build --chown=node:node /repo/apps/identity/dist/ dist/
# Ni root ni shell utile à l'exécution : l'utilisateur node de l'image officielle.
USER node
EXPOSE 50051
# Sonde de santé : healthcheck du service identity dans docker-compose.yml
# (podman ignore HEALTHCHECK dans une image au format OCI).
# Node reçoit directement SIGTERM : la connexion Mongo se ferme proprement.
CMD ["node", "dist/main.js"]
