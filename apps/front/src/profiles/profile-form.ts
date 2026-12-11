import type { ContractType, WorkMode } from '../api/offers';
import type { Commune, Profile, ProfileInput, ProfileSkill } from '../api/profiles';

/** Limite du service profile, revérifiée par lui : le front prévient plus tôt. */
export const MAX_EXPERIENCE_YEARS = 50;

/** Le formulaire tel que saisi. */
export interface ProfileDraft {
  readonly commune: Commune | undefined;
  readonly contractTypes: readonly ContractType[];
  readonly experienceYears: string;
  /** Pas saisies ici : elles viendront du CV (#78). Gardées telles quelles. */
  readonly skills: readonly ProfileSkill[];
  readonly workModes: readonly WorkMode[];
}

export type ProfileDraftCheck =
  | { readonly errors: ProfileDraftErrors; readonly ok: false }
  | { readonly input: ProfileInput; readonly ok: true };

export type ProfileDraftErrors = Partial<Record<'commune' | 'experienceYears', string>>;

/** Vérifie la saisie et en tire le profil à envoyer, ou une erreur par champ refusé. */
export function checkProfileDraft(draft: ProfileDraft): ProfileDraftCheck {
  const errors: ProfileDraftErrors = {};
  const experience = Number(draft.experienceYears);

  if (
    draft.experienceYears.trim() === '' ||
    !Number.isInteger(experience) ||
    experience < 0 ||
    experience > MAX_EXPERIENCE_YEARS
  ) {
    errors.experienceYears = `L’expérience est un nombre entier d’années, de 0 à ${MAX_EXPERIENCE_YEARS}.`;
  }
  if (draft.commune === undefined) errors.commune = 'Choisissez votre commune dans la liste.';

  if (draft.commune === undefined || errors.experienceYears !== undefined)
    return { errors, ok: false };

  return {
    input: {
      contractTypes: draft.contractTypes,
      experienceYears: experience,
      inseeCode: draft.commune.inseeCode,
      skills: draft.skills,
      workModes: draft.workModes,
    },
    ok: true,
  };
}

/** Comme profile : 69123 → 69, 2A004 → 2A, outre-mer sur trois chiffres (97411 → 974). */
export function departmentOf(inseeCode: string): string {
  return /^9[78]/.test(inseeCode) ? inseeCode.slice(0, 3) : inseeCode.slice(0, 2);
}

/** Le formulaire de départ : le profil enregistré, ou vide pour un premier profil. */
export function draftFrom(profile?: Profile): ProfileDraft {
  if (profile === undefined) {
    return {
      commune: undefined,
      contractTypes: [],
      experienceYears: '0',
      skills: [],
      workModes: [],
    };
  }

  const { city, inseeCode } = profile.location;

  return {
    commune: { department: departmentOf(inseeCode), inseeCode, name: city },
    contractTypes: profile.contractTypes,
    experienceYears: String(profile.experienceYears),
    skills: profile.skills,
    workModes: profile.workModes,
  };
}
