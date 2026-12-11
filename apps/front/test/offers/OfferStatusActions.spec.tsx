import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '../../src/api/client';
import type { Offer, RecruiterStatus } from '../../src/api/offers';

import { OfferStatusActions } from '../../src/offers/OfferStatusActions';

const DAY_MS = 24 * 60 * 60 * 1000;

const DRAFT: Offer = {
  authorId: '6b17d8f55a4f89216edec419',
  companyId: '6b17d8f55a4f89216edec41a',
  contractType: 'cdi',
  createdAt: '2026-12-10T10:00:00.000Z',
  description: '## Missions',
  id: '6b17d8f55a4f89216edec41b',
  location: { city: 'Lyon' },
  minExperienceYears: 2,
  skills: [{ id: 'typescript', label: 'TypeScript', mandatory: true }],
  status: 'draft',
  title: 'Développeur·se back-end',
  updatedAt: '2026-12-10T10:00:00.000Z',
  workMode: 'hybrid',
};

type Change = (status: RecruiterStatus) => Promise<ApiResult<Offer>>;

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'long' });
}

/** L'offre publiée maintenant, en ligne pour `days` jours (négatif : échue). */
function published(days = 60): Offer {
  return {
    ...DRAFT,
    expiresAt: new Date(Date.now() + days * DAY_MS).toISOString(),
    publishedAt: new Date().toISOString(),
    status: 'published',
  };
}

describe('OfferStatusActions', () => {
  it('propose de publier un brouillon, après confirmation', async () => {
    const online = published();
    const onChangeStatus = vi.fn<Change>().mockResolvedValue({ data: online, ok: true });

    render(<OfferStatusActions offer={DRAFT} onChangeStatus={onChangeStatus} />);

    expect(screen.getByRole('status')).toHaveTextContent('Statut : Brouillon');
    await userEvent.click(screen.getByRole('button', { name: 'Publier' }));

    expect(screen.getByText(/visible des candidats pendant 60 jours/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmer' })).toHaveFocus();
    expect(onChangeStatus).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    expect(onChangeStatus).toHaveBeenCalledWith('published');
    expect(screen.getByRole('status')).toHaveTextContent(
      `Publiée, en ligne jusqu’au ${longDate(online.expiresAt ?? '')}`,
    );
    expect(screen.getByRole('button', { name: 'Marquer pourvue' })).toBeInTheDocument();
  });

  it('n’envoie rien quand on annule', async () => {
    const onChangeStatus = vi.fn<Change>();

    render(<OfferStatusActions offer={DRAFT} onChangeStatus={onChangeStatus} />);

    await userEvent.click(screen.getByRole('button', { name: 'Publier' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(onChangeStatus).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Publier' })).toBeInTheDocument();
  });

  it('marque pourvue une offre en ligne, puis ne propose plus rien', async () => {
    const onChangeStatus = vi
      .fn<Change>()
      .mockResolvedValue({ data: { ...published(), status: 'filled' }, ok: true });

    render(<OfferStatusActions offer={published()} onChangeStatus={onChangeStatus} />);

    await userEvent.click(screen.getByRole('button', { name: 'Marquer pourvue' }));
    expect(screen.getByText(/n’acceptera plus de candidature/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    expect(onChangeStatus).toHaveBeenCalledWith('filled');
    expect(screen.getByRole('status')).toHaveTextContent('Statut : Pourvue');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('montre une offre échue comme hors ligne, sans action', () => {
    const lapsed = published(-1);

    render(<OfferStatusActions offer={lapsed} onChangeStatus={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent(
      `Échue, hors ligne depuis le ${longDate(lapsed.expiresAt ?? '')}`,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('affiche la raison d’un refus et garde le statut', async () => {
    const onChangeStatus = vi.fn<Change>().mockResolvedValue({
      error: {
        kind: 'http',
        message: "L'offre a expiré : elle ne peut plus être marquée pourvue.",
        messages: ["L'offre a expiré : elle ne peut plus être marquée pourvue."],
        status: 400,
      },
      ok: false,
    });

    render(<OfferStatusActions offer={published()} onChangeStatus={onChangeStatus} />);

    await userEvent.click(screen.getByRole('button', { name: 'Marquer pourvue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    expect(screen.getByRole('alert')).toHaveTextContent('ne peut plus être marquée pourvue');
    expect(screen.getByRole('status')).toHaveTextContent(/^Statut : Publiée/);
  });

  it('ramène le focus sur le statut après « Confirmer », puis après « Annuler »', async () => {
    const onChangeStatus = vi.fn<Change>().mockResolvedValue({ data: published(), ok: true });

    render(<OfferStatusActions offer={DRAFT} onChangeStatus={onChangeStatus} />);

    await userEvent.click(screen.getByRole('button', { name: 'Publier' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    expect(screen.getByRole('status')).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Marquer pourvue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.getByRole('status')).toHaveFocus();
  });

  it('désactive « Confirmer » et « Annuler » pendant l’envoi', async () => {
    const sending = Promise.withResolvers<ApiResult<Offer>>();
    const onChangeStatus = vi.fn<Change>(() => sending.promise);

    render(<OfferStatusActions offer={DRAFT} onChangeStatus={onChangeStatus} />);

    await userEvent.click(screen.getByRole('button', { name: 'Publier' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    expect(screen.getByRole('button', { name: 'Envoi…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();

    sending.resolve({ data: published(), ok: true });

    expect(await screen.findByRole('button', { name: 'Marquer pourvue' })).toBeEnabled();
  });
});
