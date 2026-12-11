import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '../../src/api/client';
import type { Commune, Profile, ProfileInput } from '../../src/api/profiles';

import { ProfileForm } from '../../src/profiles/ProfileForm';

const LYON: Commune = { department: '69', inseeCode: '69123', name: 'Lyon' };
const SAVED: Profile = {
  contractTypes: ['cdi'],
  experienceYears: 2,
  location: { city: 'Lyon', coordinates: { latitude: 45.8, longitude: 4.8 }, inseeCode: '69123' },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  updatedAt: '2026-12-11T10:00:00.000Z',
  workModes: [],
};

type Save = (profile: ProfileInput) => Promise<ApiResult<Profile>>;

const saved: Save = () => Promise.resolve({ data: SAVED, ok: true });
const searchLyon = () => Promise.resolve<ApiResult<readonly Commune[]>>({ data: [LYON], ok: true });

function renderForm(onSave: Save, initial?: Profile) {
  render(<ProfileForm initial={initial} onSave={onSave} searchCommunes={searchLyon} />);
}

describe('ProfileForm', () => {
  it('crée un premier profil avec la commune choisie et les cases cochées', async () => {
    const onSave = vi.fn(saved);

    renderForm(onSave);
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Expérience' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Expérience' }), '3');
    await userEvent.type(screen.getByRole('combobox', { name: 'Commune' }), 'ly');
    await userEvent.click(await screen.findByRole('option', { name: /Lyon/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Stage' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Télétravail' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));

    expect(onSave).toHaveBeenCalledWith({
      contractTypes: ['internship'],
      experienceYears: 3,
      inseeCode: '69123',
      skills: [],
      workModes: ['remote'],
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Profil enregistré.');
  });

  it('modifie le profil enregistré sans perdre ses compétences', async () => {
    const onSave = vi.fn(saved);

    renderForm(onSave, SAVED);
    await userEvent.click(screen.getByRole('checkbox', { name: 'CDI' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));

    expect(onSave).toHaveBeenCalledWith({
      contractTypes: [],
      experienceYears: 2,
      inseeCode: '69123',
      skills: SAVED.skills,
      workModes: [],
    });
  });

  it('signale les champs à corriger sans rien envoyer', async () => {
    const onSave = vi.fn(saved);

    renderForm(onSave);
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Choisissez votre commune dans la liste.')).toBeInTheDocument();
    expect(screen.getByText(/corrigez les champs signalés/)).toBeInTheDocument();
  });

  it('affiche le refus du serveur', async () => {
    renderForm(
      () =>
        Promise.resolve({
          error: {
            kind: 'http',
            message: 'Commune inconnue.',
            messages: ['Commune inconnue.'],
            status: 400,
          },
          ok: false,
        }),
      SAVED,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));

    expect(await screen.findByText('Commune inconnue.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
