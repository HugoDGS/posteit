import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Field } from '../../src/components/Field';

describe('Field', () => {
  it('relie le libellé au champ', () => {
    render(<Field label="E-mail" type="email" />);

    expect(screen.getByLabelText('E-mail')).toHaveAttribute('type', 'email');
  });

  it('transmet la saisie', async () => {
    render(<Field label="Ville" />);
    const input = screen.getByLabelText('Ville');

    await userEvent.type(input, 'Lyon');

    expect(input).toHaveValue('Lyon');
  });

  it("sans erreur, le champ n'est ni marqué invalide ni relié à un message", () => {
    render(<Field label="Ville" />);

    const input = screen.getByLabelText('Ville');

    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("affiche l'erreur et la relie au champ", () => {
    render(<Field error="Ce champ est obligatoire." label="Ville" />);
    const input = screen.getByLabelText('Ville');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Ce champ est obligatoire.');
    expect(screen.getByRole('alert')).toHaveTextContent('Ce champ est obligatoire.');
  });

  it("relie l'aide et l'erreur au champ", () => {
    render(<Field error="Trop long." hint="121 / 120" label="Titre" />);

    expect(screen.getByLabelText('Titre')).toHaveAccessibleDescription('121 / 120 Trop long.');
  });
});
