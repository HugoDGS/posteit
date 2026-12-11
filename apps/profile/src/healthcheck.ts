/* v8 ignore file -- sonde du healthcheck du compose, vérifiée au démarrage réel du conteneur. */
import { Client, credentials } from '@grpc/grpc-js';

// Le serveur gRPC répond : il n'écoute qu'une fois Mongo joint et la table
// des communes chargée, sinon profile s'arrête avec le code 1.
const address = (process.env['PROFILE_GRPC_URL'] ?? '127.0.0.1:50054').replace(
  /^0\.0\.0\.0:/,
  '127.0.0.1:',
);
const client = new Client(address, credentials.createInsecure());

process.exitCode = await new Promise<number>((resolve) => {
  client.waitForReady(Date.now() + 3000, (error) => {
    client.close();
    resolve(error === undefined ? 0 : 1);
  });
});
