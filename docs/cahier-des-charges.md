# Cahier des charges

Ce document fixe ce que Poste-it doit faire et dans quelles limites. Les user stories du board le
détaillent : en cas d'écart, la story la plus récente validée par le Product Owner fait foi, et ce
document est mis à jour dans la même pull request.

## 1. Contexte

Poste-it est une plateforme d'offres d'emploi et de stages. Le candidat dépose son CV en PDF ; la
plateforme en extrait les compétences et lui propose les offres classées par correspondance, avec
la raison de chaque score. Le recruteur publie ses offres, voit les meilleurs profils et suit chaque
candidature jusqu'à l'embauche.

Le projet est réalisé en groupe dans le module WebService du Master 2 Expert en développement web.
Il est évalué sur la branche `main`, à chaque jalon.

**Le problème visé.** Sur les plateformes existantes, le candidat ne sait pas pourquoi une offre lui
est proposée, et le recruteur trie à la main des candidatures peu pertinentes. Poste-it rend le
score explicable et le calcule de façon déterministe.

## 2. Utilisateurs et rôles

| Rôle             | Qui                                      | Ce qu'il attend                                                                    |
| ---------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Candidat         | étudiant ou salarié qui cherche un poste | des offres classées et expliquées, un suivi clair de ses candidatures              |
| Recruteur        | membre d'une entreprise qui recrute      | publier vite une offre, voir les meilleurs profils, faire avancer les candidatures |
| Admin entreprise | responsable du compte de l'entreprise    | gérer les recruteurs de son entreprise et la fiche de l'entreprise                 |
| Admin plateforme | équipe qui exploite Poste-it             | modérer les offres et les comptes, tenir le référentiel de compétences             |

Un utilisateur a un seul rôle. Le candidat et le recruteur s'inscrivent eux-mêmes ; un recruteur
appartient à une seule entreprise ; les comptes d'admin plateforme ne sont créés que par le seed.

## 3. Périmètre

### MVP (jalon `v0.3`)

| Epic             | Ce qui est livré                                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1 comptes       | inscription, connexion, déconnexion, profil `/me` ; entreprise et rattachement des recruteurs                                                                              |
| E2 offres        | rédaction en brouillon, publication, offre pourvue ou expirée ; compétences obligatoires ou souhaitées ; recherche plein texte et filtres (lieu, contrat, mode de travail) |
| E3 profil et CV  | dépôt du CV en PDF, extraction des compétences, validation ou correction par le candidat ; expérience, ville, contrats et modes de travail recherchés                      |
| E4 matching      | score de chaque paire candidat-offre, avec son explication ; offres recommandées au candidat, candidats classés pour le recruteur, progression du calcul en direct         |
| E5 candidatures  | candidature à une offre publiée ; pipeline envoyée → vue → entretien → offre / refusée ; notes internes du recruteur ; suivi par le candidat                               |
| E6 notifications | mails : vérification de l'adresse, changement de statut d'une candidature ; centre de notifications en direct                                                              |
| E7 plateforme    | modération des offres et des comptes, référentiel de compétences                                                                                                           |

### Bonus, une fois le MVP terminé

- Alertes : mail récapitulatif des nouvelles offres correspondant au profil.
- Rayon de mobilité dans le critère de localisation du score.
- Statistiques de l'entreprise : offres, candidatures par étape, délai moyen de recrutement.
- Export des candidatures d'une offre.
- Suppression du compte et de toutes les données du candidat, à sa demande.

### Hors périmètre

Paiement et offres sponsorisées, messagerie entre candidat et recruteur, application mobile,
import d'offres depuis d'autres sites, connexion par un fournisseur d'identité externe.

## 4. Règles métier

**Score.** Une fonction pure calcule le score sur 100 de chaque paire candidat-offre :

| Critère      | Poids |
| ------------ | ----: |
| Compétences  |  60 % |
| Expérience   |  15 % |
| Localisation |  15 % |
| Contrat      |  10 % |

Une compétence obligatoire manquante plafonne le score à 50. Le score s'affiche avec son
explication, par exemple « 4 compétences obligatoires sur 5, télétravail compatible ». Il ne dépend
que des compétences validées par le candidat : un texte caché dans le CV ne peut pas le modifier.

**Offre.** Cycle de vie : brouillon → publiée → pourvue ou expirée. Seule une offre publiée est
visible des candidats et accepte des candidatures. La description est écrite en Markdown et
nettoyée côté serveur avant l'enregistrement.

**Candidature.** Une seule par candidat et par offre. Le recruteur fait avancer le statut ; le
candidat voit chaque changement. Les notes internes ne sont jamais montrées au candidat.

**Appartenance.** Un recruteur ne voit et ne modifie que les offres et les candidatures de son
entreprise. Un candidat ne voit que ses propres candidatures.

## 5. Exigences non fonctionnelles

### Sécurité

- Les droits sont vérifiés deux fois : le rôle dans la gateway, l'appartenance à la ressource dans
  le service qui la possède. Une ressource d'une autre entreprise donne une erreur 403.
- Mots de passe hachés, jamais journalisés. Jeton d'accès court, jetons révoqués gardés dans Redis.
- Limitation du débit sur l'inscription et la connexion ; même message d'erreur pour un email
  inconnu et un mauvais mot de passe.
- Entrées validées à la gateway et dans chaque service ; Markdown nettoyé contre le XSS.
- CV : PDF seulement, taille limitée, jamais servi à un autre rôle que son candidat et les
  recruteurs des offres auxquelles il a postulé.
- Dépendances auditées en CI ; une faille connue bloque la fusion.

### Données personnelles (RGPD)

- Minimisation : on ne demande que ce qui sert au matching et à la candidature.
- Droit à l'effacement, en bonus : le candidat pourra supprimer son compte, ce qui effacera son
  profil, son CV et ses candidatures dans chaque service. L'export de ses données n'est pas prévu.
- Aucune donnée n'est envoyée à un service tiers : pas d'API de géolocalisation externe, pas de
  statistiques d'usage, pas d'analyse des CV hors de la plateforme.
- Les journaux ne contiennent ni mot de passe, ni jeton, ni contenu de CV.

### Plusieurs instances

- La gateway et les services ne gardent aucun état en mémoire : on peut en lancer plusieurs.
- Le job-runner est répliqué ; chaque instance choisit ses queues par variable d'environnement.
- Le matching termine même si une instance tombe pendant le calcul (jalon `v0.2`, 3 réplicas).
- Les événements temps réel passent par le pub/sub Redis, pour atteindre le client quelle que soit
  l'instance de la gateway à laquelle il est connecté.

### Performances

- Fiche d'une offre en cache 10 minutes, résultats de recherche en cache 60 secondes ; le cache
  est invalidé à chaque modification de l'offre.
- Le travail lent (analyse des CV, matching, mails) passe par les queues, jamais dans la requête.

### Qualité

- CI verte obligatoire : format, lint, typecheck, tests, audit.
- Le code non testé porte une exclusion du coverage avec sa raison.
- Chaque route est décrite dans le Swagger, avec les rôles autorisés et les erreurs possibles.

## 6. Contraintes techniques

- Front React (Vite) ; gateway NestJS en REST ; cinq services NestJS en gRPC : identity, offer,
  application, profile, matching ; un job-runner BullMQ sans base.
- Une base MongoDB par service ; aucun service ne lit la base d'un autre. CV stockés dans GridFS.
- Redis pour les queues, le cache, le pub/sub et la révocation des jetons.
- Contrats gRPC versionnés dans `packages/contracts`, vérifiés par `buf` (lint, changements
  cassants).
- TypeScript strict, monorepo pnpm, Node 24 au minimum.
- Toute la plateforme démarre avec Docker Compose, avec des bases pré-remplies par un seed.
  Les ports ne sont exposés que sur `127.0.0.1`.
- Mails envoyés vers Mailpit en développement.

## 7. Jalons

| Jalon                         | Attendu                                                         |
| ----------------------------- | --------------------------------------------------------------- |
| `v0.1` · POC                  | connexion, offres, dépôt de CV : un premier parcours en ligne   |
| `v0.2` · Matching à l'échelle | matching réparti sur 3 réplicas, qui termine même si l'un tombe |
| `v0.3` · MVP                  | sécurité et coverage atteints, plus de nouvelle fonctionnalité  |
| `v1.0` · Soutenance           | démo répétée deux fois sans bug, slides prêtes                  |
