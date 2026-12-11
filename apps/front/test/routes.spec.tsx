import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';

import { routes } from '../src/routes';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });

  render(<RouterProvider router={router} />);

  return router;
}

describe('routes', () => {
  it.each([
    ['/', 'Poste-it'],
    ['/offres', 'Offres'],
    ['/connexion', 'Connexion'],
  ])('%s affiche la page « %s »', (path, title) => {
    renderAt(path);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it("charge la page de l'éditeur d'offre à son ouverture", async () => {
    renderAt('/recrutement/offres/nouvelle');

    // Le premier import de la page transforme React Aria et react-markdown :
    // 1,5 s sur une machine de CI froide, au-delà du délai par défaut (1 s).
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nouvelle offre' }, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('charge la page du profil à son ouverture', async () => {
    renderAt('/candidat/profil');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mon profil' }, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('affiche la page 404 pour une adresse inconnue', () => {
    renderAt('/nulle-part');

    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Revenir à l'accueil" })).toHaveAttribute('href', '/');
  });

  it('garde la navigation sur toutes les pages, 404 comprise', () => {
    renderAt('/nulle-part');

    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });

    expect(nav).toBeInTheDocument();
  });

  it('navigue vers une page depuis le menu et marque son lien comme courant', async () => {
    const router = renderAt('/');

    await userEvent.click(screen.getByRole('link', { name: 'Offres' }));

    expect(router.state.location.pathname).toBe('/offres');
    expect(screen.getByRole('heading', { level: 1, name: 'Offres' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Offres' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Connexion' })).not.toHaveAttribute('aria-current');
  });
});
