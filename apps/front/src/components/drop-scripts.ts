/** Un nœud de l'arbre HTML (hast), réduit à ce que l'extension lit. */
interface HastNode {
  children?: HastNode[];
  type: string;
  value?: string;
}

const OPENING = /^<(script|style)\b/i;

/**
 * Extension de react-markdown qui jette le contenu des <script> et <style>
 * écrits au milieu d'une ligne, comme le fait le service offer.
 *
 * Au milieu d'une ligne, chaque balise est un nœud HTML à part, et le contenu
 * entre elles est du texte : `skipHtml` retirerait les balises mais garderait
 * le code. Ici, tout part jusqu'à la balise fermante, ou jusqu'à la fin du
 * paragraphe si elle manque. Un bloc <script> entier est un seul nœud HTML,
 * que `skipHtml` retire déjà.
 */
export function dropScripts() {
  return dropIn;
}

/** Une seule lecture des enfants de chaque nœud : le temps reste linéaire. */
function dropIn(node: HastNode): void {
  if (node.children === undefined) return;

  const kept: HastNode[] = [];
  let closing: RegExp | undefined;

  for (const child of node.children) {
    if (closing !== undefined) {
      if (child.type === 'raw' && closing.test(child.value ?? '')) closing = undefined;
      continue;
    }

    const element = openedElement(child);

    if (element === undefined) {
      dropIn(child);
      kept.push(child);
    } else {
      closing = new RegExp(String.raw`^</${element}\s*>$`, 'i');
    }
  }
  node.children = kept;
}

/** L'élément qu'ouvre ce nœud HTML sans le refermer, ou `undefined`. */
function openedElement(node: HastNode): string | undefined {
  if (node.type !== 'raw' || node.value === undefined) return undefined;

  const element = OPENING.exec(node.value)?.[1]?.toLowerCase();

  if (element === undefined || node.value.toLowerCase().includes(`</${element}`)) return undefined;

  return element;
}
