import { useEffect, useRef, useState } from 'react';

import type { ApiResult } from '../api/client';
import type { Offer, OfferStatus, RecruiterStatus } from '../api/offers';

import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import styles from './OfferStatusActions.module.css';

export interface OfferStatusActionsProps {
  readonly offer: Offer;
  /** Demande le changement à la gateway, qui rend l'offre à jour ou la raison du refus. */
  readonly onChangeStatus: (status: RecruiterStatus) => Promise<ApiResult<Offer>>;
}

const STATUS_LABELS: Readonly<Record<OfferStatus, string>> = {
  draft: 'Brouillon',
  expired: 'Expirée',
  filled: 'Pourvue',
  published: 'Publiée',
  suspended: 'Suspendue',
};

/** Les deux actions du recruteur, toutes deux sans retour arrière : d'où une confirmation. */
const ACTIONS: Readonly<Record<RecruiterStatus, { confirm: string; label: string }>> = {
  filled: {
    confirm: 'Marquer cette offre pourvue ? Elle n’acceptera plus de candidature.',
    label: 'Marquer pourvue',
  },
  published: {
    confirm: 'Publier cette offre ? Elle sera visible des candidats pendant 60 jours.',
    label: 'Publier',
  },
};

/**
 * Le statut d'une offre et ce que le recruteur peut en faire : publier un
 * brouillon, puis marquer pourvue l'offre publiée. Chaque action demande une
 * confirmation. Une offre publiée dont la date d'expiration est passée est
 * échue : elle n'est plus en ligne, et plus aucune action n'est possible.
 */
export function OfferStatusActions({ offer, onChangeStatus }: Readonly<OfferStatusActionsProps>) {
  const [current, setCurrent] = useState(offer);
  const [pending, setPending] = useState<RecruiterStatus>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const confirmButton = useRef<HTMLButtonElement>(null);
  const statusLine = useRef<HTMLParagraphElement>(null);
  const wasConfirming = useRef(false);
  const action = availableAction(current);

  // La confirmation prend le focus : au clavier, Entrée confirme, Tab mène à
  // Annuler. Quand elle se ferme, ses boutons disparaissent : le focus revient
  // sur le statut, que le lecteur d'écran lit, à jour, au lieu de retomber en
  // haut de la page.
  useEffect(() => {
    if (pending !== undefined) {
      wasConfirming.current = true;
      confirmButton.current?.focus();
    } else if (wasConfirming.current) {
      wasConfirming.current = false;
      statusLine.current?.focus();
    }
  }, [pending]);

  async function confirm() {
    if (pending === undefined) return;
    setBusy(true);
    const result = await onChangeStatus(pending);

    setBusy(false);
    setPending(undefined);
    if (result.ok) {
      setCurrent(result.data);
      setError(undefined);
    } else {
      setError(result.error.message);
    }
  }

  return (
    <div className={styles['actions']}>
      <p className={styles['status']} ref={statusLine} role="status" tabIndex={-1}>
        Statut : <strong>{statusText(current)}</strong>
      </p>
      {pending === undefined ? (
        action !== undefined && (
          <Button
            onClick={() => {
              setError(undefined);
              setPending(action);
            }}
          >
            {ACTIONS[action].label}
          </Button>
        )
      ) : (
        <div className={styles['confirm']}>
          <p>{ACTIONS[pending].confirm}</p>
          <Button disabled={busy} onClick={() => void confirm()} ref={confirmButton}>
            {busy ? 'Envoi…' : 'Confirmer'}
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              setPending(undefined);
            }}
            variant="secondary"
          >
            Annuler
          </Button>
        </div>
      )}
      <ErrorMessage>{error}</ErrorMessage>
    </div>
  );
}

/** L'action possible maintenant, s'il y en a une. */
function availableAction(offer: Offer): RecruiterStatus | undefined {
  if (offer.status === 'draft') return 'published';
  if (offer.status === 'published' && isOnline(offer)) return 'filled';

  return undefined;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'long' });
}

function isOnline(offer: Offer): boolean {
  return offer.expiresAt !== undefined && new Date(offer.expiresAt).getTime() > Date.now();
}

function statusText(offer: Offer): string {
  if (offer.status !== 'published' || offer.expiresAt === undefined) {
    return STATUS_LABELS[offer.status];
  }

  return isOnline(offer)
    ? `Publiée, en ligne jusqu’au ${formatDate(offer.expiresAt)}`
    : `Échue, hors ligne depuis le ${formatDate(offer.expiresAt)}`;
}
