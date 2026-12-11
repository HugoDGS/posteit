import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient, DEFAULT_API_URL } from '../../src/api/client';

const BASE_URL = 'https://gateway.test';

function clientReturning(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);

  return { client: createApiClient({ baseUrl: BASE_URL, fetch: fetchMock }), fetchMock };
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return Response.json(body, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
}

function lastRequest(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  const [url, init] = fetchMock.mock.lastCall ?? [];

  return { headers: new Headers(init?.headers), init, url };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('createApiClient', () => {
  describe('succès', () => {
    it('renvoie le corps JSON de la réponse', async () => {
      const { client, fetchMock } = clientReturning(
        jsonResponse({ id: '42', title: 'Développeuse' }),
      );

      const result = await client.request<{ id: string; title: string }>('/offers/42');

      expect(result).toEqual({ data: { id: '42', title: 'Développeuse' }, ok: true });
      const { headers, init, url } = lastRequest(fetchMock);

      expect(url).toBe('https://gateway.test/offers/42');
      expect(init?.method).toBe('GET');
      expect(headers.get('Accept')).toBe('application/json');
      expect(headers.has('Content-Type')).toBe(false);
    });

    it('envoie le corps en JSON', async () => {
      const { client, fetchMock } = clientReturning(jsonResponse({ id: '43' }, { status: 201 }));

      await client.request('/offers', { body: { title: 'Data analyst' }, method: 'POST' });

      const { headers, init } = lastRequest(fetchMock);

      expect(init?.method).toBe('POST');
      expect(init?.body).toBe('{"title":"Data analyst"}');
      expect(headers.get('Content-Type')).toBe('application/json');
    });

    it("envoie le jeton d'accès en Authorization", async () => {
      const { client, fetchMock } = clientReturning(jsonResponse({}));

      await client.request('/me', { token: 'a.b.c' });

      expect(lastRequest(fetchMock).headers.get('Authorization')).toBe('Bearer a.b.c');
    });

    it("n'envoie pas d'Authorization sans jeton", async () => {
      const { client, fetchMock } = clientReturning(jsonResponse({}));

      await client.request('/offers');

      expect(lastRequest(fetchMock).headers.has('Authorization')).toBe(false);
    });

    it('renvoie undefined pour une réponse vide (204)', async () => {
      const { client } = clientReturning(new Response(undefined, { status: 204 }));

      await expect(client.request('/offers/42', { method: 'DELETE' })).resolves.toEqual({
        data: undefined,
        ok: true,
      });
    });

    it("ignore la barre finale de l'adresse de base", async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}));
      const client = createApiClient({ baseUrl: `${BASE_URL}/`, fetch: fetchMock });

      await client.request('/health');

      expect(lastRequest(fetchMock).url).toBe('https://gateway.test/health');
    });
  });

  describe('adresse de la gateway', () => {
    it('lit VITE_API_URL', async () => {
      vi.stubEnv('VITE_API_URL', 'https://api.example.test');
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}));

      await createApiClient({ fetch: fetchMock }).request('/health');

      expect(lastRequest(fetchMock).url).toBe('https://api.example.test/health');
    });

    it('prend la gateway locale si VITE_API_URL est vide', async () => {
      vi.stubEnv('VITE_API_URL', '');
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}));

      await createApiClient({ fetch: fetchMock }).request('/health');

      expect(lastRequest(fetchMock).url).toBe(`${DEFAULT_API_URL}/health`);
    });
  });

  describe('erreur HTTP', () => {
    it('renvoie le statut et le message de la gateway', async () => {
      const { client } = clientReturning(
        jsonResponse(
          { error: 'Not Found', message: 'Offre introuvable.', statusCode: 404 },
          { status: 404, statusText: 'Not Found' },
        ),
      );

      await expect(client.request('/offers/0')).resolves.toEqual({
        error: {
          kind: 'http',
          message: 'Offre introuvable.',
          messages: ['Offre introuvable.'],
          status: 404,
        },
        ok: false,
      });
    });

    it('garde tous les messages d’une erreur de validation', async () => {
      const { client } = clientReturning(
        jsonResponse(
          {
            error: 'Bad Request',
            message: ['title must be a string', 'city should not be empty'],
            statusCode: 400,
          },
          { status: 400 },
        ),
      );

      const result = await client.request('/offers', { body: {}, method: 'POST' });

      expect(result).toEqual({
        error: {
          kind: 'http',
          message: 'title must be a string',
          messages: ['title must be a string', 'city should not be empty'],
          status: 400,
        },
        ok: false,
      });
    });

    it('ignore les messages qui ne sont pas du texte', async () => {
      const { client } = clientReturning(
        jsonResponse({ message: ['title must be a string', 42] }, { status: 400 }),
      );

      const result = await client.request('/offers', { body: {}, method: 'POST' });

      expect(!result.ok && result.error.kind === 'http' && result.error.messages).toEqual([
        'title must be a string',
      ]);
    });

    it('reste une erreur HTTP sans corps JSON', async () => {
      const { client } = clientReturning(
        new Response('<html>Bad Gateway</html>', { status: 502, statusText: 'Bad Gateway' }),
      );

      await expect(client.request('/offers')).resolves.toEqual({
        error: { kind: 'http', message: 'Bad Gateway', messages: [], status: 502 },
        ok: false,
      });
    });
  });

  describe('autres erreurs', () => {
    it('renvoie une erreur réseau si la gateway ne répond pas', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
      const client = createApiClient({ baseUrl: BASE_URL, fetch: fetchMock });

      const result = await client.request('/offers');

      expect(result.ok).toBe(false);
      expect(!result.ok && result.error.kind).toBe('network');
    });

    it("renvoie une erreur d'annulation si l'appel est annulé", async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockRejectedValue(new DOMException('The operation was aborted.', 'AbortError'));
      const client = createApiClient({ baseUrl: BASE_URL, fetch: fetchMock });

      const result = await client.request('/offers', { signal: AbortSignal.abort() });

      expect(!result.ok && result.error.kind).toBe('aborted');
    });

    it("renvoie une réponse invalide si un succès n'est pas du JSON", async () => {
      const { client } = clientReturning(new Response('pas du JSON', { status: 200 }));

      await expect(client.request('/offers')).resolves.toEqual({
        error: {
          kind: 'invalid-response',
          message: 'Réponse inattendue du serveur, réessayez plus tard.',
          status: 200,
        },
        ok: false,
      });
    });
  });
});

describe('createApiClient, fichiers', () => {
  it('envoie un FormData tel quel, sans Content-Type JSON', async () => {
    const { client, fetchMock } = clientReturning(jsonResponse({}));
    const body = new FormData();

    body.append('cv', new File(['%PDF-'], 'cv.pdf'));
    await client.request('/profiles/me/cv', { body, method: 'PUT' });

    const { headers, init } = lastRequest(fetchMock);

    expect(init?.body).toBe(body);
    expect(headers.has('Content-Type')).toBe(false);
  });

  it('rend un Blob avec responseType blob, et lit toujours les erreurs en JSON', async () => {
    const ok = clientReturning(
      new Response('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } }),
    );
    const result = await ok.client.request<Blob>('/f', { responseType: 'blob' });

    expect(result.ok && (await result.data.text())).toBe('%PDF-1.7');

    const failed = clientReturning(jsonResponse({ message: 'Aucun CV.' }, { status: 404 }));

    expect(await failed.client.request('/f', { responseType: 'blob' })).toMatchObject({
      error: { message: 'Aucun CV.', status: 404 },
      ok: false,
    });
  });
});
