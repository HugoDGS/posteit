# Table des communes

`communes.csv` : les communes françaises (métropole et outre-mer), une par
ligne, avec leur code INSEE, leur nom officiel et les coordonnées WGS 84 de
leur chef-lieu, arrondies à 5 décimales. 34871 communes.

profile s'en sert pour vérifier la commune d'un profil (#92) : le code INSEE
reçu doit être dans la table, et profile écrit lui-même le nom et les
coordonnées. Aucune API de géolocalisation externe.

## Source et licence

IGN, ADMIN EXPRESS COG, édition 2026 (code officiel géographique de
l'INSEE au 1er janvier 2026), couche `chef_lieu_de_commune`, lue sur le
service WFS de la Géoplateforme (`ADMINEXPRESS-COG.2026`). Extraite le 2026-12-08.

Licence Ouverte 2.0 (Etalab) :
https://www.etalab.gouv.fr/licence-ouverte-open-licence/. Elle permet la
réutilisation, à condition de mentionner la source et la date de dernière
mise à jour, ce que fait ce fichier.

Le choix de la source, avec l'étude des licences, est tracé dans #92.

## Ce que la table contient

- **Les communes seulement.** Les arrondissements municipaux de Paris, Lyon
  et Marseille n'y sont pas : la localisation de ces villes est la commune
  (75056, 69123, 13055). C'est la décision de #92 : au MVP, le matching
  compare la ville.
- **Sans les communes qui n'ont pas de chef-lieu** dans ADMIN EXPRESS
  (6), qu'on ne peut donc pas situer :
  - 55039 Beaumont-en-Verdunois
  - 55050 Bezonvaux
  - 55139 Cumières-le-Mort-Homme
  - 55189 Fleury-devant-Douaumont
  - 55239 Haumont-près-Samogneux
  - 55307 Louvemont-Côte-du-Poivre

## Mettre à jour

Chaque année, après la publication de l'édition suivante : changer
`EDITION` dans `scripts/communes.js`, puis lancer `pnpm communes`. Le
script réécrit le CSV et ce README.
