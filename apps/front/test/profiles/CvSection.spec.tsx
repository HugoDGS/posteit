import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '../../src/api/client';

import { type Cv, CV_MAX_BYTES } from '../../src/api/profiles';
import { CvSection } from '../../src/profiles/CvSection';

const CV: Cv = {
  fileName: 'cv-camille.pdf',
  parsingStatus: 'pending',
  size: 182_044,
  uploadedAt: '2026-12-11T10:00:00.000Z',
};

const notFound: ApiResult<never> = {
  error: { kind: 'http', message: 'Pas de CV.', messages: [], status: 404 },
  ok: false,
};

function pdf(size = 8): File {
  return new File([new Uint8Array(size)], 'cv.pdf', { type: 'application/pdf' });
}

function setup(loaded: ApiResult<Cv> = notFound) {
  const props = {
    download: vi.fn<() => Promise<ApiResult<Blob>>>(),
    load: vi.fn<(signal: AbortSignal) => Promise<ApiResult<Cv>>>().mockResolvedValue(loaded),
    upload: vi.fn<(file: File) => Promise<ApiResult<Cv>>>(),
  };

  render(<CvSection {...props} />);

  return props;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CvSection', () => {
  it('propose de déposer un CV quand il n’y en a pas (404)', async () => {
    setup();

    expect(await screen.findByText('Aucun CV déposé.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Déposer le CV' })).toBeInTheDocument();
  });

  it('décrit le CV déposé et propose de le remplacer', async () => {
    setup({ data: CV, ok: true });

    expect(
      await screen.findByText(
        /cv-camille\.pdf \(178 Ko\), déposé le 11 décembre 2026 : analyse en attente/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remplacer le CV' })).toBeInTheDocument();
  });

  it('dépose le fichier choisi, puis affiche le nouveau CV', async () => {
    const props = setup();

    props.upload.mockResolvedValue({ data: { ...CV, fileName: 'cv.pdf', size: 8 }, ok: true });
    await screen.findByText('Aucun CV déposé.');
    const file = pdf();

    await userEvent.upload(screen.getByLabelText(/CV en PDF/), file);
    await userEvent.click(screen.getByRole('button', { name: 'Déposer le CV' }));

    expect(props.upload).toHaveBeenCalledWith(file);
    expect(await screen.findByText(/ses compétences vont être extraites/)).toBeInTheDocument();
    expect(screen.getByText(/cv\.pdf \(1 Ko\)/)).toBeInTheDocument();
  });

  it('refuse sans l’envoyer un fichier absent ou de plus de 5 Mo', async () => {
    const props = setup();

    await screen.findByText('Aucun CV déposé.');
    await userEvent.click(screen.getByRole('button', { name: 'Déposer le CV' }));
    expect(screen.getByText('Choisissez votre CV, un fichier PDF.')).toBeInTheDocument();

    await userEvent.upload(screen.getByLabelText(/CV en PDF/), pdf(CV_MAX_BYTES + 1));
    await userEvent.click(screen.getByRole('button', { name: 'Déposer le CV' }));
    expect(screen.getByText('Le CV dépasse 5 Mo.')).toBeInTheDocument();
    expect(props.upload).not.toHaveBeenCalled();
  });

  it('affiche la raison d’un refus de la gateway', async () => {
    const props = setup();
    const reason = "Le CV doit être un PDF : le contenu de ce fichier n'en est pas un.";

    props.upload.mockResolvedValue({
      error: { kind: 'http', message: reason, messages: [reason], status: 400 },
      ok: false,
    });
    await screen.findByText('Aucun CV déposé.');
    await userEvent.upload(screen.getByLabelText(/CV en PDF/), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Déposer le CV' }));

    expect(await screen.findByText(reason)).toBeInTheDocument();
  });

  it('télécharge le CV sous son nom, sans l’ouvrir dans la page', async () => {
    const props = setup({ data: CV, ok: true });
    const blob = new Blob(['%PDF-'], { type: 'application/pdf' });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      // Pas d'enregistrement de fichier sous jsdom.
    });
    const createObjectURL = vi.fn(() => 'blob:cv');

    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    props.download.mockResolvedValue({ data: blob, ok: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Télécharger' }));

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    expect(click.mock.contexts[0]).toMatchObject({ download: 'cv-camille.pdf', href: 'blob:cv' });
    vi.unstubAllGlobals();
  });
});
