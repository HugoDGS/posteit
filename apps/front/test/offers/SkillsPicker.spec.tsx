import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { OfferSkill } from '../../src/api/offers';

import { MAX_SKILLS, type SkillOption, SkillsPicker } from '../../src/offers/SkillsPicker';

const SUGGESTIONS: readonly SkillOption[] = [
  { id: 'nestjs', label: 'NestJS' },
  { id: 'reseaux', label: 'Réseaux' },
  { id: 'typescript', label: 'TypeScript' },
];

interface PickerProps {
  readonly error?: string;
  readonly initial?: readonly OfferSkill[];
  readonly onChange?: (skills: readonly OfferSkill[]) => void;
}

function chosenTags() {
  return within(screen.getByRole('grid', { name: 'Compétences choisies' })).queryAllByRole('row');
}

/** Le sélecteur avec son état, comme dans le formulaire. */
function Picker({ error, initial = [], onChange }: Readonly<PickerProps>) {
  const [skills, setSkills] = useState(initial);

  return (
    <SkillsPicker
      error={error}
      onChange={(next) => {
        setSkills(next);
        onChange?.(next);
      }}
      suggestions={SUGGESTIONS}
      value={skills}
    />
  );
}

describe('SkillsPicker', () => {
  it('ajoute une compétence choisie dans la liste, souhaitée par défaut', async () => {
    const onChange = vi.fn();

    render(<Picker onChange={onChange} />);

    await userEvent.type(screen.getByRole('combobox', { name: 'Compétences' }), 'Type');
    await userEvent.click(screen.getByRole('option', { name: 'TypeScript' }));

    expect(onChange).toHaveBeenLastCalledWith([
      { id: 'typescript', label: 'TypeScript', mandatory: false },
    ]);
    // La liste reste ouverte pour enchaîner les ajouts, sans la compétence prise.
    expect(screen.queryByRole('option', { name: 'TypeScript' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Compétences' })).toHaveValue('');

    await userEvent.keyboard('{Escape}');

    expect(chosenTags()).toHaveLength(1);
    expect(chosenTags().at(0)).toHaveAccessibleName('TypeScript, souhaitée');
  });

  it('trouve une compétence sans tenir compte des accents ni de la casse', async () => {
    render(<Picker />);

    await userEvent.type(screen.getByRole('combobox', { name: 'Compétences' }), 'reseau');

    expect(screen.getByRole('option', { name: 'Réseaux' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'NestJS' })).not.toBeInTheDocument();
  });

  it('ne propose plus une compétence déjà choisie', async () => {
    render(<Picker initial={[{ id: 'nestjs', label: 'NestJS', mandatory: false }]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Afficher les compétences/ }));

    expect(screen.queryByRole('option', { name: 'NestJS' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'TypeScript' })).toBeInTheDocument();
  });

  it('rend une compétence obligatoire quand on la sélectionne, puis souhaitée à nouveau', async () => {
    const onChange = vi.fn();

    render(
      <Picker
        initial={[{ id: 'nestjs', label: 'NestJS', mandatory: false }]}
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole('row', { name: /^NestJS/ }));

    expect(onChange).toHaveBeenLastCalledWith([{ id: 'nestjs', label: 'NestJS', mandatory: true }]);
    expect(chosenTags().at(0)).toHaveAccessibleName('NestJS, obligatoire');

    await userEvent.click(screen.getByRole('row', { name: /^NestJS/ }));

    expect(onChange).toHaveBeenLastCalledWith([
      { id: 'nestjs', label: 'NestJS', mandatory: false },
    ]);
  });

  it('retire une compétence avec son bouton', async () => {
    const onChange = vi.fn();

    render(
      <Picker
        initial={[
          { id: 'nestjs', label: 'NestJS', mandatory: true },
          { id: 'typescript', label: 'TypeScript', mandatory: false },
        ]}
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^Retirer NestJS/ }));

    expect(onChange).toHaveBeenLastCalledWith([
      { id: 'typescript', label: 'TypeScript', mandatory: false },
    ]);
    // La liste reste ouverte pour enchaîner les ajouts, sans la compétence prise.
    expect(screen.queryByRole('option', { name: 'TypeScript' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Compétences' })).toHaveValue('');

    await userEvent.keyboard('{Escape}');

    expect(chosenTags()).toHaveLength(1);
  });

  it(`désactive l'ajout à ${MAX_SKILLS} compétences`, () => {
    const full = Array.from({ length: MAX_SKILLS }, (_, index) => ({
      id: `skill-${index}`,
      label: `Compétence ${index}`,
      mandatory: false,
    }));

    render(<Picker initial={full} />);

    expect(screen.getByRole('combobox', { name: 'Compétences' })).toBeDisabled();
    expect(screen.getByText(/30 compétences au plus/)).toBeInTheDocument();
  });

  it("affiche l'erreur reçue et marque le champ invalide", () => {
    render(<Picker error="Ajoutez au moins une compétence." />);

    const input = screen.getByRole('combobox', { name: 'Compétences' });

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Ajoutez au moins une compétence\./);
  });
});
