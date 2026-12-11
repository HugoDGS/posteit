import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client';
import { getMyProfile, saveMyProfile, searchCommunes } from '../../src/api/profiles';

function client() {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]));

  return {
    client: createApiClient({ baseUrl: 'https://gateway.test', fetch: fetchMock }),
    fetchMock,
  };
}

describe('API des profils', () => {
  it('lit le profil du candidat avec son jeton', async () => {
    const { client: api, fetchMock } = client();

    await getMyProfile(api, { token: 'jeton' });

    const [url, init] = fetchMock.mock.lastCall ?? [];

    expect(url).toBe('https://gateway.test/profiles/me');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer jeton');
  });

  it('enregistre le profil entier en PUT', async () => {
    const { client: api, fetchMock } = client();
    const profile = {
      contractTypes: ['cdi'] as const,
      experienceYears: 2,
      inseeCode: '69123',
      skills: [],
      workModes: ['remote'] as const,
    };

    await saveMyProfile(api, profile, { token: 'jeton' });

    const [url, init] = fetchMock.mock.lastCall ?? [];

    expect(url).toBe('https://gateway.test/profiles/me');
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify(profile));
  });

  it('encode la recherche de communes dans l’URL', async () => {
    const { client: api, fetchMock } = client();

    await searchCommunes(api, "l'haÿ & co", { token: 'jeton' });

    expect(fetchMock.mock.lastCall?.[0]).toBe(
      'https://gateway.test/communes?q=l%27ha%C3%BF+%26+co',
    );
  });
});
