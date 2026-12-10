import { type ComponentProps, useId } from 'react';

import { ErrorMessage } from './ErrorMessage';
import { descriptions } from './Field';
import styles from './Field.module.css';

export interface SelectFieldProps extends Omit<ComponentProps<'select'>, 'children' | 'id'> {
  /** Erreur de saisie, affichée sous la liste et reliée à elle. */
  readonly error?: string;
  readonly label: string;
  readonly options: readonly SelectOption[];
  /** Premier choix, vide, tant que rien n'est choisi. */
  readonly placeholder?: string;
}

export interface SelectOption {
  readonly label: string;
  readonly value: string;
}

/** Liste déroulante native, avec son libellé et son éventuelle erreur. */
export function SelectField({
  error,
  label,
  options,
  placeholder,
  ...props
}: Readonly<SelectFieldProps>) {
  const id = useId();
  const { describedBy, errorId, hasError } = descriptions(id, error);

  return (
    <div className={styles['field']}>
      <label className={styles['label']} htmlFor={id}>
        {label}
      </label>
      <select
        aria-describedby={describedBy}
        aria-invalid={hasError}
        className={styles['input']}
        id={id}
        {...props}
      >
        {placeholder === undefined ? undefined : <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ErrorMessage id={errorId}>{error}</ErrorMessage>
    </div>
  );
}
