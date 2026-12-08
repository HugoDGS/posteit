import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '../src/App';

describe('App', () => {
  it("affiche l'accueil à la racine du site", () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Poste-it' })).toBeInTheDocument();
  });
});
