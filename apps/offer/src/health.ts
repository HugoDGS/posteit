import { Client, credentials } from '@grpc/grpc-js';

/**
 * Vrai si un serveur gRPC répond à l'adresse donnée dans le délai : la
 * connexion HTTP/2 est établie, sans appeler de RPC ni toucher à Mongo.
 * Mongo injoignable au démarrage arrête déjà le service (code 1).
 */
export function isGrpcServing(address: string, timeoutMs: number): Promise<boolean> {
  const client = new Client(address, credentials.createInsecure());

  return new Promise((resolve) => {
    client.waitForReady(Date.now() + timeoutMs, (error) => {
      client.close();
      resolve(error === undefined);
    });
  });
}

/** 0.0.0.0:50052 (écoute) → 127.0.0.1:50052 (sonde dans le même conteneur). */
export function probeAddress(grpcUrl: string): string {
  return grpcUrl.replace(/^0\.0\.0\.0:/, '127.0.0.1:');
}
