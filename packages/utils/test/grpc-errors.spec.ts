import type { ArgumentsHost, HttpServer } from '@nestjs/common';

import { Metadata, status } from '@grpc/grpc-js';
import { Logger, NotFoundException } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type GrpcError,
  GrpcExceptionFilter,
  GrpcStatus,
  httpStatusFromGrpc,
  INTERNAL_ERROR_MESSAGE,
  isGrpcError,
  rpcError,
  toHttpException,
} from '../src/index.js';

/** Erreur telle que @grpc/grpc-js la rejette côté client. */
function grpcError(code: number, details: string): GrpcError {
  return Object.assign(new Error(`${code} ${status[code] ?? ''}: ${details}`), {
    code,
    details,
    metadata: new Metadata(),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GrpcStatus', () => {
  it('a les valeurs de @grpc/grpc-js', () => {
    for (const [name, code] of Object.entries(GrpcStatus)) {
      expect(status[name as keyof typeof status], name).toBe(code);
    }
    expect(Object.keys(GrpcStatus)).toHaveLength(Object.keys(status).length / 2);
  });
});

describe('isGrpcError', () => {
  it('reconnaît une erreur gRPC', () => {
    expect(isGrpcError(grpcError(GrpcStatus.NOT_FOUND, 'introuvable'))).toBe(true);
  });

  it("écarte une erreur système, dont le code est un texte, et ce qui n'est pas une erreur", () => {
    const systemError = Object.assign(new Error('connect ECONNREFUSED'), {
      code: 'ECONNREFUSED',
      details: '',
    });

    expect(isGrpcError(systemError)).toBe(false);
    expect(isGrpcError(new Error('boom'))).toBe(false);
    expect(isGrpcError({ code: 5, details: 'objet simple' })).toBe(false);
    expect(isGrpcError('5 NOT_FOUND: introuvable')).toBe(false);
  });
});

describe('httpStatusFromGrpc', () => {
  it.each([
    [GrpcStatus.INVALID_ARGUMENT, 400],
    [GrpcStatus.FAILED_PRECONDITION, 400],
    [GrpcStatus.OUT_OF_RANGE, 400],
    [GrpcStatus.UNAUTHENTICATED, 401],
    [GrpcStatus.PERMISSION_DENIED, 403],
    [GrpcStatus.NOT_FOUND, 404],
    [GrpcStatus.ALREADY_EXISTS, 409],
    [GrpcStatus.ABORTED, 409],
    [GrpcStatus.RESOURCE_EXHAUSTED, 429],
    [GrpcStatus.CANCELLED, 499],
    [GrpcStatus.UNKNOWN, 500],
    [GrpcStatus.INTERNAL, 500],
    [GrpcStatus.DATA_LOSS, 500],
    [GrpcStatus.UNIMPLEMENTED, 501],
    [GrpcStatus.UNAVAILABLE, 503],
    [GrpcStatus.DEADLINE_EXCEEDED, 504],
  ])('gRPC %i → HTTP %i', (code, expected) => {
    expect(httpStatusFromGrpc(code)).toBe(expected);
  });

  it('donne 500 pour un code inconnu', () => {
    expect(httpStatusFromGrpc(42)).toBe(500);
  });

  it('donne 500 pour OK, qui ne devrait jamais accompagner une erreur', () => {
    expect(httpStatusFromGrpc(GrpcStatus.OK)).toBe(500);
  });
});

describe('toHttpException', () => {
  it('renvoie au client les détails d’une erreur 4xx', () => {
    const exception = toHttpException(grpcError(GrpcStatus.NOT_FOUND, 'Profil introuvable.'));

    expect(exception.getStatus()).toBe(404);
    expect(exception.getResponse()).toEqual({
      error: 'Not Found',
      message: 'Profil introuvable.',
      statusCode: 404,
    });
  });

  it('cache les détails d’une erreur 5xx', () => {
    const exception = toHttpException(
      grpcError(GrpcStatus.INTERNAL, 'MongoServerError: E11000 sur profiles.userId'),
    );

    expect(exception.getResponse()).toEqual({
      error: 'Internal Server Error',
      message: INTERNAL_ERROR_MESSAGE,
      statusCode: 500,
    });
  });

  it('donne le libellé HTTP à une erreur 4xx sans détails', () => {
    expect(toHttpException(grpcError(GrpcStatus.NOT_FOUND, '')).getResponse()).toEqual({
      error: 'Not Found',
      message: 'Not Found',
      statusCode: 404,
    });
  });

  it('donne le message générique à une erreur 5xx sans détails', () => {
    expect(toHttpException(grpcError(GrpcStatus.INTERNAL, '')).getResponse()).toMatchObject({
      message: INTERNAL_ERROR_MESSAGE,
      statusCode: 500,
    });
  });

  it('nomme un code HTTP sans libellé standard', () => {
    expect(toHttpException(grpcError(GrpcStatus.CANCELLED, 'annulé')).getResponse()).toEqual({
      error: 'Error',
      message: 'annulé',
      statusCode: 499,
    });
  });
});

function setup(): {
  filter: GrpcExceptionFilter;
  host: ArgumentsHost;
  reply: ReturnType<typeof vi.fn>;
} {
  const reply = vi.fn();
  const server = { isHeadersSent: () => false, reply } as unknown as HttpServer;
  const host = { getArgByIndex: () => ({}) } as unknown as ArgumentsHost;

  return { filter: new GrpcExceptionFilter(server), host, reply };
}

describe('GrpcExceptionFilter', () => {
  it('répond avec le statut HTTP de l’erreur gRPC', () => {
    const { filter, host, reply } = setup();

    filter.catch(grpcError(GrpcStatus.ALREADY_EXISTS, 'Ce profil existe déjà.'), host);

    expect(reply).toHaveBeenCalledWith(
      {},
      { error: 'Conflict', message: 'Ce profil existe déjà.', statusCode: 409 },
      409,
    );
  });

  it('journalise les détails d’une erreur 5xx, cachés au client', () => {
    const { filter, host, reply } = setup();
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(vi.fn());
    const exception = grpcError(GrpcStatus.UNAVAILABLE, 'No connection established');

    filter.catch(exception, host);

    expect(reply).toHaveBeenCalledWith({}, expect.objectContaining({ statusCode: 503 }), 503);
    expect(error).toHaveBeenCalledWith(exception);
  });

  it('laisse les autres exceptions au traitement par défaut de NestJS', () => {
    const { filter, host, reply } = setup();

    filter.catch(new NotFoundException('Offre introuvable.'), host);

    expect(reply).toHaveBeenCalledWith(
      {},
      new NotFoundException('Offre introuvable.').getResponse(),
      404,
    );
  });
});

describe('rpcError', () => {
  it('renvoie une RpcException avec le code et le message', () => {
    const exception = rpcError(GrpcStatus.NOT_FOUND, 'Profil introuvable.');

    expect(exception).toBeInstanceOf(RpcException);
    expect(exception.getError()).toEqual({ code: 5, message: 'Profil introuvable.' });
  });
});
