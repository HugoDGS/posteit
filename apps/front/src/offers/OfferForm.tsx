import { type SubmitEvent, useState } from 'react';

import type { ApiResult } from '../api/client';
import type { NewOffer, Offer, RecruiterStatus } from '../api/offers';
import type { SkillOption } from './SkillsPicker';

import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { Field } from '../components/Field';
import { SelectField } from '../components/SelectField';
import { characterCount } from './character-count';
import { DescriptionField } from './DescriptionField';
import {
  checkOfferDraft,
  CONTRACT_TYPE_LABELS,
  EMPTY_DRAFT,
  MAX_EXPERIENCE_YEARS,
  MAX_TITLE_LENGTH,
  type OfferDraft,
  type OfferDraftErrors,
  WORK_MODE_LABELS,
} from './offer-form';
import styles from './OfferForm.module.css';
import { OfferStatusActions } from './OfferStatusActions';
import { SkillsPicker } from './SkillsPicker';

export interface OfferFormProps {
  /** `false` désactive l'enregistrement, par exemple sans connexion. */
  readonly canSave: boolean;
  /** Publie l'offre enregistrée, puis la marque pourvue (#61). */
  readonly onChangeStatus: (offerId: string, status: RecruiterStatus) => Promise<ApiResult<Offer>>;
  readonly onSave: (offer: NewOffer) => Promise<ApiResult<Offer>>;
  readonly suggestions: readonly SkillOption[];
}

type SaveState =
  | { readonly error?: string; readonly kind: 'editing' }
  | { readonly kind: 'saved'; readonly offer: Offer }
  | { readonly kind: 'saving' };

const CONTRACT_OPTIONS = Object.entries(CONTRACT_TYPE_LABELS).map(([value, label]) => ({
  label,
  value,
}));
const WORK_MODE_OPTIONS = Object.entries(WORK_MODE_LABELS).map(([value, label]) => ({
  label,
  value,
}));

/**
 * Rédaction d'une offre en brouillon. La saisie est vérifiée avant l'envoi,
 * avec les limites du service offer ; un refus du serveur s'affiche en haut.
 * Une fois le brouillon enregistré, le formulaire laisse place à la
 * confirmation : renvoyer la même saisie créerait un second brouillon.
 */
export function OfferForm({
  canSave,
  onChangeStatus,
  onSave,
  suggestions,
}: Readonly<OfferFormProps>) {
  const [draft, setDraft] = useState<OfferDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<OfferDraftErrors>({});
  const [state, setState] = useState<SaveState>({ kind: 'editing' });

  function update<K extends keyof OfferDraft>(field: K, value: OfferDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const check = checkOfferDraft(draft);

    if (!check.ok) {
      setErrors(check.errors);
      setState({
        error: 'L’offre n’est pas enregistrée : corrigez les champs signalés.',
        kind: 'editing',
      });

      return;
    }

    setErrors({});
    setState({ kind: 'saving' });

    const result = await onSave(check.offer);

    setState(
      result.ok
        ? { kind: 'saved', offer: result.data }
        : { error: result.error.message, kind: 'editing' },
    );
  }

  function restart() {
    setDraft(EMPTY_DRAFT);
    setErrors({});
    setState({ kind: 'editing' });
  }

  if (state.kind === 'saved') {
    return (
      <div className={styles['saved']}>
        <p role="status">Brouillon « {state.offer.title} » enregistré.</p>
        <OfferStatusActions
          offer={state.offer}
          onChangeStatus={(status) => onChangeStatus(state.offer.id, status)}
        />
        <Button onClick={restart} variant="secondary">
          Rédiger une autre offre
        </Button>
      </div>
    );
  }

  const isSaving = state.kind === 'saving';

  return (
    <form className={styles['form']} noValidate onSubmit={(event) => void submit(event)}>
      {state.kind === 'editing' && <ErrorMessage>{state.error}</ErrorMessage>}
      <Field
        error={errors.title}
        hint={`${characterCount(draft.title)} / ${MAX_TITLE_LENGTH}`}
        label="Titre"
        onChange={(event) => {
          update('title', event.target.value);
        }}
        value={draft.title}
      />
      <Field
        autoComplete="address-level2"
        error={errors.city}
        label="Ville"
        onChange={(event) => {
          update('city', event.target.value);
        }}
        value={draft.city}
      />
      <div className={styles['row']}>
        <SelectField
          error={errors.contractType}
          label="Contrat"
          onChange={(event) => {
            update('contractType', event.target.value as OfferDraft['contractType']);
          }}
          options={CONTRACT_OPTIONS}
          placeholder="Choisir…"
          value={draft.contractType}
        />
        <SelectField
          error={errors.workMode}
          label="Mode de travail"
          onChange={(event) => {
            update('workMode', event.target.value as OfferDraft['workMode']);
          }}
          options={WORK_MODE_OPTIONS}
          placeholder="Choisir…"
          value={draft.workMode}
        />
        <Field
          error={errors.minExperienceYears}
          hint="en années"
          inputMode="numeric"
          label="Expérience minimale"
          max={MAX_EXPERIENCE_YEARS}
          min={0}
          onChange={(event) => {
            update('minExperienceYears', event.target.value);
          }}
          step={1}
          type="number"
          value={draft.minExperienceYears}
        />
      </div>
      <SkillsPicker
        error={errors.skills}
        onChange={(skills) => {
          update('skills', skills);
        }}
        suggestions={suggestions}
        value={draft.skills}
      />
      <DescriptionField
        error={errors.description}
        onChange={(description) => {
          update('description', description);
        }}
        value={draft.description}
      />
      <div className={styles['actions']}>
        <Button disabled={!canSave || isSaving} type="submit">
          {isSaving ? 'Enregistrement…' : 'Enregistrer le brouillon'}
        </Button>
      </div>
    </form>
  );
}
