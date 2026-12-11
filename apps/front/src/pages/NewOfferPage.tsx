import { api } from '../api/client';
import { changeOfferStatus, createOffer } from '../api/offers';
import { useAccessToken } from '../auth/access-token';
import { OfferForm } from '../offers/OfferForm';
import { SKILL_SUGGESTIONS } from '../offers/skill-suggestions';
import styles from './NewOfferPage.module.css';

/** Rédaction d'une offre en brouillon, pour l'entreprise du recruteur connecté. */
export function NewOfferPage() {
  const token = useAccessToken();

  return (
    <>
      <div className={styles['title']}>
        <h1>Nouvelle offre</h1>
        <span className={styles['badge']}>Brouillon</span>
      </div>
      {token === undefined && (
        <p className={styles['notice']}>
          Connectez-vous en tant que recruteur pour enregistrer une offre.
        </p>
      )}
      <OfferForm
        canSave={token !== undefined}
        onChangeStatus={(offerId, status) =>
          changeOfferStatus(api, offerId, status, { token: token ?? '' })
        }
        onSave={(offer) => createOffer(api, offer, { token: token ?? '' })}
        suggestions={SKILL_SUGGESTIONS}
      />
    </>
  );
}
