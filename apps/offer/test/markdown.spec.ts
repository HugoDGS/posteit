import { describe, expect, it } from 'vitest';

import { cleanMarkdown, MarkdownCleaningError } from '../src/offers/markdown.js';

/** La plus courte de trois durées de nettoyage de `tags` balises <script> jamais fermées. */
function fastestCleaning(tags: number): number {
  let fastest = Number.POSITIVE_INFINITY;

  for (let run = 0; run < 3; run += 1) {
    const started = performance.now();

    cleanMarkdown(`x ${'<script>'.repeat(tags)}`);
    fastest = Math.min(fastest, performance.now() - started);
  }

  return fastest;
}

describe('cleanMarkdown', () => {
  describe('garde le Markdown au caractère près', () => {
    it.each([
      ['une citation, & et <', '> Citation & « guillemets »\n\nSalaire < 40 k€, **gras**'],
      ['des listes et des titres', '## Missions\n\n- Développer\n- Tester\n\n1. Un\n2. Deux'],
      ['du HTML dans du code en ligne', 'La balise `<b>` met en gras.'],
      ['du HTML dans un bloc de code', '```html\n<div onclick="x">exemple</div>\n```'],
      ['un texte vide', ''],
    ])('%s', (_, source) => {
      expect(cleanMarkdown(source)).toBe(source);
    });

    it.each([
      ['https', '[site](https://exemple.fr)'],
      // eslint-disable-next-line unicorn/prefer-https -- un lien http est sûr : c'est le cas testé
      ['http', '[site](http://exemple.fr)'],
      ['mailto', '[écrire](mailto:rh@exemple.fr)'],
      ['une URL relative', '[offres](/offres)'],
      ['une ancre', '[missions](#missions)'],
      ['une image https', '![logo](https://exemple.fr/logo.png)'],
    ])('garde un lien sûr : %s', (_, source) => {
      expect(cleanMarkdown(source)).toBe(source);
    });
  });

  describe('retire le HTML', () => {
    it('retire les balises en ligne et garde le reste', () => {
      expect(cleanMarkdown('**gras** <img src=x onerror=alert(1)> fin')).toBe('**gras**  fin');
    });

    it('garde le texte d’un bloc HTML collé, sans ses balises', () => {
      expect(cleanMarkdown('<p>Nous <b>recrutons</b></p>\n\nSuite')).toBe(
        'Nous recrutons\n\nSuite',
      );
    });

    it('jette le contenu d’un bloc <script> ou <style>', () => {
      expect(cleanMarkdown('<script>\nalert(1)\n</script>\n\nSuite')).toBe('\n\nSuite');
      expect(cleanMarkdown('<style>body { display: none }</style>\n\nSuite')).toBe('\n\nSuite');
    });

    it.each([
      ['au milieu d’une ligne', 'aaa <script>let a = 0;</script> bbb', 'aaa  bbb'],
      ['en majuscules, avec un espace', 'a <STYLE>p{}</Style > b', 'a  b'],
      ['dans un titre', '## Titre <script>x</script>', '## Titre '],
      ['avec du Markdown dedans', 'a <script>[lien](/x) **b**</script> c', 'a  c'],
      ['entre deux autres', 'a <script>1</script> b <style>2</style> c', 'a  b  c'],
    ])('jette le contenu d’un <script> ou <style> %s', (_, source, cleaned) => {
      expect(cleanMarkdown(source)).toBe(cleaned);
    });

    it('jette la fin du paragraphe d’un <script> jamais fermé, pas la suite', () => {
      expect(cleanMarkdown('aaa <script>let a = 0; bbb\n\nSuite')).toBe('aaa \n\nSuite');
    });

    // Un rapport de durées, et non une durée : il ne dépend ni de la machine ni
    // de la couverture de code (2 s n'a pas suffi à la CI sous Node 24).
    // Mesuré : environ 2 entre N et 2N balises ; environ 4 si la visite ne
    // saute plus le contenu coupé, en temps quadratique.
    it('nettoie en temps linéaire des milliers de <script> jamais fermés', () => {
      fastestCleaning(1000); // échauffement

      expect(fastestCleaning(10_000) / fastestCleaning(5000)).toBeLessThan(3);
    }, 20_000);

    it('retire les commentaires HTML', () => {
      expect(cleanMarkdown('<!-- caché -->\n\nTexte')).toBe('\n\nTexte');
    });

    it.each([['<<script>script>alert(1)<</script>/script>'], ['<scr<b>ipt>alert(1)</scr</b>ipt>']])(
      'ne laisse pas une balise se reformer : %s',
      (source) => {
        expect(cleanMarkdown(source)).not.toMatch(/<\/?script/i);
      },
    );

    it('refuse une imbrication faite pour épuiser les passes', () => {
      let source = '<b>';

      for (let depth = 0; depth < 12; depth += 1) source = `<${source}b>`;

      expect(() => cleanMarkdown(source)).toThrow(MarkdownCleaningError);
    });
  });

  it('refuse des milliers de citations imbriquées, au lieu d’épuiser la pile', () => {
    expect(() => cleanMarkdown('>'.repeat(10_000))).toThrow(MarkdownCleaningError);
  });

  it('analyse vite une rafale de délimiteurs d’emphase', () => {
    const started = performance.now();

    expect(cleanMarkdown('*_'.repeat(5000))).toHaveLength(10_000);
    // Plus d'une seconde quand l'emphase était analysée.
    expect(performance.now() - started).toBeLessThan(500);
  });

  describe('retire les liens et les images dangereux', () => {
    it('garde le texte d’un lien javascript:', () => {
      expect(cleanMarkdown('[Postuler](javascript:alert(1)) et [site](https://exemple.fr)')).toBe(
        'Postuler et [site](https://exemple.fr)',
      );
    });

    it.each([
      ['en casse mélangée', '[x](JaVaScRiPt:alert(1))'],
      ['écrit avec une entité', '[x](&#106;avascript:alert(1))'],
      ['entre chevrons', '[x](<javascript:alert(1)>)'],
      ['coupé par une tabulation', '[x](java&#x09;script:alert(1))'],
      ['coupé par un retour à la ligne', '[x](java&#10;script:alert(1))'],
      ['en vbscript:', '[x](vbscript:msgbox(1))'],
    ])('retire un lien dangereux %s', (_, source) => {
      expect(cleanMarkdown(source)).toBe('x');
    });

    it('retire un lien automatique javascript:, en gardant son texte inerte', () => {
      expect(cleanMarkdown('<javascript:alert(1)>')).toBe('javascript:alert(1)');
    });

    it('remplace une image data: par son texte alternatif', () => {
      expect(cleanMarkdown('![photo](data:text/html;base64,PHNjcmlwdD4=)')).toBe('photo');
    });

    it('retire une définition de lien dangereuse', () => {
      expect(cleanMarkdown('[Postuler]\n\n[Postuler]: javascript:alert(1)')).toBe('[Postuler]\n\n');
    });
  });

  it('rend un texte déjà nettoyé tel quel', () => {
    const once = cleanMarkdown('<p>Texte</p> [a](javascript:x) <scr<b>ipt>');

    expect(cleanMarkdown(once)).toBe(once);
  });
});
