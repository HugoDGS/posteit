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

  it.each([
    ['au milieu d’une ligne', 'aaa <script>let a = 0;</script> bbb', 'aaa bbb'],
    ['en bloc', 'aaa\n<script>let a = 0;</script>\nbbb', 'aaa bbb'],
    ['en majuscules, avec un espace', 'a <STYLE>p{}</Style > b', 'a b'],
    ['entre deux autres', 'a <script>1</script> b <style>2</style> c', 'a b c'],
  ])('jette le contenu d’un <script> ou <style> %s', (_, source, shown) => {
    const { container } = render(<Markdown>{source}</Markdown>);

    expect(container).toHaveTextContent(shown, { normalizeWhitespace: true });
  });

  it('jette la fin du paragraphe d’un <script> jamais fermé, pas la suite', () => {
    const { container } = render(<Markdown>{'aaa <script>let a = 0; bbb\n\nSuite'}</Markdown>);

    expect(container).not.toHaveTextContent('let a');
    expect(container).not.toHaveTextContent('bbb');
    expect(screen.getByText('Suite')).toBeInTheDocument();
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
