import { GatewayTimeoutException } from '@nestjs/common';
import { NEVER, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { call, IDENTITY_TIMEOUT_MS } from '../src/identity/identity.client.js';

describe('call', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('rend la réponse d’identity', async () => {
    await expect(call(of({ ok: true }))).resolves.toEqual({ ok: true });
  });

  it('laisse passer une erreur gRPC telle quelle, pour le filtre d’erreurs', async () => {
    const error = Object.assign(new Error('déjà utilisé'), { code: 6 });

    await expect(call(throwError(() => error))).rejects.toBe(error);
  });

  it('abandonne au bout de IDENTITY_TIMEOUT_MS : 504', async () => {
    vi.useFakeTimers();
    const response = call(NEVER);
    const settled = vi.fn();

    response.catch(settled);

    await vi.advanceTimersByTimeAsync(IDENTITY_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(response).rejects.toBeInstanceOf(GatewayTimeoutException);
  });
});
