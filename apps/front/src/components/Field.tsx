import { type ComponentProps, useId } from 'react';

import { ErrorMessage } from './ErrorMessage';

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
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError}
        id={id}
        {...props}
      />
      <ErrorMessage id={errorId}>{error}</ErrorMessage>
    </div>
  );
}
