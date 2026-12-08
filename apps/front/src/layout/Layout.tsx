import { Link, NavLink, Outlet } from 'react-router';

/** Mise en page commune : en-tête avec la navigation, puis la page courante. */
export function Layout() {
  return (
    <>
      <header>
        <Link to="/">Poste-it</Link>
        <nav aria-label="Navigation principale">
          <ul>
            <li>
              <NavLink to="/offres">Offres</NavLink>
            </li>
            <li>
              <NavLink to="/connexion">Connexion</NavLink>
            </li>
          </ul>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
