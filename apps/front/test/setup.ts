// Ajoute à expect les assertions du DOM (toBeInTheDocument, toHaveTextContent…).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library ne vide le DOM seul que si les globales de Vitest sont
// activées : sans cela, chaque test verrait le rendu des précédents.
afterEach(() => {
  cleanup();
});
