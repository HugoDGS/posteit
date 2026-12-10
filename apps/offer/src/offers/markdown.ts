import { fromMarkdown } from 'mdast-util-from-markdown';
import { CONTINUE, SKIP, visit } from 'unist-util-visit';

/**
 * Chaque passe retire au moins une couche de balises. Au-delà, l'entrée est
 * fabriquée pour contourner le nettoyage : elle est refusée.
 */
const MAX_PASSES = 10;

/** Schémas d'URL sûrs. Une URL sans schéma (relative, ancre) l'est aussi. */
const SAFE_SCHEME = /^(?:https?|mailto):/i;
const SCHEME = /^[a-z][\d+.a-z-]*:/i;
// Les navigateurs ignorent les espaces et les caractères de contrôle dans un
// schéma : « java\tscript: » vaut « javascript: ».
const IGNORED_IN_SCHEME = /[\s\p{Cc}]/gu;

// Le contenu de ces éléments n'est pas du texte à garder.
const NON_TEXT_ELEMENT = /^<(script|style)\b/i;

// L'emphase (*, _) ne compte pas pour le nettoyage, et son analyse est
// quadratique sur une rafale de délimiteurs : « *_ » répété sur 10 000
// caractères prend plus d'une seconde. Elle n'est donc pas analysée. Le
// HTML, les liens, les images et le code, eux, le sont comme d'habitude.
const PARSE_OPTIONS = { extensions: [{ disable: { null: ['attention'] } }] };

interface Cut {
  end: number;
  replacement: string;
  start: number;
}

/** Un nœud de l'arbre Markdown, quel que soit son type. */
type Node = ReturnType<typeof fromMarkdown>['children'][number];

/** Le nettoyage n'a pas abouti en MAX_PASSES passes. */
export class MarkdownCleaningError extends Error {
  override name = 'MarkdownCleaningError';
}

/**
 * Retire d'un texte Markdown tout HTML et tout lien ou image dont le schéma
 * n'est pas http, https ou mailto. Le reste du texte est gardé au caractère
 * près : seuls les morceaux retirés changent.
 *
 * Le texte du HTML est gardé, sans ses balises : un recruteur qui colle
 * « <p>Nous recrutons</p> » garde « Nous recrutons ». Le contenu d'un
 * <script> ou d'un <style> est jeté, en bloc comme au milieu d'une ligne.
 *
 * Retirer une balise peut en former une nouvelle (« <scr<b>ipt> » donne
 * « <script> ») : on recommence jusqu'à ce que plus rien ne change. Le
 * résultat ne contient donc plus aucun HTML ni lien dangereux.
 */
export function cleanMarkdown(source: string): string {
  let current = source;

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const next = cleanOnceWithinStack(current);

    if (next === current) return current;
    current = next;
  }

  throw new MarkdownCleaningError(`Markdown toujours modifié après ${MAX_PASSES} passes.`);
}

function cleanOnce(source: string): string {
  const cuts: Cut[] = [];

  visit(fromMarkdown(source, PARSE_OPTIONS), (node, index, parent) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;

    if (start === undefined || end === undefined) return [CONTINUE];

    if (node.type === 'html') {
      const place = index === undefined || parent === undefined ? undefined : { index, parent };
      const { cut, resumeAt } = htmlCut(node.value, { end, start }, place);

      cuts.push(cut);

      return [SKIP, resumeAt];
    }
    if (node.type === 'link' && isUnsafe(node.url)) {
      // Le texte du lien est gardé, tel qu'il est écrit dans la source.
      const first = node.children.at(0)?.position?.start.offset;
      const last = node.children.at(-1)?.position?.end.offset;
      const text = first === undefined || last === undefined ? '' : source.slice(first, last);

      cuts.push({ end, replacement: text, start });

      return [SKIP];
    }
    if (node.type === 'image' && isUnsafe(node.url)) {
      cuts.push({ end, replacement: node.alt ?? '', start });

      return [SKIP];
    }
    if (node.type === 'definition' && isUnsafe(node.url)) {
      cuts.push({ end, replacement: '', start });

      return [SKIP];
    }

    return [CONTINUE];
  });

  // Les coupes ne se chevauchent pas : SKIP ne visite pas l'intérieur d'un
  // nœud coupé. Le texte est recomposé en une fois, dans l'ordre.
  const parts: string[] = [];
  let kept = 0;

  for (const { end, replacement, start } of cuts.toSorted((a, b) => a.start - b.start)) {
    parts.push(source.slice(kept, start), replacement);
    kept = end;
  }
  parts.push(source.slice(kept));

  return parts.join('');
}

/**
 * Des milliers de citations imbriquées (« >>>>… ») épuisent la pile de
 * l'analyse. Aucune description réelle n'imbrique autant : l'entrée est
 * refusée comme fabriquée, au lieu de remonter en erreur interne.
 */
function cleanOnceWithinStack(source: string): string {
  try {
    return cleanOnce(source);
  } catch (error: unknown) {
    if (error instanceof RangeError) {
      throw new MarkdownCleaningError('Markdown trop imbriqué pour être analysé.', {
        cause: error,
      });
    }
    throw error;
  }
}

/** Position de la balise fermante de `element` parmi les nœuds qui suivent `index`. */
function closingSibling(
  siblings: readonly Node[],
  index: number,
  element: string,
): number | undefined {
  const closingTag = new RegExp(String.raw`^</${element}\s*>$`, 'i');

  for (let at = index + 1; at < siblings.length; at += 1) {
    const sibling = siblings[at];

    if (sibling?.type === 'html' && closingTag.test(sibling.value)) return at;
  }

  return undefined;
}

/**
 * La coupe d'un nœud HTML : ses balises partent, son texte reste. Au milieu
 * d'une ligne, chaque balise est un nœud à part et le contenu entre elles est
 * du texte : celui d'un <script> ou d'un <style> part avec ses balises,
 * jusqu'à la balise fermante, ou jusqu'à la fin du paragraphe si elle manque.
 * `resumeAt` est alors le nœud où reprendre la visite, après la coupe.
 */
function htmlCut(
  html: string,
  at: Omit<Cut, 'replacement'>,
  place: undefined | { index: number; parent: { children: readonly Node[] } },
): { cut: Cut; resumeAt?: number } {
  const element = openedNonTextElement(html);

  if (element === undefined || place === undefined) {
    return { cut: { ...at, replacement: textOfHtml(html) } };
  }

  const { index, parent } = place;
  const siblings = parent.children;
  const closing = closingSibling(siblings, index, element);
  const last = siblings[closing ?? siblings.length - 1];

  return {
    cut: { end: last?.position?.end.offset ?? at.end, replacement: '', start: at.start },
    resumeAt: closing === undefined ? siblings.length : closing + 1,
  };
}

function isUnsafe(url: string): boolean {
  const compact = url.replaceAll(IGNORED_IN_SCHEME, '');

  return SCHEME.test(compact) && !SAFE_SCHEME.test(compact);
}

/**
 * L'élément <script> ou <style> qu'ouvre ce morceau de HTML sans le refermer,
 * comme une balise seule au milieu d'une ligne.
 */
function openedNonTextElement(html: string): string | undefined {
  const element = NON_TEXT_ELEMENT.exec(html)?.[1]?.toLowerCase();

  if (element === undefined || html.toLowerCase().includes(`</${element}`)) return undefined;

  return element;
}

/**
 * Le texte d'un morceau de HTML, sans ses balises ni le contenu de <script>
 * et <style>. Une lecture en une passe, et non une expression régulière
 * globale : celle-ci repartirait de chaque « < » sans « > » qui le ferme, en
 * temps quadratique sur une entrée piégée. Une balise jamais fermée est jetée
 * avec la fin du morceau.
 */
function textOfHtml(html: string): string {
  const lower = html.toLowerCase();
  let text = '';
  let index = 0;

  while (index < html.length) {
    const open = html.indexOf('<', index);

    if (open === -1) return text + html.slice(index);
    text += html.slice(index, open);
    const close = html.indexOf('>', open);

    if (close === -1) return text;
    const element = NON_TEXT_ELEMENT.exec(html.slice(open, close + 1))?.[1]?.toLowerCase();

    index = close + 1;
    if (element !== undefined) {
      const closing = lower.indexOf(`</${element}`, index);
      const closingEnd = closing === -1 ? -1 : html.indexOf('>', closing);

      index = closingEnd === -1 ? html.length : closingEnd + 1;
    }
  }

  return text;
}
