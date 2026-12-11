import { BadRequestException } from '@nestjs/common';
import { type ValidationError } from 'class-validator';

/**
 * Erreur 400 d'un corps invalide, avec un message par règle enfreinte. Par
 * défaut, NestJS préfixe les messages d'un objet imbriqué par leur chemin
 * (« skills.1.Le libellé… ») : le front les montre à l'utilisateur, ils
 * restent donc tels qu'écrits dans les DTO, sans doublon (deux compétences
 * au libellé vide donnent un seul message).
 */
export function validationException(errors: ValidationError[]): BadRequestException {
  const rules = errors.flatMap((error) => rulesOf(error));
  // Le message anglais de @ValidateNested() (« nested property … must be either
  // object or array ») n'est gardé que si aucune règle du DTO n'a parlé.
  const written = rules.some(([rule]) => rule !== NESTED)
    ? rules.filter(([rule]) => rule !== NESTED)
    : rules;

  return new BadRequestException([...new Set(written.map(([, message]) => message))]);
}

const NESTED = 'nestedValidation';

/** Les règles enfreintes et leur message, objets imbriqués compris. */
function rulesOf(error: ValidationError): [rule: string, message: string][] {
  return [
    ...Object.entries(error.constraints ?? {}),
    ...(error.children ?? []).flatMap((child) => rulesOf(child)),
  ];
}
