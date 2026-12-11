import { useEffect, useState } from 'react';

import { api } from '../api/client';
import { getMyProfile, type Profile, saveMyProfile, searchCommunes } from '../api/profiles';
import { useAccessToken } from '../auth/access-token';
import { ErrorMessage } from '../components/ErrorMessage';
import { ProfileForm } from '../profiles/ProfileForm';

type Loading =
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'loaded'; readonly profile: Profile | undefined }
  | { readonly kind: 'loading' };

/** Le profil du candidat connecté, créé au premier enregistrement. */
export function ProfilePage() {
  const token = useAccessToken();
  const [loading, setLoading] = useState<Loading>({ kind: 'loading' });

  useEffect(() => {
    if (token === undefined) return;

    const controller = new AbortController();

    void getMyProfile(api, { signal: controller.signal, token }).then((result) => {
      if (result.ok) setLoading({ kind: 'loaded', profile: result.data });
      // 404 : pas encore de profil, le formulaire part vide.
      else if (result.error.kind === 'http' && result.error.status === 404) {
        setLoading({ kind: 'loaded', profile: undefined });
      } else if (result.error.kind !== 'aborted') {
        setLoading({ kind: 'failed', message: result.error.message });
      }
    });

    return () => {
      controller.abort();
    };
  }, [token]);

  return (
    <>
      <h1>Mon profil</h1>
      {token === undefined ? (
        <p>Connectez-vous en tant que candidat pour renseigner votre profil.</p>
      ) : (
        <>
          {loading.kind === 'loading' && <p role="status">Chargement…</p>}
          {loading.kind === 'failed' && <ErrorMessage>{loading.message}</ErrorMessage>}
          {loading.kind === 'loaded' && (
            <ProfileForm
              initial={loading.profile}
              onSave={(profile) => saveMyProfile(api, profile, { token })}
              searchCommunes={(query, signal) => searchCommunes(api, query, { signal, token })}
            />
          )}
        </>
      )}
    </>
  );
}
