import { describe, expect, it } from 'vitest';

import { CommuneSearch, searchKey } from '../src/communes/commune-search.js';
import { loadCommunes } from '../src/communes/communes.js';

describe('searchKey', () => {
  it.each([
    ["L'Haÿ-les-Roses", 'l hay les roses'],
    ['Saint-Étienne', 'saint etienne'],
    ['Œuilly', 'oeuilly'],
    ['  SAINT--DENIS ', 'saint denis'],
  ])('%j → %j', (text, key) => {
    expect(searchKey(text)).toBe(key);
  });
});

describe('CommuneSearch, sur la table embarquée', () => {
  const search = new CommuneSearch(loadCommunes());

  it('rend le nom exact en premier, avec son département', () => {
    expect(search.search('lyon', 0)[0]).toEqual({
      department: '69',
      inseeCode: '69123',
      name: 'Lyon',
    });
  });

  it('ignore accents, casse, tirets et apostrophes', () => {
    expect(search.search('SAINT etienne', 0)[0]?.inseeCode).toBe('42218');
    expect(search.search('l hay', 0).map(({ name }) => name)).toContain("L'Haÿ-les-Roses");
  });

  it('rend tous les homonymes exacts d’abord, distingués par leur département', () => {
    const departments = search
      .search('saint-denis', 20)
      .filter(({ name }) => name === 'Saint-Denis')
      .map(({ department }) => department);

    expect(departments).toEqual(expect.arrayContaining(['11', '30', '93', '974']));
    expect(search.search('saint-denis', 4).every(({ name }) => name === 'Saint-Denis')).toBe(true);
  });

  it('classe par longueur de nom, puis par ordre alphabétique', () => {
    const names = search.search('pa', 20).map(({ name }) => searchKey(name));

    expect(names).toEqual(names.toSorted((a, b) => a.length - b.length || a.localeCompare(b)));
  });

  it('rend la commune d’un code INSEE, corse en minuscules compris', () => {
    expect(search.search('2a004', 0)).toEqual([
      { department: '2A', inseeCode: '2A004', name: 'Ajaccio' },
    ]);
    expect(search.search('97411', 0)[0]?.department).toBe('974');
  });

  it('rend 10 communes par défaut, 20 au plus', () => {
    expect(search.search('sa', 0)).toHaveLength(10);
    expect(search.search('sa', 3)).toHaveLength(3);
    expect(search.search('sa', 500)).toHaveLength(20);
  });

  it('rend une liste vide quand rien ne correspond', () => {
    expect(search.search('zzzz', 0)).toEqual([]);
    // Rien à comparer une fois tirets et apostrophes retirés : pas toute la table.
    expect(search.search("-'", 0)).toEqual([]);
  });
});
