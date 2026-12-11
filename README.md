# Poste-it

**La plateforme d'offres d'emploi et de stages qui lit votre CV et explique chaque score.**

Le candidat dépose son CV. Poste-it en extrait les compétences et lui propose les offres classées par correspondance, avec la raison de chaque score : « 4 compétences obligatoires sur 5, télétravail compatible ». Le recruteur publie une offre, reçoit en direct les meilleurs profils et suit chaque candidature jusqu'à l'embauche.

> Projet de groupe du module WebService, Master 2 Expert en développement web, Ynov.
> En développement : la première version de démonstration est prévue au jalon `v0.1`.

## Fonctionnement

**Côté candidat**

1. Il dépose son CV en PDF.
2. Ses compétences apparaissent quelques secondes plus tard. Il les valide ou les corrige.
3. Il reçoit les offres qui lui correspondent, classées et expliquées, puis il postule.
4. Il suit chaque candidature : envoyée, vue, entretien, offre, refusée.

**Côté recruteur**

1. Il publie une offre avec ses compétences obligatoires et souhaitées.
2. L'offre est comparée à tous les profils. Le calcul est réparti sur plusieurs instances.
3. Il reçoit le classement des candidats et fait avancer leurs candidatures.

## Architecture

```mermaid
flowchart TB
    front["Front · React, Vite"]
    gateway["API Gateway · NestJS<br/>REST · Swagger · JWT · rôles · limitation du débit"]

    subgraph services["Micro-services gRPC"]
        identity["identity<br/>comptes, entreprises, rôles, jetons"]
        offer["offer<br/>offres, Markdown nettoyé"]
        profile["profile<br/>profils, communes, CV"]
        application["application<br/>candidatures"]:::prevu
        matching["matching<br/>scores, alertes"]:::prevu
    end

    subgraph bases["Une base MongoDB par service"]
        identitydb[("identity")]
        offerdb[("offer")]
        profiledb[("profile<br/>+ GridFS : les CV")]
        applicationdb[("application")]:::prevu
        matchingdb[("matching")]:::prevu
    end

    redis[("Redis<br/>queues BullMQ")]
    runner["Job-runner · BullMQ<br/>sans base, instances choisies par queue"]
    smtp["SMTP<br/>Mailpit en dev"]

    front -- "REST" --> gateway
    gateway -. "SSE : notifications" .-> front
    gateway -- "gRPC" --> identity & offer & profile
    gateway -. "gRPC" .-> application & matching
    identity --> identitydb
    offer --> offerdb
    profile --> profiledb
    application -.-> applicationdb
    matching -.-> matchingdb
    profile -- "cv-parsing" --> redis
    redis -- "queues" --> runner
    runner -. "gRPC" .-> profile & offer & matching
    runner -. "mails" .-> smtp
    gateway -. "compteurs partagés, pub/sub" .-> redis

    classDef prevu stroke-dasharray: 5 5
```

Traits pleins : en place. Pointillés : prévu, avec le matching (`v0.2`) et les candidatures et notifications (`v0.3`).

- **Le front ne parle qu'à la gateway**, seul point d'entrée de l'API, documenté en Swagger. Elle vérifie le jeton et le rôle, puis appelle les services en gRPC.
- **Chaque service possède sa base** MongoDB. Aucun service ne lit la base d'un autre : le job-runner lui-même passe par leurs RPC.
- **Les contrats gRPC sont versionnés** dans `packages/contracts`. La CI refuse un changement cassant et un code généré qui n'est pas à jour.
- **Le travail lent passe par des queues** : analyse des CV (`cv-parsing`, déjà alimentée par profile), matching, notifications, maintenance (passer en `EXPIRED` les offres échues). Chaque instance du job-runner choisit ses queues par variable d'environnement.
- **Le score est déterministe.** Une fonction pure le calcule : il est testable, explicable, et un texte caché dans un CV ne peut pas le modifier.

## Stack

| Couche          | Technologies                                              |
| --------------- | --------------------------------------------------------- |
| Front           | React, Vite, TypeScript                                   |
| API et services | NestJS, gRPC, TypeScript strict                           |
| Jobs            | BullMQ                                                    |
| Données         | MongoDB (une base par service), GridFS pour les CV, Redis |
| Qualité         | ESLint (config flat), Prettier, Vitest, Testing Library   |
| Livraison       | pnpm workspaces, Docker Compose, GitHub Actions           |

## Structure

```text
apps/
  front/          interface candidats et recruteurs
  gateway/        API REST, authentification, contrôle d'accès
  identity/       comptes, entreprises, rôles
  offer/          offres et recherche
  application/    candidatures et pipeline de recrutement
  profile/        profils et CV
  matching/       scores, classements, alertes
  job-runner/     exécution des tâches asynchrones
packages/
  contracts/      contrats gRPC partagés et code généré
  utils/          démarrage gRPC, erreurs gRPC vers HTTP, journaux
  eslint/         configurations ESLint partagées
  tsconfig/       configurations TypeScript partagées
docs/             documentation technique
```

## Démarrage

Prérequis : Node.js 24 ou plus, pnpm, Docker (ou Podman) avec Compose.

```sh
pnpm install
cp .env.example .env
pnpm keys:jwt          # paire de clés des jetons, dans .secrets/
pnpm apps              # bases, Redis, Mailpit et services, construits
pnpm --filter @posteit/front dev
```

L'API répond sur http://127.0.0.1:3000 (Swagger sur `/docs`), le front sur http://127.0.0.1:5173. `pnpm infra` ne lance que les bases, Redis et Mailpit, pour développer un service hors conteneur ; `pnpm infra:reset` efface tout, données comprises.

## Contribuer

Le guide [CONTRIBUTING.md](CONTRIBUTING.md) décrit les branches, les commits, les pull requests et ce qu'on attend d'une story terminée. Pour signaler une faille, lisez [SECURITY.md](SECURITY.md).
