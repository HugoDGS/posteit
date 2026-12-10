import { describe, expect, it } from 'vitest';

import { checkOfferDraft, EMPTY_DRAFT, type OfferDraft } from '../../src/offers/offer-form';

const VALID: OfferDraft = {
  city: '  Lyon ',
  contractType: 'cdi',
  description: '\n## Missions\n',
  minExperienceYears: '2',
  skills: [{ id: 'nestjs', label: 'NestJS', mandatory: false }],
  title: ' Développeur·se back-end ',
  workMode: 'hybrid',
};

describe('checkOfferDraft', () => {
  it("tire l'offre d'une saisie valide, textes rognés", () => {
    expect(checkOfferDraft(VALID)).toEqual({
      offer: {
        contractType: 'cdi',
        description: '## Missions',
        location: { city: 'Lyon' },
        minExperienceYears: 2,
        skills: [{ id: 'nestjs', label: 'NestJS', mandatory: false }],
        title: 'Développeur·se back-end',
        workMode: 'hybrid',
      },
      ok: true,
    });
  });

  it('signale chaque champ obligatoire manquant', () => {
    const check = checkOfferDraft({ ...EMPTY_DRAFT, title: ' '.repeat(3) });

    expect(check.ok).toBe(false);
    expect(
      check.ok ? {} : Object.keys(check.errors).toSorted((a, b) => a.localeCompare(b)),
    ).toEqual(['city', 'contractType', 'description', 'skills', 'title', 'workMode']);
  });

  it.each([
    ['title', { title: 'a'.repeat(121) }, 'Le titre doit faire au plus 120 caractères.'],
    ['city', { city: 'a'.repeat(101) }, 'La ville doit faire au plus 100 caractères.'],
    [
      'description',
      { description: 'a'.repeat(10_001) },
      'La description dépasse 10\u202F000 caractères.',
    ],
  ] as const)('refuse un champ %s trop long', (field, change, message) => {
    const check = checkOfferDraft({ ...VALID, ...change });

    expect(check).toEqual({ errors: { [field]: message }, ok: false });
  });

  it('compte un emoji pour un caractère, comme le serveur', () => {
    expect(checkOfferDraft({ ...VALID, title: '🚀'.repeat(120) }).ok).toBe(true);
    expect(checkOfferDraft({ ...VALID, city: '🚀'.repeat(100) }).ok).toBe(true);
    expect(checkOfferDraft({ ...VALID, description: '🚀'.repeat(10_000) }).ok).toBe(true);
    expect(checkOfferDraft({ ...VALID, title: '🚀'.repeat(121) })).toMatchObject({
      errors: { title: 'Le titre doit faire au plus 120 caractères.' },
    });
  });

  it.each(['', '-1', '51', '2.5', 'deux'])("refuse l'expérience « %s »", (value) => {
    const check = checkOfferDraft({ ...VALID, minExperienceYears: value });

    expect(check.ok ? undefined : check.errors.minExperienceYears).toMatch(/de 0 à 50/);
  });

  it.each(['0', '50'])("accepte l'expérience « %s »", (value) => {
    expect(checkOfferDraft({ ...VALID, minExperienceYears: value }).ok).toBe(true);
  });
});
