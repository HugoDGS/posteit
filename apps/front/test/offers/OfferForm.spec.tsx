import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '../../src/api/client';
import type { NewOffer, Offer, RecruiterStatus } from '../../src/api/offers';

import { OfferForm } from '../../src/offers/OfferForm';

const SUGGESTIONS = [
  { id: 'nestjs', label: 'NestJS' },
  { id: 'typescript', label: 'TypeScript' },
];

async function fillValidOffer() {
  await userEvent.type(screen.getByRole('textbox', { name: 'Titre' }), 'Développeur·se back-end');
  await userEvent.type(screen.getByRole('textbox', { name: 'Ville' }), 'Lyon');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Contrat' }), 'CDI');
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Mode de travail' }),
    'Hybride',
  );
  await userEvent.type(screen.getByRole('combobox', { name: 'Compétences' }), 'Nest');
  await userEvent.click(screen.getByRole('option', { name: 'NestJS' }));
  await userEvent.keyboard('{Escape}');
  await userEvent.type(screen.getByRole('textbox', { name: 'Description' }), 'Missions');
}

// Remplir tout le formulaire en simulant les frappes prend moins d'une seconde
// en local, mais a dépassé les 5 s par défaut en CI, où les tests de tous les
// paquets tournent en même temps.
const FILL_TIMEOUT_MS = 15_000;

/** Ce que le formulaire envoie après fillValidOffer(). */
const FILLED_OFFER: NewOffer = {
  contractType: 'cdi',
  description: 'Missions',
  location: { city: 'Lyon' },
  minExperienceYears: 0,
  skills: [{ id: 'nestjs', label: 'NestJS', mandatory: false }],
  title: 'Développeur·se back-end',
  workMode: 'hybrid',
};

function savedAs(offer: NewOffer): ApiResult<Offer> {
  return { data: savedOffer(offer), ok: true };
}

/** L'offre que la gateway rend pour cette saisie, en brouillon. */
function savedOffer(offer: NewOffer): Offer {
  return {
    ...offer,
    authorId: '6b17d8f55a4f89216edec419',
    companyId: '6b17d8f55a4f89216edec41a',
    createdAt: '2026-12-10T10:00:00.000Z',
    id: '6b17d8f55a4f89216edec41b',
    status: 'draft',
    updatedAt: '2026-12-10T10:00:00.000Z',
  };
}

describe('OfferForm', () => {
  it("n'envoie pas une saisie incomplète et signale les champs", async () => {
    const onSave = vi.fn<(offer: NewOffer) => Promise<ApiResult<Offer>>>();

    render(
      <OfferForm canSave onChangeStatus={vi.fn()} onSave={onSave} suggestions={SUGGESTIONS} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/corrigez les champs signalés/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveAccessibleDescription(
      /Le titre est obligatoire\./,
    );
    expect(screen.getByRole('combobox', { name: 'Compétences' })).toHaveAccessibleDescription(
      /Ajoutez au moins une compétence\./,
    );
  });

  it("retire l'erreur d'un champ dès qu'on le corrige", async () => {
    render(
      <OfferForm canSave onChangeStatus={vi.fn()} onSave={vi.fn()} suggestions={SUGGESTIONS} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Titre' }), 'D');

    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveAttribute('aria-invalid', 'false');
  });

  it(
    'enregistre le brouillon, compétence souhaitée, puis le confirme',
    async () => {
      const onSave = vi.fn((offer: NewOffer) => Promise.resolve(savedAs(offer)));

      render(
        <OfferForm canSave onChangeStatus={vi.fn()} onSave={onSave} suggestions={SUGGESTIONS} />,
      );

      await fillValidOffer();
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

      expect(onSave).toHaveBeenCalledWith(FILLED_OFFER);
      expect(
        await screen.findByText('Brouillon « Développeur·se back-end » enregistré.'),
      ).toHaveAttribute('role', 'status');

      await userEvent.click(screen.getByRole('button', { name: 'Rédiger une autre offre' }));

      expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('');
    },
    FILL_TIMEOUT_MS,
  );

  it(
    'propose de publier le brouillon qu’on vient d’enregistrer',
    async () => {
      const onSave = vi.fn((offer: NewOffer) => Promise.resolve(savedAs(offer)));
      const onChangeStatus = vi.fn((_offerId: string, _status: RecruiterStatus) =>
        Promise.resolve<ApiResult<Offer>>({
          data: {
            ...savedOffer(FILLED_OFFER),
            expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
            status: 'published',
          },
          ok: true,
        }),
      );

      render(
        <OfferForm
          canSave
          onChangeStatus={onChangeStatus}
          onSave={onSave}
          suggestions={SUGGESTIONS}
        />,
      );

      await fillValidOffer();
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Publier' }));
      await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

      expect(onChangeStatus).toHaveBeenCalledWith('6b17d8f55a4f89216edec41b', 'published');
      expect(screen.getByText(/^Statut :/)).toHaveTextContent(/Publiée, en ligne jusqu’au/);
    },
    FILL_TIMEOUT_MS,
  );

  it(
    'affiche la raison du refus du serveur et garde la saisie',
    async () => {
      const onSave = vi.fn(() =>
        Promise.resolve<ApiResult<Offer>>({
          error: {
            kind: 'http',
            message: 'La description est trop imbriquée pour être nettoyée.',
            messages: ['La description est trop imbriquée pour être nettoyée.'],
            status: 400,
          },
          ok: false,
        }),
      );

      render(
        <OfferForm canSave onChangeStatus={vi.fn()} onSave={onSave} suggestions={SUGGESTIONS} />,
      );

      await fillValidOffer();
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'La description est trop imbriquée pour être nettoyée.',
      );
      expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('Développeur·se back-end');
    },
    FILL_TIMEOUT_MS,
  );

  it("désactive l'enregistrement quand il n'est pas permis", () => {
    render(
      <OfferForm
        canSave={false}
        onChangeStatus={vi.fn()}
        onSave={vi.fn()}
        suggestions={SUGGESTIONS}
      />,
    );

    expect(screen.getByRole('button', { name: 'Enregistrer le brouillon' })).toBeDisabled();
  });
});
