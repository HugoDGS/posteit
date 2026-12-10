import type { ReactNode } from 'react';

import styles from './ErrorMessage.module.css';

export interface ErrorMessageProps {
  /** Rien n'est affiché si le message est vide. */
  readonly children?: ReactNode;
  readonly id?: string;
}

/** Message d'erreur, annoncé par les lecteurs d'écran dès qu'il apparaît. */
export function ErrorMessage({ children, id }: ErrorMessageProps) {
  if ((children ?? '') === '') {
    return;
  }

  return (
    <p className={styles['error']} id={id} role="alert">
      {children}
    </p>
  );
}
