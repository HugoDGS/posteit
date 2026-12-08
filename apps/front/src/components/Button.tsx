import type { ComponentProps } from 'react';

export type ButtonProps = ComponentProps<'button'>;

/**
 * Bouton de l'application. Il est de type `button` par défaut : dans un
 * formulaire, seul le bouton marqué `type="submit"` l'envoie.
 */
export function Button({ type = 'button', ...props }: ButtonProps) {
  return <button type={type} {...props} />;
}
