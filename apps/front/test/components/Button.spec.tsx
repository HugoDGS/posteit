import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from '../../src/components/Button';

describe('Button', () => {
  it('est de type button par défaut, pour ne pas envoyer un formulaire', () => {
    render(<Button>Annuler</Button>);

    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveAttribute('type', 'button');
  });

  it('accepte le type submit', () => {
    render(<Button type="submit">Envoyer</Button>);

    expect(screen.getByRole('button', { name: 'Envoyer' })).toHaveAttribute('type', 'submit');
  });

  it('appelle onClick au clic', async () => {
    const onClick = vi.fn();

    render(<Button onClick={onClick}>Valider</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("n'appelle pas onClick quand il est désactivé", async () => {
    const onClick = vi.fn();

    render(
      <Button disabled onClick={onClick}>
        Valider
      </Button>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('garde la classe reçue en plus des siennes', () => {
    render(<Button className="extra">Valider</Button>);

    expect(screen.getByRole('button', { name: 'Valider' })).toHaveClass('extra');
  });
});
