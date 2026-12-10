import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Markdown } from '../../src/components/Markdown';

describe('Markdown', () => {
  it('affiche les titres et les listes', () => {
    render(<Markdown>{'## Missions\n\n- Concevoir les API\n- Les tester'}</Markdown>);

    expect(screen.getByRole('heading', { level: 2, name: 'Missions' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it("n'interprète jamais le HTML brut", () => {
    const { container } = render(
      <Markdown>
        {'Texte <b>gras</b>\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>'}
      </Markdown>,
    );

    expect(container.querySelector('b, script, img')).toBeNull();
    expect(container).toHaveTextContent('Texte gras');
  });

  it('retire l’adresse d’un lien javascript:', () => {
    render(<Markdown>{'[cliquez](javascript:alert(1))'}</Markdown>);

    expect(screen.getByText('cliquez')).not.toHaveAttribute(
      'href',
      expect.stringContaining('javascript'),
    );
  });

  it('ouvre un lien sans donner accès à la page', () => {
    render(<Markdown>{'[Poste-it](https://example.org)'}</Markdown>);

    expect(screen.getByRole('link', { name: 'Poste-it' })).toHaveAttribute(
      'rel',
      'nofollow noopener noreferrer',
    );
  });
});
