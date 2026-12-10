import type { ComponentProps } from 'react';

import styles from './Button.module.css';

export interface ButtonProps extends ComponentProps<'button'> {
  /** `primary` pour l'action principale d'un écran, `secondary` pour les autres. */
  readonly variant?: 'primary' | 'secondary';
}

/**
 * Bouton de l'application. Il est de type `button` par défaut : dans un
 * formulaire, seul le bouton marqué `type="submit"` l'envoie.
 */
export function Button({
  className,
  type = 'button',
  variant = 'primary',
  ...props
}: Readonly<ButtonProps>) {
  const classes = [styles['button'], styles[variant], className].filter(Boolean).join(' ');

  return <button className={classes} type={type} {...props} />;
}
