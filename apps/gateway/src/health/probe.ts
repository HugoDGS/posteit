/**
 * Sonde du conteneur : GET /health sur la gateway elle-même, avec fetch de
 * Node (ni curl ni wget dans l'image). Vrai seulement pour un 200 à temps.
 */
export async function isHealthy(url: string, timeoutMs: number): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });

    return response.status === 200;
  } catch {
    return false;
  }
}
