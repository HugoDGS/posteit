import { type ComponentProps, type ReactNode, useId } from 'react';

import { ErrorMessage } from './ErrorMessage';
import styles from './Field.module.css';

export interface FieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  /** Erreur de saisie, affichée sous le champ et reliée à lui. */
  readonly error?: string;
  /** Aide ou compteur, affiché sous le champ et relié à lui. */
  readonly hint?: ReactNode;
  readonly label: string;
}

/** Identifiants de l'aide et de l'erreur d'un champ, et ceux qui le décrivent. */
export function descriptions(id: string, error?: string, hint?: ReactNode) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const hasError = error !== undefined && error !== '';
  const ids = [hint === undefined ? '' : hintId, hasError ? errorId : ''].filter(Boolean);

  return {
    describedBy: ids.length > 0 ? ids.join(' ') : undefined,
    errorId,
    hasError,
    hintId,
  };
}

/** Champ de formulaire avec son libellé, son aide et son éventuelle erreur. */
export function Field({ error, hint, label, ...props }: Readonly<FieldProps>) {
  const id = useId();
  const { describedBy, errorId, hasError, hintId } = descriptions(id, error, hint);

  return (
    <div className={styles['field']}>
      <label className={styles['label']} htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={describedBy}
        aria-invalid={hasError}
        className={styles['input']}
        id={id}
        {...props}
      />
      {hint === undefined ? undefined : (
        <p className={styles['hint']} id={hintId}>
          {hint}
        </p>
      )}
      <ErrorMessage id={errorId}>{error}</ErrorMessage>
    </div>
  );
}
