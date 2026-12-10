import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '../../src/api/client';
import type { NewOffer, Offer } from '../../src/api/offers';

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

function savedAs(offer: NewOffer): ApiResult<Offer> {
  return {
    data: {
      ...offer,
      authorId: '6b17d8f55a4f89216edec419',
      companyId: '6b17d8f55a4f89216edec41a',
      createdAt: '2026-12-10T10:00:00.000Z',
      id: '6b17d8f55a4f89216edec41b',
      status: 'draft',
      updatedAt: '2026-12-10T10:00:00.000Z',
    },
    ok: true,
  };
}

describe('OfferForm', () => {
  it("n'envoie pas une saisie incomplète et signale les champs", async () => {
    const onSave = vi.fn<(offer: NewOffer) => Promise<ApiResult<Offer>>>();

    render(<OfferForm canSave onSave={onSave} suggestions={SUGGESTIONS} />);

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
    render(<OfferForm canSave onSave={vi.fn()} suggestions={SUGGESTIONS} />);

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Titre' }), 'D');

    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveAttribute('aria-invalid', 'false');
  });

  it('enregistre le brouillon, compétence souhaitée, puis le confirme', async () => {
    const onSave = vi.fn((offer: NewOffer) => Promise.resolve(savedAs(offer)));

    render(<OfferForm canSave onSave={onSave} suggestions={SUGGESTIONS} />);

    await fillValidOffer();
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

    expect(onSave).toHaveBeenCalledWith({
      contractType: 'cdi',
      description: 'Missions',
      location: { city: 'Lyon' },
      minExperienceYears: 0,
      skills: [{ id: 'nestjs', label: 'NestJS', mandatory: false }],
      title: 'Développeur·se back-end',
      workMode: 'hybrid',
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Brouillon « Développeur·se back-end » enregistré.',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Rédiger une autre offre' }));

    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('');
  });

  it('affiche la raison du refus du serveur et garde la saisie', async () => {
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

    render(<OfferForm canSave onSave={onSave} suggestions={SUGGESTIONS} />);

    await fillValidOffer();
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La description est trop imbriquée pour être nettoyée.',
    );
    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('Développeur·se back-end');
  });

  it("désactive l'enregistrement quand il n'est pas permis", () => {
    render(<OfferForm canSave={false} onSave={vi.fn()} suggestions={SUGGESTIONS} />);

    expect(screen.getByRole('button', { name: 'Enregistrer le brouillon' })).toBeDisabled();
  });
});
