import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DescriptionField, MAX_DESCRIPTION_LENGTH } from '../../src/offers/DescriptionField';

interface EditorProps {
  readonly error?: string;
  readonly initial?: string;
  readonly onChange?: (value: string) => void;
}

/** Le champ avec son état, comme dans le formulaire. */
function Editor({ error, initial = '', onChange }: Readonly<EditorProps>) {
  const [value, setValue] = useState(initial);

  return (
    <DescriptionField
      error={error}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      value={value}
    />
  );
}

describe('DescriptionField', () => {
  it('transmet la saisie et la compte', async () => {
    const onChange = vi.fn();

    render(<Editor onChange={onChange} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Description' }), '# Poste');

    expect(onChange).toHaveBeenLastCalledWith('# Poste');
    expect(screen.getByText(/^7 \/ 10.000$/)).toBeInTheDocument();
  });

  it('compte un emoji pour un caractère, comme le serveur', () => {
    render(<Editor initial="🚀🚀" />);

    expect(screen.getByText(/^2 \/ 10.000$/)).toBeInTheDocument();
  });

  it('affiche le Markdown rendu dans l’onglet Aperçu', async () => {
    render(<Editor initial={'## Missions\n\n- Concevoir les API'} />);

    await userEvent.click(screen.getByRole('tab', { name: 'Aperçu' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Missions' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Description' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Écrire' }));

    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue(
      '## Missions\n\n- Concevoir les API',
    );
  });

  it('signale un aperçu vide', async () => {
    render(<Editor />);

    await userEvent.click(screen.getByRole('tab', { name: 'Aperçu' }));

    expect(screen.getByText('Rien à afficher pour l’instant.')).toBeInTheDocument();
  });

  it('signale une description trop longue sans la couper', () => {
    const long = 'a'.repeat(MAX_DESCRIPTION_LENGTH + 1);

    render(<Editor initial={long} />);

    const textbox = screen.getByRole('textbox', { name: 'Description' });

    expect(textbox).toHaveValue(long);
    expect(textbox).toHaveAttribute('aria-invalid', 'true');
    expect(textbox).toHaveAccessibleDescription(/dépasse 10.000 caractères/);
  });

  it("affiche l'erreur reçue et la relie au champ", () => {
    render(<Editor error="La description ne peut pas être vide." />);

    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveAccessibleDescription(
      /La description ne peut pas être vide\./,
    );
  });
});
