import type { RouteObject } from 'react-router';

import { Layout } from './layout/Layout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NewOfferPage } from './pages/NewOfferPage';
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
      { element: <NewOfferPage />, path: 'recrutement/offres/nouvelle' },
      { element: <NotFoundPage />, path: '*' },
    ],
    element: <Layout />,
    path: '/',
  },
];
