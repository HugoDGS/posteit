/* v8 ignore file -- sonde lancée par le compose ; sa logique (isFresh) est testée. */
import { HEALTH_FILE, HEALTH_MAX_AGE_MS, isFresh } from './health.js';

process.exitCode = (await isFresh(HEALTH_FILE, HEALTH_MAX_AGE_MS)) ? 0 : 1;
