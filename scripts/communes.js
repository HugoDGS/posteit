// Construit la table des communes de profile (#92) depuis ADMIN EXPRESS COG
// de l'IGN, couche des chefs-lieux de commune, lue sur le service WFS de la
// Géoplateforme. Aucun fichier SIG à télécharger : le script écrit un petit
// CSV (code, nom, latitude, longitude) et le README de sa source.
//
//   pnpm communes
//
// Source : IGN, ADMIN EXPRESS COG, Licence Ouverte 2.0 (Etalab). La licence
// demande de citer la source et la date de dernière mise à jour : le README
// écrit à côté du CSV les donne. Pour l'édition suivante du COG (1er janvier),
// changer EDITION et relancer.
/* global AbortSignal, fetch -- globaux de Node, sans module node: à importer */
import { mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL, URLSearchParams } from 'node:url';

const EDITION = 2026;
const DATASET = `ADMINEXPRESS-COG.${EDITION}`;
const WFS = 'https://data.geopf.fr/wfs/ows';
// Le service plafonne une page à 5000 objets, sans le signaler.
const PAGE_SIZE = 5000;
const DIRECTORY = 'apps/profile/data';
// Code INSEE : 5 chiffres, ou 2A/2B et 3 chiffres pour la Corse.
const INSEE_CODE = /^(?:\d{5}|2[AB]\d{3})$/;
// Environ 1 m : bien assez pour situer un chef-lieu.
const DECIMALS = 5;

/**
 * @typedef {{
 *   geometry: { coordinates: [number, number] },
 *   properties: Record<string, string>,
 * }} Feature
 * @typedef {{ features: Feature[], numberMatched?: number | 'unknown' }} Page
 * @typedef {{ code: string, latitude: string, longitude: string, name: string }} Row
 */

/**
 * Ordre des points de code. 0 pour deux codes égaux : un comparateur
 * cohérent garde les doublons côte à côte, ce que le contrôle de main suppose.
 * @param {{ code: string }} a @param {{ code: string }} b
 */
function byCode(a, b) {
  if (a.code < b.code) return -1;
  if (a.code > b.code) return 1;

  return 0;
}

/**
 * Tous les objets d'une couche, page par page, triés par `sortBy`.
 * @param {string} layer @param {string[]} properties @param {string} sortBy
 * @returns {Promise<Feature[]>}
 */
async function fetchLayer(layer, properties, sortBy) {
  /** @type {Feature[]} */
  const features = [];
  let total = Number.POSITIVE_INFINITY;

  while (features.length < total) {
    const url = new URL(WFS);

    url.search = new URLSearchParams({
      COUNT: String(PAGE_SIZE),
      OUTPUTFORMAT: 'application/json',
      PROPERTYNAME: properties.join(','),
      REQUEST: 'GetFeature',
      SERVICE: 'WFS',
      SORTBY: sortBy,
      SRSNAME: 'EPSG:4326',
      STARTINDEX: String(features.length),
      TYPENAMES: `${DATASET}:${layer}`,
      VERSION: '2.0.0',
    }).toString();

    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });

    if (!response.ok) throw new Error(`WFS : HTTP ${response.status} pour ${url.href}`);
    const page = /** @type {Page} */ (await response.json());

    // En WFS 2.0, numberMatched peut valoir « unknown » ou manquer. Sans
    // total, la boucle s'arrêterait après la première page, sans erreur.
    if (!Number.isSafeInteger(page.numberMatched) || Number(page.numberMatched) < 0) {
      throw new Error(
        `${layer} : numberMatched inattendu (« ${String(page.numberMatched)} ») : ` +
          'impossible de savoir combien de pages lire',
      );
    }
    total = Number(page.numberMatched);
    if (page.features.length === 0) {
      throw new Error(`${layer} : page vide après ${features.length} objets sur ${total}`);
    }
    features.push(...page.features);
  }

  return features;
}

async function main() {
  const chefsLieux = await fetchLayer(
    'chef_lieu_de_commune',
    ['code_insee_de_la_commune', 'nom_officiel', 'geometrie'],
    'code_insee_de_la_commune',
  );
  const rows = chefsLieux.map((feature) => toRow(feature));
  // Les communes sans chef-lieu ne peuvent pas être dans la table : le README
  // les nomme, pour que leur absence soit connue et non découverte.
  const communes = await fetchLayer('commune', ['code_insee', 'nom_officiel'], 'code_insee');
  const kept = new Set(rows.map(({ code }) => code));
  const missing = communes
    .map(({ properties }) => ({
      code: properties['code_insee'] ?? '',
      name: properties['nom_officiel'] ?? '',
    }))
    .filter(({ code }) => !kept.has(code))
    .toSorted(byCode);

  // Ordre des points de code, et non celui de la locale : le fichier reste
  // identique d'une machine à l'autre.
  const sorted = rows.toSorted(byCode);

  for (const [index, { code }] of sorted.entries()) {
    if (index > 0 && code === sorted[index - 1]?.code) throw new Error(`Code en double : ${code}`);
  }

  const extracted = new Date().toISOString().slice(0, 10);
  const csv = [
    'code,nom,latitude,longitude',
    ...sorted.map(
      ({ code, latitude, longitude, name }) => `${code},${name},${latitude},${longitude}`,
    ),
  ].join('\n');

  mkdirSync(DIRECTORY, { recursive: true });
  writeFileSync(`${DIRECTORY}/communes.csv`, `${csv}\n`);
  writeFileSync(`${DIRECTORY}/README.md`, readme(sorted.length, missing, extracted));
  process.stdout.write(
    `${rows.length} communes écrites dans ${DIRECTORY}/communes.csv, ` +
      `${missing.length} sans chef-lieu écartées.\n`,
  );
}

/**
 * @param {number} count @param {{ code: string, name: string }[]} missing
 * @param {string} extracted
 */
function readme(count, missing, extracted) {
  const absent = missing.map(({ code, name }) => `  - ${code} ${name}`).join('\n');

  return `# Table des communes

\`communes.csv\` : les communes françaises (métropole et outre-mer), une par
ligne, avec leur code INSEE, leur nom officiel et les coordonnées WGS 84 de
leur chef-lieu, arrondies à ${DECIMALS} décimales. ${count} communes.

profile s'en sert pour vérifier la commune d'un profil (#92) : le code INSEE
reçu doit être dans la table, et profile écrit lui-même le nom et les
coordonnées. Aucune API de géolocalisation externe.

## Source et licence

IGN, ADMIN EXPRESS COG, édition ${EDITION} (code officiel géographique de
l'INSEE au 1er janvier ${EDITION}), couche \`chef_lieu_de_commune\`, lue sur le
service WFS de la Géoplateforme (\`${DATASET}\`). Extraite le ${extracted}.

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
  (${missing.length}), qu'on ne peut donc pas situer :
${absent}

## Mettre à jour

Chaque année, après la publication de l'édition suivante : changer
\`EDITION\` dans \`scripts/communes.js\`, puis lancer \`pnpm communes\`. Le
script réécrit le CSV et ce README.
`;
}

/**
 * Une ligne par commune, vérifiée : le CSV n'a ni guillemets ni échappement.
 * @param {Feature} feature
 * @returns {Row}
 */
function toRow({ geometry, properties }) {
  const code = properties['code_insee_de_la_commune'] ?? '';
  const name = properties['nom_officiel'] ?? '';
  const [longitude, latitude] = geometry.coordinates;

  if (!INSEE_CODE.test(code)) throw new Error(`Code INSEE inattendu : « ${code} »`);
  if (/[\n\r",]/.test(name) || name.trim() !== name || name === '') {
    throw new Error(`Nom de commune inattendu pour ${code} : « ${name} »`);
  }
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new Error(`Coordonnées hors bornes pour ${code} : ${latitude}, ${longitude}`);
  }

  return {
    code,
    latitude: latitude.toFixed(DECIMALS),
    longitude: longitude.toFixed(DECIMALS),
    name,
  };
}

await main();
