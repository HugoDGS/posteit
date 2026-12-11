import { describe, expect, it } from 'vitest';

import type { Profile } from '../../src/api/profiles';

import { checkProfileDraft, departmentOf, draftFrom } from '../../src/profiles/profile-form';

const SAVED: Profile = {
  contractTypes: ['cdi'],
  experienceYears: 4,
  location: {
    city: 'Saint-Denis',
    coordinates: { latitude: -20.9, longitude: 55.4 },
    inseeCode: '97411',
  },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  updatedAt: '2026-12-11T10:00:00.000Z',
  workModes: ['remote', 'hybrid'],
};

describe('draftFrom', () => {
  it('part d’un formulaire vide sans profil', () => {
    expect(draftFrom()).toEqual({
      commune: undefined,
      contractTypes: [],
      experienceYears: '0',
      skills: [],
      workModes: [],
    });
  });

  it('reprend le profil enregistré, département compris', () => {
    expect(draftFrom(SAVED)).toEqual({
      commune: { department: '974', inseeCode: '97411', name: 'Saint-Denis' },
      contractTypes: ['cdi'],
      experienceYears: '4',
      skills: SAVED.skills,
      workModes: ['remote', 'hybrid'],
    });
  });
});

describe('departmentOf', () => {
  it.each([
    ['69123', '69'],
    ['2A004', '2A'],
    ['97411', '974'],
    ['98818', '988'],
  ])('%s → %s', (code, department) => {
    expect(departmentOf(code)).toBe(department);
  });
});

describe('checkProfileDraft', () => {
  it('rend le profil à envoyer, compétences gardées', () => {
    expect(checkProfileDraft(draftFrom(SAVED))).toEqual({
      input: {
        contractTypes: ['cdi'],
        experienceYears: 4,
        inseeCode: '97411',
        skills: SAVED.skills,
        workModes: ['remote', 'hybrid'],
      },
      ok: true,
    });
  });

  it.each(['', ' ', '-1', '51', '2.5', 'deux'])('refuse l’expérience %j', (experienceYears) => {
    const check = checkProfileDraft({ ...draftFrom(SAVED), experienceYears });

    expect(check).toMatchObject({
      errors: { experienceYears: expect.stringContaining('0 à 50') as unknown },
      ok: false,
    });
  });

  it('exige une commune choisie dans la liste', () => {
    expect(checkProfileDraft(draftFrom())).toEqual({
      errors: { commune: 'Choisissez votre commune dans la liste.' },
      ok: false,
    });
  });
});
