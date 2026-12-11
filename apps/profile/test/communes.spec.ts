import { describe, expect, it } from 'vitest';

import { loadCommunes, parseCommunes } from '../src/communes/communes.js';

const HEADER = 'code,nom,latitude,longitude';

describe('parseCommunes', () => {
  it('lit les communes par code INSEE', () => {
    const communes = parseCommunes(
      `${HEADER}\n2A004,Ajaccio,41.91935,8.73912\n69123,Lyon,45.758,4.8351\n`,
    );

    expect([...communes]).toEqual([
      ['2A004', { coordinates: { latitude: 41.91935, longitude: 8.73912 }, name: 'Ajaccio' }],
      ['69123', { coordinates: { latitude: 45.758, longitude: 4.8351 }, name: 'Lyon' }],
    ]);
  });

  it.each([
    ['un autre en-tête', 'code,name,lat,lon\n69123,Lyon,45.7,4.8', /en-tête/],
    ['aucune commune', HEADER, /aucune commune/],
    ['une virgule de trop', `${HEADER}\n69123,Lyon,Rhône,45.7,4.8`, /ligne 2 : 4 colonnes/],
    ['une colonne manquante', `${HEADER}\n69123,Lyon,45.7`, /4 colonnes/],
    ['un code invalide', `${HEADER}\n6912,Lyon,45.7,4.8`, /code INSEE invalide/],
    ['un code corse en minuscules', `${HEADER}\n2a004,Ajaccio,41.9,8.7`, /code INSEE invalide/],
    [
      'un code en double',
      `${HEADER}\n69123,Lyon,45.7,4.8\n69123,Lyon,45.7,4.8`,
      /ligne 3 : code 69123 en double/,
    ],
    ['un nom vide', `${HEADER}\n69123, ,45.7,4.8`, /nom vide/],
    ['une latitude vide', `${HEADER}\n69123,Lyon,,4.8`, /coordonnées/],
    ['une latitude hors bornes', `${HEADER}\n69123,Lyon,90.1,4.8`, /coordonnées/],
    ['une longitude illisible', `${HEADER}\n69123,Lyon,45.7,est`, /coordonnées/],
  ])('refuse une table avec %s', (_, csv, message) => {
    expect(() => parseCommunes(csv)).toThrow(message);
  });
});

describe('loadCommunes : la table embarquée', () => {
  const communes = loadCommunes();

  it('compte les 34 871 communes du README', () => {
    expect(communes.size).toBe(34_871);
  });

  it.each([
    ['75056', 'Paris'],
    ['69123', 'Lyon'],
    ['13055', 'Marseille'],
    ['2A004', 'Ajaccio'],
    ['97411', 'Saint-Denis'],
  ])('contient %s, %s', (code, name) => {
    expect(communes.get(code)?.name).toBe(name);
  });

  it('ne contient pas les arrondissements municipaux', () => {
    expect(communes.has('75108')).toBe(false);
    expect(communes.has('69381')).toBe(false);
  });
});
