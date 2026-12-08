# Sprint 2, lot A : infrastructure, job-runner et socles

|               |                                                                       |
| ------------- | --------------------------------------------------------------------- |
| Séance        | 7 décembre 2026                                                       |
| Rôles         | Scrum Master, DevSecOps                                               |
| Objectif      | infrastructure, job-runner, identity et gateway                       |
| Résultat      | partiellement atteint : identity et gateway commencées, pas terminées |
| Points livrés | 14 sur 22 prévus                                                      |

## Ce qui est livré

| Issue | PR            | Points | Contenu                                                                                                    |
| ----- | ------------- | -----: | ---------------------------------------------------------------------------------------------------------- |
| #19   | #20           |      1 | audit de la CI débloqué : override de `cross-spawn`, vulnérable et tiré par ESLint                         |
| #13   | #21           |      5 | docker-compose : une base Mongo par service, Redis pour BullMQ, Mailpit, ports sur 127.0.0.1, healthchecks |
| #16   | #26, #29, #30 |      3 | job-runner : queues choisies par `JOB_QUEUES`, arrêt propre, tests d'intégration sur Redis, image Docker   |
| #33   | #34           |      1 | alerte Dependabot sur `minimatch` corrigée par un override ciblé                                           |
| #36   | #37           |      2 | CI des contrats gRPC : `buf lint`, `buf breaking`, code généré à jour, packages construits avant les tests |
| #27   | #42           |      2 | couverture des tests : tableau par projet dans chaque run, rapport complet en artefact                     |

Commencé, sans points comptés : le socle de la gateway (#32, partie de #15) et le contrat gRPC d'identity (#35, partie de #14).
Les mises à jour Dependabot #22, #23 et #24 ont été testées en local puis fusionnées.

## Ce qui ne l'est pas

| Prévu                                                      | Raison                                                                      | Reporté à |
| ---------------------------------------------------------- | --------------------------------------------------------------------------- | --------- |
| #14 identity : inscription, connexion (3 pts)              | le contrat devait être validé avant le code, et il l'a été en fin de séance | sprint 3  |
| #15 gateway : routes d'authentification, guard JWT (5 pts) | dépend d'identity et du package `utils` du lot C, livré au sprint 3 (#51)   | sprint 3  |

## Faits marquants

**Une CI bloquée en début de séance.** L'audit des dépendances échouait sur toutes les PR à cause d'une faille critique dans `cross-spawn`, tiré par ESLint. L'override pnpm (#20) a été la première fusion de la séance, avant toute autre PR.

**La règle des 7 jours.** L'équipe a adopté la règle de Leyna : aucune dépendance publiée depuis moins de 7 jours. Trois versions de la PR #26 ne la respectaient pas (bullmq, `@swc/core`, ioredis) et ont été remplacées avant la relecture.

**Une dépendance refusée.** `@scarf/scarf`, tiré par `swagger-ui-dist`, envoie des statistiques à un tiers pendant l'installation. Son script d'installation est bloqué dans `pnpm-workspace.yaml`.

**Une relecture qui a trouvé un vrai problème.** Leyna a vu que la directive CSP `upgrade-insecure-requests` de helmet rendait Swagger inutilisable en HTTP. Le correctif est arrivé avec un test qui échoue si l'option est retirée.

**Des PR qui se croisent.** Plusieurs PR touchaient `pnpm-workspace.yaml` et les `exports` des contrats. L'ordre de fusion a été annoncé à l'avance, et celle qui fusionnait en second mettait sa branche à jour.

## Indicateurs

| Mesure                                    |                                 Valeur |
| ----------------------------------------- | -------------------------------------: |
| PR fusionnées                             |                10 (et 3 de Dependabot) |
| Commits sur `develop`, hors merges        |     38, dont 3 préparés le 20 novembre |
| Délai moyen d'une PR (ouverture → fusion) |                                 29 min |
| Coverage du lot                           | 100 % des lignes (gateway, job-runner) |

## Rétrospective

**À garder**

- Une PR par brique : le job-runner est passé en trois PR de moins de 400 lignes, chacune relue en moins de 40 minutes.
- Les relectures qui rejouent les tests en local et vérifient qu'un test échoue quand on casse le code.

**À changer**

- 22 points prévus pour 14 livrés : identity et gateway dépendaient de travaux pas encore faits (contrat, `utils`).
- La proposition du lot A pour la structure des contrats gRPC et `identity.proto` n'avait été testée qu'en surface. Compiler et exécuter avant de proposer.

**Action pour le prochain sprint**

- Ne prévoir que des tâches dont les dépendances sont fusionnées ou prévues dans le même sprint, et au plus les points livrés au sprint précédent.

## Sprint 3

- identity (#14) : inscription, connexion, JWT EdDSA, lecture des utilisateurs, image Docker.
- gateway (#15) : routes d'authentification, guard JWT et guard de rôles, image Docker.
- Healthcheck du job-runner, seul conteneur qui n'en a pas.
