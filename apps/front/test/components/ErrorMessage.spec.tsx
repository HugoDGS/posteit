import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ErrorMessage } from '../../src/components/ErrorMessage';

describe('ErrorMessage', () => {
  it('affiche le message comme une alerte', () => {
    render(<ErrorMessage>Identifiants incorrects.</ErrorMessage>);

    expect(screen.getByRole('alert')).toHaveTextContent('Identifiants incorrects.');
  });

  it("n'affiche rien sans message", () => {
    const { container } = render(<ErrorMessage />);

    expect(container).toBeEmptyDOMElement();
  });

  it("n'affiche rien pour un message vide", () => {
    const { container } = render(<ErrorMessage>{''}</ErrorMessage>);

    expect(container).toBeEmptyDOMElement();
  });
});
