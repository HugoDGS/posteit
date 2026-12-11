import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProfilePage } from '../../src/pages/ProfilePage';

const token = vi.hoisted((): { current: string | undefined } => ({ current: 'jeton' }));

vi.mock('../../src/auth/access-token', () => ({ useAccessToken: () => token.current }));

const fetchMock = vi.fn<typeof fetch>();

/** Répond au profil par `profile`, au CV par un 404 (pas encore de CV), aux communes par []. */
function respond(profile: () => Promise<Response>) {
  fetchMock.mockImplementation((input) => {
    // Le client de l'application appelle toujours fetch avec une URL en chaîne.
    const path = new URL(input as string).pathname;

    if (path === '/profiles/me') return profile();
    if (path === '/profiles/me/cv') {
      return Promise.resolve(Response.json({ message: 'Pas de CV.' }, { status: 404 }));
    }

    return Promise.resolve(Response.json([]));
  });
}

beforeEach(() => {
  token.current = 'jeton';
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('ProfilePage', () => {
  it('demande de se connecter, sans appeler la gateway', () => {
    token.current = undefined;
    render(<ProfilePage />);

    expect(screen.getByText(/Connectez-vous en tant que candidat/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('part d’un formulaire vide quand le candidat n’a pas de profil (404)', async () => {
    respond(() => Promise.resolve(Response.json({ message: 'Pas de profil.' }, { status: 404 })));
    render(<ProfilePage />);

    expect(await screen.findByRole('spinbutton', { name: 'Expérience' })).toHaveValue(0);
    expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get('Authorization')).toBe(
      'Bearer jeton',
    );
  });

  it('reprend le profil enregistré', async () => {
    respond(() =>
      Promise.resolve(
        Response.json({
          contractTypes: ['cdd'],
          experienceYears: 7,
          location: {
            city: 'Lyon',
            coordinates: { latitude: 45.8, longitude: 4.8 },
            inseeCode: '69123',
          },
          skills: [],
          updatedAt: '2026-12-11T10:00:00.000Z',
          workModes: [],
        }),
      ),
    );
    render(<ProfilePage />);

    expect(await screen.findByRole('spinbutton', { name: 'Expérience' })).toHaveValue(7);
    expect(screen.getByRole('checkbox', { name: 'CDD' })).toBeChecked();
    expect(screen.getByText('Commune choisie : Lyon (69).')).toBeInTheDocument();
    expect(await screen.findByText('Aucun CV déposé.')).toBeInTheDocument();
  });

  it('affiche l’erreur quand le profil ne se charge pas', async () => {
    respond(() => Promise.reject(new TypeError('Failed to fetch')));
    render(<ProfilePage />);

    expect(await screen.findByText(/Le serveur est injoignable/)).toBeInTheDocument();
  });
});
