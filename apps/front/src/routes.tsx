import type { RouteObject } from 'react-router';

import { Layout } from './layout/Layout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OffersPage } from './pages/OffersPage';

/**
 * Routes de l'application, toutes dans la mise en page commune. Elles sont
 * séparées du routeur pour que les tests les montent dans un routeur en mémoire.
 */
export const routes: RouteObject[] = [
  {
    children: [
      { element: <HomePage />, index: true },
      { element: <OffersPage />, path: 'offres' },
      { element: <LoginPage />, path: 'connexion' },
      {
        // Chargée à l'ouverture : React Aria et react-markdown ne pèsent pas sur les autres pages.
        lazy: async () => {
          const { NewOfferPage } = await import('./pages/NewOfferPage');

          return { Component: NewOfferPage };
        },
        path: 'recrutement/offres/nouvelle',
      },
      {
        // Chargée à l'ouverture, comme la rédaction d'une offre (React Aria).
        lazy: async () => {
          const { ProfilePage } = await import('./pages/ProfilePage');

          return { Component: ProfilePage };
        },
        path: 'candidat/profil',
      },
      { element: <NotFoundPage />, path: '*' },
    ],
    element: <Layout />,
    // Affiché au premier chargement, le temps qu'une page chargée à l'ouverture arrive.
    hydrateFallbackElement: <p role="status">Chargement…</p>,
    path: '/',
  },
];
