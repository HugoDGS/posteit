import { type SubmitEvent, useEffect, useRef, useState } from 'react';

import type { ApiResult } from '../api/client';

import { type Cv, CV_MAX_BYTES } from '../api/profiles';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import styles from './CvSection.module.css';

export interface CvSectionProps {
  readonly download: () => Promise<ApiResult<Blob>>;
  readonly load: (signal: AbortSignal) => Promise<ApiResult<Cv>>;
  readonly upload: (file: File) => Promise<ApiResult<Cv>>;
}

type Current =
  | { readonly cv: Cv | undefined; readonly kind: 'loaded' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'loading' };

const PARSING_LABELS: Record<Cv['parsingStatus'], string> = {
  done: 'compétences extraites',
  failed: 'l’analyse a échoué, déposez-le de nouveau',
  pending: 'analyse en attente',
};

/** Le CV du candidat : le déposer, le remplacer, le télécharger. */
export function CvSection({ download, load, upload }: Readonly<CvSectionProps>) {
  const [current, setCurrent] = useState<Current>({ kind: 'loading' });
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();

    void load(controller.signal).then((result) => {
      if (result.ok) setCurrent({ cv: result.data, kind: 'loaded' });
      // 404 : pas encore de CV.
      else if (result.error.kind === 'http' && result.error.status === 404) {
        setCurrent({ cv: undefined, kind: 'loaded' });
      } else if (result.error.kind !== 'aborted') {
        setCurrent({ kind: 'failed', message: result.error.message });
      }
    });

    return () => {
      controller.abort();
    };
  }, [load]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = input.current?.files?.[0];

    setNotice(undefined);
    if (file === undefined || file.size === 0) {
      setError('Choisissez votre CV, un fichier PDF.');

      return;
    }
    // Vérifié aussi par la gateway : ici, on évite d'envoyer 5 Mo pour rien.
    if (file.size > CV_MAX_BYTES) {
      setError('Le CV dépasse 5 Mo.');

      return;
    }
    setBusy(true);
    const result = await upload(file);

    setBusy(false);
    if (result.ok) {
      setCurrent({ cv: result.data, kind: 'loaded' });
      setError(undefined);
      setNotice('CV enregistré : ses compétences vont être extraites.');
    } else {
      setError(result.error.message);
    }
  }

  async function save() {
    if (current.kind !== 'loaded' || current.cv === undefined) return;
    const { fileName } = current.cv;
    const result = await download();

    if (result.ok) saveFile(result.data, fileName);
    else setError(result.error.message);
  }

  const cv = current.kind === 'loaded' ? current.cv : undefined;
  const action = cv === undefined ? 'Déposer le CV' : 'Remplacer le CV';

  return (
    <section aria-labelledby="cv-title" className={styles['section']}>
      <h2 id="cv-title">Mon CV</h2>
      {current.kind === 'loading' && <p role="status">Chargement du CV…</p>}
      {current.kind === 'failed' && <ErrorMessage>{current.message}</ErrorMessage>}
      {current.kind === 'loaded' &&
        (cv === undefined ? (
          <p>Aucun CV déposé.</p>
        ) : (
          <p className={styles['current']}>
            {cv.fileName} ({formatSize(cv.size)}), déposé le {formatDate(cv.uploadedAt)} :{' '}
            {PARSING_LABELS[cv.parsingStatus]}.{' '}
            <Button onClick={() => void save()} variant="secondary">
              Télécharger
            </Button>
          </p>
        ))}
      <form className={styles['form']} onSubmit={(event) => void submit(event)}>
        <label className={styles['label']}>
          {cv === undefined ? 'CV' : 'Nouveau CV'} en PDF, 5 Mo au plus
          <input accept=".pdf,application/pdf" name="cv" ref={input} type="file" />
        </label>
        <Button disabled={busy} type="submit">
          {busy ? 'Envoi…' : action}
        </Button>
      </form>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
      {notice !== undefined && <p role="status">{notice}</p>}
    </section>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'long' });
}

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024)).toString()} Ko`
    : `${(bytes / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

/** Enregistre le fichier reçu sous son nom, sans jamais l'ouvrir dans la page. */
function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = fileName;
  link.click();
  // Après le clic : le navigateur a déjà commencé l'enregistrement.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
