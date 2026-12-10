# Sprint 3, lot A : identity, gateway et limitation du débit

|               |                                                |
| ------------- | ---------------------------------------------- |
| Séance        | 8 décembre 2026, suite le 10 décembre          |
| Rôles         | Scrum Master, DevSecOps                        |
| Objectif      | identity et gateway, healthcheck du job-runner |
| Résultat      | atteint                                        |
| Points livrés | 10 sur 10 prévus                               |

## Ce qui est livré

| Issue | PR                                           | Points | Contenu                                                                                                                                 |
| ----- | -------------------------------------------- | -----: | --------------------------------------------------------------------------------------------------------------------------------------- |
| #46   | #48                                          |      1 | rapport du sprint 2 du lot A                                                                                                            |
| #14   | #50, #53, #55, #57, #76, #91, #95, #97       |      3 | identity : inscription, connexion avec un message unique, mots de passe en scrypt, jetons EdDSA, lecture des utilisateurs, image Docker |
| #15   | #96, #98, #101, #106, #107, #108, #109, #111 |      5 | gateway : routes d'authentification, guard JWT, guard de rôles en échec fermé, émetteur et audience partagés, image Docker              |
| #47   | #102                                         |      1 | job-runner : healthcheck du conteneur                                                                                                   |
| #114  | #115                                         |      – | CONTRIBUTING : qui relit, qui résout les fils, qui fusionne                                                                             |
| #112  | #113                                         |      – | `pnpm lint` construit d'abord les packages partagés                                                                                     |
| #124  | #125                                         |      – | limitation du débit sur la connexion et l'inscription : 429, `Retry-After`, seuils et `TRUST_PROXY` validés au démarrage                |

Mises à jour Dependabot fusionnées : #120 (mailpit) et #121 (globals, ts-proto). #121 a demandé de régénérer le code des contrats, deux fois : à l'ouverture, puis après l'arrivée d'`offer.proto` sur develop.

Commencé : l'entreprise du recruteur (#128, partie de #74). Le contrat est en relecture (#129) ; la gateway, identity et le jeton sont prêts en local.

## Ce qui ne l'est pas

Tout ce qui était prévu est sur develop.

## Faits marquants

**identity et gateway en une journée.** 19 PR fusionnées le 8 décembre, presque toutes sous 350 lignes (la plus grosse : +508, le socle d’identity), empilées : chacune relue et fusionnée pendant que la suivante attendait. Le délai médian d'une PR est de 27 minutes.

**Une relecture qui a trouvé un vrai trou.** Leyna a vu qu'une route marquée `@Public()` et `@Roles()` laissait passer tout le monde. Le guard échoue maintenant fermé : `@Roles` l'emporte, et un test le vérifie.

**Une règle d'équipe écrite après une erreur.** J'avais affirmé que l'auteur d'une PR résolvait les fils de relecture, alors que l'équipe avait décidé l'inverse. La règle est maintenant dans CONTRIBUTING (#115), avec la rotation des relecteurs.

**Mesurer avant de choisir.** Pour la limitation du débit, l'adresse vue par la gateway a été mesurée dans le compose : podman rootless la remplace par celle du conteneur. Les plafonds par IP y valent donc pour toute la plateforme ; ils sont relevés dans le compose, et la raison est écrite à côté.

## Indicateurs

| Mesure                                    |                                                           Valeur |
| ----------------------------------------- | ---------------------------------------------------------------: |
| PR fusionnées                             |                                          21 (et 2 de Dependabot) |
| Commits dans ces PR                       |                                                               33 |
| Délai moyen d'une PR (ouverture → fusion) | 29 min, hors #113 restée 2 jours sans relecture (médiane 27 min) |
| Coverage du lot                           |      lignes : gateway 98,1 %, identity 97,6 %, job-runner 97,7 % |

## Rétrospective

**À garder**

- Les PR empilées par brique : 19 PR fusionnées le 8 décembre sans casser develop.
- Les relectures qui cassent volontairement le code pour vérifier qu'un test échoue.

**À changer**

- Trois issues techniques livrées sans points (#112, #114, #124) : la vitesse du lot est sous-estimée.
- #113 a attendu sa relecture deux jours : une PR du lot A n’a qu’une relectrice possible (rotation C → A), et rien n’est prévu quand elle est indisponible.

**Action pour le prochain sprint**

- Estimer chaque issue avant de la commencer, issues techniques comprises.

## Sprint 4

- Entreprise du recruteur (#128) : fin des PR, puis l'entreprise dans le jeton et dans `/me`.
- Invitations des recruteurs par lien signé (#74).
