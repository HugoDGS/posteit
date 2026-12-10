import type { ComponentProps } from 'react';

import ReactMarkdown, { type ExtraProps } from 'react-markdown';

import { dropScripts } from './drop-scripts';
import styles from './Markdown.module.css';

export interface MarkdownProps {
  /** Texte en Markdown, par exemple la description d'une offre. */
  readonly children: string;
}

/**
 * Affiche du Markdown sans jamais interpréter de HTML : le HTML brut est
 * ignoré, le contenu d'un <script> ou d'un <style> aussi, et les liens aux
 * protocoles dangereux (`javascript:`…) perdent leur adresse. C'est la seconde
 * défense, après le nettoyage par le serveur.
 */
export function Markdown({ children }: MarkdownProps) {
  return (
    <div className={styles['markdown']}>
      <ReactMarkdown components={{ a: ExternalLink }} rehypePlugins={[dropScripts]} skipHtml>
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Un lien écrit par un tiers : la page ouverte n'a pas accès à la nôtre. */
function ExternalLink({ node: _node, ...props }: ComponentProps<'a'> & ExtraProps) {
  return <a {...props} rel="nofollow noopener noreferrer" />;
}
