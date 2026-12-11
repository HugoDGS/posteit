import { type SubmitEvent, useState } from 'react';

import type { ApiResult } from '../api/client';
import type { Commune, Profile, ProfileInput } from '../api/profiles';

import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { Field } from '../components/Field';
import { CONTRACT_TYPE_LABELS, WORK_MODE_LABELS } from '../offers/offer-form';
import { CommunePicker } from './CommunePicker';
import {
  checkProfileDraft,
  draftFrom,
  MAX_EXPERIENCE_YEARS,
  type ProfileDraft,
  type ProfileDraftErrors,
} from './profile-form';
import styles from './ProfileForm.module.css';

export interface ProfileFormProps {
  /** Le profil enregistré, ou `undefined` pour un premier profil. */
  readonly initial: Profile | undefined;
  readonly onSave: (profile: ProfileInput) => Promise<ApiResult<Profile>>;
  readonly searchCommunes: (
    query: string,
    signal: AbortSignal,
  ) => Promise<ApiResult<readonly Commune[]>>;
}

type SaveState =
  | { readonly error?: string; readonly kind: 'editing' }
  | { readonly kind: 'saved' }
  | { readonly kind: 'saving' };

/**
 * Le profil du candidat : ce que le score prend en compte. Chaque
 * enregistrement remplace tout le profil ; une liste vide veut dire « aucune
 * préférence ».
 */
export function ProfileForm({ initial, onSave, searchCommunes }: Readonly<ProfileFormProps>) {
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFrom(initial));
  const [errors, setErrors] = useState<ProfileDraftErrors>({});
  const [state, setState] = useState<SaveState>({ kind: 'editing' });

  function update<K extends keyof ProfileDraft>(field: K, value: ProfileDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setState({ kind: 'editing' });
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const check = checkProfileDraft(draft);

    if (!check.ok) {
      setErrors(check.errors);
      setState({
        error: 'Le profil n’est pas enregistré : corrigez les champs signalés.',
        kind: 'editing',
      });

      return;
    }

    setState({ kind: 'saving' });

    const result = await onSave(check.input);

    setState(result.ok ? { kind: 'saved' } : { error: result.error.message, kind: 'editing' });
  }

  return (
    <form className={styles['form']} noValidate onSubmit={(event) => void submit(event)}>
      {state.kind === 'editing' && <ErrorMessage>{state.error}</ErrorMessage>}
      <Field
        error={errors.experienceYears}
        hint="en années"
        inputMode="numeric"
        label="Expérience"
        max={MAX_EXPERIENCE_YEARS}
        min={0}
        onChange={(event) => {
          update('experienceYears', event.target.value);
        }}
        step={1}
        type="number"
        value={draft.experienceYears}
      />
      <CommunePicker
        error={errors.commune}
        onChange={(commune) => {
          update('commune', commune);
        }}
        search={searchCommunes}
        value={draft.commune}
      />
      <Choices
        labels={CONTRACT_TYPE_LABELS}
        legend="Contrats recherchés"
        onChange={(values) => {
          update('contractTypes', values);
        }}
        values={draft.contractTypes}
      />
      <Choices
        labels={WORK_MODE_LABELS}
        legend="Modes de travail acceptés"
        onChange={(values) => {
          update('workModes', values);
        }}
        values={draft.workModes}
      />
      <div className={styles['actions']}>
        {state.kind === 'saved' && (
          <p className={styles['saved']} role="status">
            Profil enregistré.
          </p>
        )}
        <Button disabled={state.kind === 'saving'} type="submit">
          {state.kind === 'saving' ? 'Enregistrement…' : 'Enregistrer le profil'}
        </Button>
      </div>
    </form>
  );
}

/** Cases à cocher ; aucune cochée : aucune préférence. */
function Choices<T extends string>({
  labels,
  legend,
  onChange,
  values,
}: Readonly<{
  labels: Readonly<Record<T, string>>;
  legend: string;
  onChange: (values: readonly T[]) => void;
  values: readonly T[];
}>) {
  const options = Object.keys(labels) as T[];

  return (
    <fieldset className={styles['choices']}>
      <legend className={styles['legend']}>{legend}</legend>
      {options.map((option) => (
        <label className={styles['choice']} key={option}>
          <input
            checked={values.includes(option)}
            onChange={(event) => {
              onChange(
                options.filter((other) =>
                  other === option ? event.target.checked : values.includes(other),
                ),
              );
            }}
            type="checkbox"
          />
          {labels[option]}
        </label>
      ))}
      <p className={styles['hint']}>Aucune case cochée : aucune préférence.</p>
    </fieldset>
  );
}
