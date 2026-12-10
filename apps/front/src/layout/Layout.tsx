import { Link, NavLink, Outlet } from 'react-router';

import styles from './Layout.module.css';

/** Mise en page commune : en-tête avec la navigation, puis la page courante. */
export function Layout() {
  return (
    <>
      <header className={styles['header']}>
        <Link className={styles['brand']} to="/">
          Poste-it
        </Link>
        <nav aria-label="Navigation principale">
          <ul className={styles['links']}>
            <li>
              <NavLink className={styles['link']} to="/offres">
                Offres
              </NavLink>
            </li>
            <li>
              <NavLink className={styles['link']} to="/connexion">
                Connexion
              </NavLink>
            </li>
          </ul>
        </nav>
      </header>
      <main className={styles['main']}>
        <Outlet />
      </main>
    </>
  );
}
