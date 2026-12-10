/**
 * Jeton d'accès du visiteur connecté, ou `undefined` s'il ne l'est pas.
 *
 * Le front ne garde pas encore de session : elle arrive avec la story « rester
 * connecté » (#73), qui remplacera ce corps. D'ici là, personne n'est connecté.
 */
export function useAccessToken(): string | undefined {
  return undefined;
}
