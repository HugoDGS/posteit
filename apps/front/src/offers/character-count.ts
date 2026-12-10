/**
 * Nombre de caractères d'un texte, compté comme le service offer : en points
 * de code, et non en unités UTF-16 (`.length`), qui comptent un emoji pour 2.
 * Le front n'est ainsi jamais plus strict que le serveur.
 */
export function characterCount(text: string): number {
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- on compte bien des points de code, comme le serveur
  return [...text].length;
}
