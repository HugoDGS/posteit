import { BadRequestException } from '@nestjs/common';
import { type ValidationError } from 'class-validator';

/**
 * Erreur 400 d'un corps invalide, avec un message par règle enfreinte. Par
 * défaut, NestJS préfixe les messages d'un objet imbriqué par leur chemin
 * (« skills.1.Le libellé… ») : le front les montre à l'utilisateur, ils
 * restent donc tels qu'écrits dans les DTO.
 */
export function validationException(errors: ValidationError[]): BadRequestException {
  return new BadRequestException(errors.flatMap((error) => messagesOf(error)));
}

function messagesOf(error: ValidationError): string[] {
  return [
    ...Object.values(error.constraints ?? {}),
    ...(error.children ?? []).flatMap((child) => messagesOf(child)),
  ];
}
