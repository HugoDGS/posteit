import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SelectField } from '../../src/components/SelectField';

const OPTIONS = [
  { label: 'CDI', value: 'cdi' },
  { label: 'Stage', value: 'internship' },
];

describe('SelectField', () => {
  it('propose le choix vide puis les options', () => {
    render(<SelectField label="Contrat" options={OPTIONS} placeholder="Choisir…" />);

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Choisir…',
      'CDI',
      'Stage',
    ]);
  });

  it('transmet le choix', async () => {
    const onChange = vi.fn();

    render(<SelectField label="Contrat" onChange={onChange} options={OPTIONS} />);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Contrat' }), 'Stage');

    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByRole('combobox', { name: 'Contrat' })).toHaveValue('internship');
  });

  it("relie l'erreur à la liste", () => {
    render(<SelectField error="Choisissez un contrat." label="Contrat" options={OPTIONS} />);

    const select = screen.getByRole('combobox', { name: 'Contrat' });

    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select).toHaveAccessibleDescription('Choisissez un contrat.');
  });
});
