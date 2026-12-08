import type { Queue } from 'bullmq';

import { BullModule, getQueueToken, type WorkerHost } from '@nestjs/bullmq';
import { type DynamicModule, Logger, Module } from '@nestjs/common';

import type { JobRunnerConfig } from './config.js';
import type { ProcessorRegistry } from './processors.js';

import { HEALTH_FILE, HealthMonitor } from './health.js';

@Module({})
export class JobsModule {
  /**
   * Enregistre les queues de `config.queues`, leurs seuls processeurs, et la
   * surveillance de leur santé (fichier témoin `healthFile`).
   */
  static register(
    config: JobRunnerConfig,
    registry: ProcessorRegistry,
    healthFile = HEALTH_FILE,
  ): DynamicModule {
    const logger = new Logger(JobsModule.name);
    const processors = config.queues.flatMap((queue) => {
      const forQueue = registry[queue];

      if (forQueue.length === 0) {
        logger.warn(`Aucun processeur pour la queue « ${queue} » : ses jobs attendront.`);
      }

      return forQueue;
    });

    const queueTokens = config.queues.map((name) => getQueueToken(name));

    logger.log(`Queues traitées par cette instance : ${config.queues.join(', ')}.`);

    return {
      imports: [
        BullModule.forRoot({ connection: config.redis }),
        BullModule.registerQueue(...config.queues.map((name) => ({ name }))),
      ],
      module: JobsModule,
      providers: [
        ...processors,
        {
          inject: [...queueTokens, ...processors],
          provide: HealthMonitor,
          useFactory: (...dependencies: unknown[]) =>
            new HealthMonitor(
              healthFile,
              dependencies.slice(0, queueTokens.length) as Queue[],
              dependencies.slice(queueTokens.length) as WorkerHost[],
            ),
        },
      ],
    };
  }
}
