import { type RegisterRequest, Role } from '@posteit/contracts/identity';
import { GrpcStatus, rpcError } from '@posteit/utils';

export interface RegisterInput {
  /** Nom de l'entreprise que crée un recruteur ; absent pour un candidat. */
  companyName?: string;
  email: string;
  name: string;
  password: string;
  role: SelfServiceRole;
}

/** Rôles qu'une inscription peut choisir : admin est réservé au seed. */
export type SelfServiceRole = Role.ROLE_CANDIDATE | Role.ROLE_RECRUITER;

const EMAIL_MAX = 254;
const NAME_MAX = 100;
const COMPANY_NAME_MAX = 100;
const PASSWORD_MIN = 12;
const PASSWORD_MAX = 128;
// Volontairement simple : la vraie preuve est la vérification de l'email (lot B).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
// Retours à la ligne, tabulations… : le nom est repris dans les emails (lot B).
const CONTROL_CHARACTER = /\p{Cc}/u;

/** Même normalisation à l'inscription et à la connexion. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Applique les limites de RegisterRequest (identity.proto). Les messages ne
 * reprennent jamais le mot de passe.
 */
export function parseRegisterRequest(request: RegisterRequest): RegisterInput {
  const email = normalizeEmail(request.email);
  const name = request.name.trim();
  const { password, role } = request;

  if (length(email) > EMAIL_MAX || !EMAIL_PATTERN.test(email)) invalid('Email invalide.');
  if (length(name) < 1 || length(name) > NAME_MAX) {
    invalid(`Le nom doit faire de 1 à ${NAME_MAX} caractères.`);
  }
  if (CONTROL_CHARACTER.test(name)) invalid('Le nom contient un caractère interdit.');
  if (length(password) < PASSWORD_MIN || length(password) > PASSWORD_MAX) {
    invalid(`Le mot de passe doit faire de ${PASSWORD_MIN} à ${PASSWORD_MAX} caractères.`);
  }
  if (role !== Role.ROLE_CANDIDATE && role !== Role.ROLE_RECRUITER) {
    invalid('Rôle interdit : candidat ou recruteur uniquement.');
  }

  const companyName = request.companyName.trim();

  if (role === Role.ROLE_CANDIDATE) {
    if (companyName !== '') invalid('Un candidat ne crée pas d’entreprise.');

    return { email, name, password, role };
  }
  if (length(companyName) < 1 || length(companyName) > COMPANY_NAME_MAX) {
    invalid(`Le nom de l’entreprise doit faire de 1 à ${COMPANY_NAME_MAX} caractères.`);
  }
  if (CONTROL_CHARACTER.test(companyName)) {
    invalid('Le nom de l’entreprise contient un caractère interdit.');
  }

  return { companyName, email, name, password, role };
}

function invalid(message: string): never {
  throw rpcError(GrpcStatus.INVALID_ARGUMENT, message);
}

/** Longueur en caractères (points de code), pas en unités UTF-16. */
function length(text: string): number {
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- on compte bien des points de code, comme les limites du contrat
  return [...text].length;
}
