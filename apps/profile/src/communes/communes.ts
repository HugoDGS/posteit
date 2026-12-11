import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Une commune de la table : nom officiel et coordonnées WGS 84 de son chef-lieu. */
export interface Commune {
  coordinates: { latitude: number; longitude: number };
  name: string;
}

/** Les communes par code INSEE. */
export type Communes = ReadonlyMap<string, Commune>;

/** La table embarquée, voir data/README.md : même chemin depuis src (tests) et dist. */
export const COMMUNES_FILE = fileURLToPath(new URL('../../data/communes.csv', import.meta.url));

const HEADER = 'code,nom,latitude,longitude';
// 5 chiffres, ou 2A/2B suivi de 3 chiffres pour la Corse.
const INSEE_CODE = /^(?:\d{5}|2[AB]\d{3})$/;

/** Lit la table au démarrage : une table absente ou abîmée empêche profile de démarrer. */
export function loadCommunes(file: string = COMMUNES_FILE): Communes {
  return parseCommunes(readFileSync(file, 'utf8'));
}

/**
 * Lit le CSV écrit par scripts/communes.js. Le format est vérifié ligne par
 * ligne : un fichier tronqué ou modifié à la main lève une erreur plutôt que
 * de refuser en silence des communes valides.
 */
export function parseCommunes(csv: string): Communes {
  const [header, ...lines] = csv.trimEnd().split('\n');

  if (header !== HEADER) throw new Error(`communes.csv : en-tête attendu « ${HEADER} ».`);

  const communes = new Map<string, Commune>();

  for (const [index, line] of lines.entries()) {
    const at = `communes.csv, ligne ${index + 2}`;
    const fields = line.split(',');

    if (fields.length !== 4) throw new Error(`${at} : 4 colonnes attendues.`);
    const [code = '', name = '', latitude = '', longitude = ''] = fields;
    const coordinates = { latitude: Number(latitude), longitude: Number(longitude) };

    if (!INSEE_CODE.test(code)) throw new Error(`${at} : code INSEE invalide.`);
    if (communes.has(code)) throw new Error(`${at} : code ${code} en double.`);
    if (name.trim() === '') throw new Error(`${at} : nom vide.`);
    if (
      latitude.trim() === '' ||
      longitude.trim() === '' ||
      !Number.isFinite(coordinates.latitude) ||
      !Number.isFinite(coordinates.longitude) ||
      Math.abs(coordinates.latitude) > 90 ||
      Math.abs(coordinates.longitude) > 180
    ) {
      throw new Error(`${at} : coordonnées invalides.`);
    }
    communes.set(code, { coordinates, name });
  }
  if (communes.size === 0) throw new Error('communes.csv : aucune commune.');

  return communes;
}

/** Jeton d'injection de la table, chargée une fois par AppModule. */
export const COMMUNES = Symbol('COMMUNES');
