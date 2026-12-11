import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client';
import {
  downloadMyCv,
  getMyCv,
  getMyProfile,
  saveMyProfile,
  searchCommunes,
  uploadMyCv,
} from '../../src/api/profiles';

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

  it('lit, dépose et télécharge le CV du candidat connecté', async () => {
    const { client: api, fetchMock } = client();
    const file = new File(['%PDF-1.7'], 'Mon CV.pdf', { type: 'application/pdf' });

    await getMyCv(api, { token: 'jeton' });
    await uploadMyCv(api, file, { token: 'jeton' });
    await downloadMyCv(api, { token: 'jeton' });

    const [read, upload, download] = fetchMock.mock.calls;
    const sent = upload?.[1]?.body;

    expect(read?.[0]).toBe('https://gateway.test/profiles/me/cv');
    expect(upload?.[0]).toBe('https://gateway.test/profiles/me/cv');
    expect(upload?.[1]?.method).toBe('PUT');
    expect(sent instanceof FormData && sent.get('cv')).toMatchObject({ name: 'Mon CV.pdf' });
    expect(download?.[0]).toBe('https://gateway.test/profiles/me/cv/file');
  });
});
