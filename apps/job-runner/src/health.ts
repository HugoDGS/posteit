import type { WorkerHost } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Fichier témoin de la santé du job-runner. Le processus le réécrit tant que
 * tout va bien ; la sonde du compose (healthcheck.ts) vérifie qu'il est récent.
 * Pas de port ni de curl : il suffit d'un /tmp inscriptible (tmpfs).
 */
export const HEALTH_FILE = path.join(tmpdir(), 'posteit-job-runner.health');
export const HEALTH_INTERVAL_MS = 5000;
/** Au-delà, le processus est bloqué ou mort : trois vérifications manquées. */
export const HEALTH_MAX_AGE_MS = 3 * HEALTH_INTERVAL_MS;

export interface HealthState {
  /** État ioredis de chaque connexion : seul « ready » est sain. */
  readonly redis: readonly string[];
  readonly workers: readonly { queue: string; running: boolean }[];
}

@Injectable()
export class HealthMonitor implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Health');
  private pending = false;
  private reasons: string[] | undefined;
  private stopped = false;
  private timer: NodeJS.Timeout | undefined;
  /** Écriture ou suppression du fichier témoin en cours. */
  private writing: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly file: string,
    private readonly queues: readonly Queue[],
    private readonly hosts: readonly WorkerHost[],
  ) {}

  /** Vérifie l'état, puis écrit le fichier témoin ou le retire. */
  async check(): Promise<string[]> {
    const workers = this.hosts.map(({ worker }) => worker);
    // Connexions des queues et des workers actifs (un worker arrêté ferme les
    // siennes : c'est le worker qu'on signale, pas Redis).
    const active = workers.filter((worker) => worker.isRunning());
    const clients = await Promise.all(
      [...this.queues, ...active].flatMap((owner) => {
        const backend = owner.getBackend();

        return backend.blockingClient === undefined
          ? [backend.client]
          : [backend.client, backend.blockingClient];
      }),
    );
    const reasons = unhealthyReasons({
      redis: clients.map((client) => client.status),
      workers: workers.map((worker) => ({ queue: worker.name, running: worker.isRunning() })),
    });

    // Une vérification finie après l'arrêt ne recrée pas le fichier témoin.
    if (this.stopped) return reasons;
    this.writing =
      reasons.length === 0
        ? writeFile(this.file, new Date().toISOString())
        : rm(this.file, { force: true });
    await this.writing;
    this.logChange(reasons);

    return reasons;
  }

  onApplicationBootstrap(): void {
    // Sans attendre : si Redis est injoignable, une vérification peut rester
    // pendante. Le fichier témoin vieillit alors, et la sonde le voit.
    this.tick();
    this.timer = setInterval(() => {
      this.tick();
    }, HEALTH_INTERVAL_MS);
    this.timer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearInterval(this.timer);
    // Une écriture déjà lancée finirait après le rm et recréerait le fichier.
    await this.writing.catch(() => false);
    await rm(this.file, { force: true });
  }

  private logChange(reasons: string[]): void {
    const summary = reasons.join(', ');

    if (summary === this.reasons?.join(', ')) return;
    if (reasons.length === 0) this.logger.log('En bonne santé.');
    else this.logger.warn(`En mauvaise santé : ${summary}.`);
    this.reasons = reasons;
  }

  /** Une vérification à la fois : la suivante attend la fin de celle en cours. */
  private tick(): void {
    if (this.pending) return;
    this.pending = true;
    this.check()
      .catch((error: unknown) => {
        this.logger.error(`Vérification impossible : ${String(error)}`);
      })
      .finally(() => {
        this.pending = false;
      });
  }
}

/** La sonde : le fichier témoin existe et date de moins de maxAgeMs. */
export async function isFresh(file: string, maxAgeMs: number, now = Date.now()): Promise<boolean> {
  try {
    const { mtimeMs } = await stat(file);

    return now - mtimeMs <= maxAgeMs;
  } catch {
    return false;
  }
}

/** Les raisons d'être malade ; une liste vide veut dire « en bonne santé ». */
export function unhealthyReasons({ redis, workers }: HealthState): string[] {
  const reasons = workers
    .filter((worker) => !worker.running)
    .map((worker) => `worker de la queue « ${worker.queue} » arrêté`);

  if (redis.some((status) => status !== 'ready')) reasons.unshift('Redis injoignable');

  return reasons;
}
