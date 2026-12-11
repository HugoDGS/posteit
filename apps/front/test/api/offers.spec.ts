import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client';
import { changeOfferStatus, createOffer, type NewOffer, type Offer } from '../../src/api/offers';

const NEW_OFFER: NewOffer = {
  contractType: 'cdi',
  description: '## Missions\n\n- Concevoir les API du service.',
  location: { city: 'Lyon', coordinates: { latitude: 45.76, longitude: 4.84 } },
  minExperienceYears: 2,
  skills: [
    { id: 'typescript', label: 'TypeScript', mandatory: true },
    { id: 'nestjs', label: 'NestJS', mandatory: false },
  ],
  title: 'Développeur·se back-end',
  workMode: 'hybrid',
};

const CREATED: Offer = {
  ...NEW_OFFER,
  authorId: '6b17d8f55a4f89216edec419',
  companyId: '6b17d8f55a4f89216edec41a',
  createdAt: '2026-12-10T10:00:00.000Z',
  id: '6b17d8f55a4f89216edec41b',
  status: 'draft',
  updatedAt: '2026-12-10T10:00:00.000Z',
};

function clientReturning(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);

  return {
    client: createApiClient({ baseUrl: 'https://gateway.test', fetch: fetchMock }),
    fetchMock,
  };
}

describe('createOffer', () => {
  it("envoie l'offre en POST sur /offers avec le jeton", async () => {
    const { client, fetchMock } = clientReturning(Response.json(CREATED, { status: 201 }));

    const result = await createOffer(client, NEW_OFFER, { token: 'a.b.c' });

    expect(result).toEqual({ data: CREATED, ok: true });
    const [url, init] = fetchMock.mock.lastCall ?? [];

    expect(url).toBe('https://gateway.test/offers');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer a.b.c');
    expect(JSON.parse(init?.body as string)).toEqual(NEW_OFFER);
  });

  it('renvoie la raison du refus de la gateway', async () => {
    const { client } = clientReturning(
      Response.json(
        { error: 'Bad Request', message: 'La description ne peut pas être vide.', statusCode: 400 },
        { status: 400 },
      ),
    );

    const result = await createOffer(client, NEW_OFFER, { token: 'a.b.c' });

    expect(result).toMatchObject({
      error: { kind: 'http', message: 'La description ne peut pas être vide.', status: 400 },
      ok: false,
    });
  });
});

describe('changeOfferStatus', () => {
  it('envoie le statut en PATCH sur /offers/:id/status avec le jeton', async () => {
    const published: Offer = { ...CREATED, status: 'published' };
    const { client, fetchMock } = clientReturning(Response.json(published));

    const result = await changeOfferStatus(client, CREATED.id, 'published', { token: 'a.b.c' });

    expect(result).toEqual({ data: published, ok: true });
    const [url, init] = fetchMock.mock.lastCall ?? [];

    expect(url).toBe(`https://gateway.test/offers/${CREATED.id}/status`);
    expect(init?.method).toBe('PATCH');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer a.b.c');
    expect(JSON.parse(init?.body as string)).toEqual({ status: 'published' });
  });

  it('encode l’identifiant dans l’adresse', async () => {
    const { client, fetchMock } = clientReturning(Response.json(CREATED));

    await changeOfferStatus(client, '../admin', 'filled', { token: 'a.b.c' });

    expect(fetchMock.mock.lastCall?.[0]).toBe('https://gateway.test/offers/..%2Fadmin/status');
  });
});
