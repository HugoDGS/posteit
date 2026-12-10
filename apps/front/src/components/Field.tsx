import { type ComponentProps, useId } from 'react';

import { ErrorMessage } from './ErrorMessage';
import styles from './Field.module.css';

export interface FieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  /** Erreur de saisie, affichée sous le champ et reliée à lui. */
  readonly error?: string;
  readonly label: string;
}

/** Champ de formulaire avec son libellé et son éventuelle erreur. */
export function Field({ error, label, ...props }: Readonly<FieldProps>) {
  const id = useId();
  const errorId = `${id}-error`;
  const hasError = error !== undefined && error !== '';

  return (
    <div className={styles['field']}>
      <label className={styles['label']} htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError}
        className={styles['input']}
        id={id}
        {...props}
      />
      <ErrorMessage id={errorId}>{error}</ErrorMessage>
    </div>
  );
}
