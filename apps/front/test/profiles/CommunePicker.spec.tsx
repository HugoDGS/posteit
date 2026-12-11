import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '../../src/api/client';
import type { Commune } from '../../src/api/profiles';

import { CommunePicker } from '../../src/profiles/CommunePicker';

const LYON: Commune = { department: '69', inseeCode: '69123', name: 'Lyon' };
const SAINT_DENIS_93: Commune = { department: '93', inseeCode: '93066', name: 'Saint-Denis' };
const SAINT_DENIS_974: Commune = { department: '974', inseeCode: '97411', name: 'Saint-Denis' };

type Search = (query: string, signal: AbortSignal) => Promise<ApiResult<readonly Commune[]>>;

function found(communes: readonly Commune[]): ReturnType<Search> {
  return Promise.resolve({ data: communes, ok: true });
}

/** Recherche qui ne répond qu'une fois annulée : la frappe suivante doit l'annuler. */
function pendingSearch(signals: AbortSignal[]): Search {
  return (_, signal) => {
    signals.push(signal);

    return new Promise((resolve) => {
      signal.addEventListener('abort', () => {
        resolve({ error: { kind: 'aborted', message: 'annulée' }, ok: false });
      });
    });
  };
}

const unreachable: Search = () =>
  Promise.resolve({
    error: { kind: 'network', message: 'Le serveur est injoignable.' },
    ok: false,
  });

/** Le sélecteur avec son état, comme dans le formulaire. */
function Picker({
  initial,
  onChange,
  search,
}: Readonly<{ initial?: Commune; onChange?: (commune?: Commune) => void; search: Search }>) {
  const [commune, setCommune] = useState(initial);

  return (
    <CommunePicker
      onChange={(next) => {
        setCommune(next);
        onChange?.(next);
      }}
      search={search}
      value={commune}
    />
  );
}

describe('CommunePicker', () => {
  it('cherche à partir de 2 caractères et rend la commune choisie', async () => {
    const search = vi.fn<Search>(() => found([LYON]));
    const onChange = vi.fn();

    render(<Picker onChange={onChange} search={search} />);
    await userEvent.type(screen.getByRole('combobox', { name: 'Commune' }), 'l');
    expect(search).not.toHaveBeenCalled();

    await userEvent.type(screen.getByRole('combobox'), 'y');
    await userEvent.click(await screen.findByRole('option', { name: /Lyon/ }));

    expect(search).toHaveBeenLastCalledWith('ly', expect.any(AbortSignal));
    expect(onChange).toHaveBeenLastCalledWith(LYON);
    expect(screen.getByText('Commune choisie : Lyon (69).')).toBeInTheDocument();
  });

  it('distingue les homonymes par leur département', async () => {
    render(<Picker search={() => found([SAINT_DENIS_93, SAINT_DENIS_974])} />);
    await userEvent.type(screen.getByRole('combobox'), 'saint-denis');

    const options = await screen.findAllByRole('option');

    expect(options.map((option) => option.textContent)).toEqual([
      'Saint-Denis 93',
      'Saint-Denis 974',
    ]);
    await userEvent.click(screen.getByRole('option', { name: 'Saint-Denis 974' }));
    expect(screen.getByText('Commune choisie : Saint-Denis (974).')).toBeInTheDocument();
  });

  it('annule la recherche précédente à chaque frappe', async () => {
    const signals: AbortSignal[] = [];

    render(<Picker search={pendingSearch(signals)} />);
    await userEvent.type(screen.getByRole('combobox'), 'lyo');

    await waitFor(() => {
      expect(signals).toHaveLength(2);
    });
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
  });

  it('montre la commune déjà enregistrée', async () => {
    render(<Picker initial={LYON} search={() => found([LYON])} />);

    expect(screen.getByRole('combobox')).toHaveValue('Lyon');
    expect(await screen.findByText('Commune choisie : Lyon (69).')).toBeInTheDocument();
  });

  it('garde la commune choisie parmi les options, même absente de la recherche', async () => {
    render(<Picker initial={SAINT_DENIS_974} search={() => found([SAINT_DENIS_93])} />);
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.keyboard('{ArrowDown}');

    expect(await screen.findByRole('option', { name: 'Saint-Denis 974' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Saint-Denis 93' })).toBeInTheDocument();
  });

  it('affiche l’erreur de la gateway', async () => {
    render(<Picker search={unreachable} />);
    await userEvent.type(screen.getByRole('combobox'), 'ly');

    expect(await screen.findByText('Le serveur est injoignable.')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true');
  });
});
