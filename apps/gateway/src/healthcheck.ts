/* v8 ignore file -- sonde lancée par le compose ; sa logique (isHealthy) est testée. */
import { isHealthy } from './health/probe.js';

const port = process.env['GATEWAY_PORT'] ?? '3000';

process.exitCode = (await isHealthy(`http://127.0.0.1:${port}/health`, 3000)) ? 0 : 1;
