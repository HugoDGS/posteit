import type { ContractType, NewOffer, OfferSkill, WorkMode } from '../api/offers';

import { characterCount } from './character-count';
import { MAX_DESCRIPTION_LENGTH } from './DescriptionField';

/** Limites du service offer, revérifiées par lui : le front prévient plus tôt. */
export const MAX_TITLE_LENGTH = 120;
export const MAX_CITY_LENGTH = 100;
export const MAX_EXPERIENCE_YEARS = 50;

/** Le formulaire tel que saisi : textes bruts, choix encore vides. */
export interface OfferDraft {
  readonly city: string;
  readonly contractType: '' | ContractType;
  readonly description: string;
  readonly minExperienceYears: string;
  readonly skills: readonly OfferSkill[];
  readonly title: string;
  readonly workMode: '' | WorkMode;
}

export type OfferDraftCheck =
  | { readonly errors: OfferDraftErrors; readonly ok: false }
  | { readonly offer: NewOffer; readonly ok: true };

export type OfferDraftErrors = Partial<Record<keyof OfferDraft, string>>;

export const EMPTY_DRAFT: OfferDraft = {
  city: '',
  contractType: '',
  description: '',
  minExperienceYears: '0',
  skills: [],
  title: '',
  workMode: '',
};

export const CONTRACT_TYPE_LABELS: Readonly<Record<ContractType, string>> = {
  apprenticeship: 'Alternance',
  cdd: 'CDD',
  cdi: 'CDI',
  internship: 'Stage',
};

export const WORK_MODE_LABELS: Readonly<Record<WorkMode, string>> = {
  hybrid: 'Hybride',
  on_site: 'Sur site',
  remote: 'Télétravail',
};

/** Vérifie la saisie et en tire l'offre à envoyer, ou une erreur par champ refusé. */
export function checkOfferDraft(draft: OfferDraft): OfferDraftCheck {
  const errors: OfferDraftErrors = {};
  const title = draft.title.trim();
  const city = draft.city.trim();
  const description = draft.description.trim();
  const experience = Number(draft.minExperienceYears);

  if (title === '') errors.title = 'Le titre est obligatoire.';
  else if (characterCount(title) > MAX_TITLE_LENGTH)
    errors.title = `Le titre doit faire au plus ${MAX_TITLE_LENGTH} caractères.`;

  if (city === '') errors.city = 'La ville est obligatoire.';
  else if (characterCount(city) > MAX_CITY_LENGTH)
    errors.city = `La ville doit faire au plus ${MAX_CITY_LENGTH} caractères.`;

  if (draft.contractType === '') errors.contractType = 'Choisissez un type de contrat.';
  if (draft.workMode === '') errors.workMode = 'Choisissez un mode de travail.';

  if (
    draft.minExperienceYears.trim() === '' ||
    !Number.isInteger(experience) ||
    experience < 0 ||
    experience > MAX_EXPERIENCE_YEARS
  ) {
    errors.minExperienceYears = `L'expérience minimale est un nombre entier d'années, de 0 à ${MAX_EXPERIENCE_YEARS}.`;
  }

  if (draft.skills.length === 0) errors.skills = 'Ajoutez au moins une compétence.';

  if (description === '') errors.description = 'La description est obligatoire.';
  else if (characterCount(draft.description) > MAX_DESCRIPTION_LENGTH)
    errors.description = `La description dépasse ${new Intl.NumberFormat('fr-FR').format(MAX_DESCRIPTION_LENGTH)} caractères.`;

  if (Object.keys(errors).length > 0 || draft.contractType === '' || draft.workMode === '') {
    return { errors, ok: false };
  }

  return {
    offer: {
      contractType: draft.contractType,
      description,
      location: { city },
      minExperienceYears: experience,
      skills: draft.skills,
      title,
      workMode: draft.workMode,
    },
    ok: true,
  };
}
