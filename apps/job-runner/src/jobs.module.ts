import { BullModule } from '@nestjs/bullmq';
import { type DynamicModule, Logger, Module } from '@nestjs/common';

import type { JobRunnerConfig } from './config.js';
import type { ProcessorRegistry } from './processors.js';

@Module({})
export class JobsModule {
  /** Enregistre les queues de `config.queues` et leurs seuls processeurs. */
  static register(config: JobRunnerConfig, registry: ProcessorRegistry): DynamicModule {
    const logger = new Logger(JobsModule.name);
    const processors = config.queues.flatMap((queue) => {
      const forQueue = registry[queue];

      if (forQueue.length === 0) {
        logger.warn(`Aucun processeur pour la queue « ${queue} » : ses jobs attendront.`);
      }

      return forQueue;
    });

    logger.log(`Queues traitées par cette instance : ${config.queues.join(', ')}.`);

    return {
      imports: [
        BullModule.forRoot({ connection: config.redis }),
        BullModule.registerQueue(...config.queues.map((name) => ({ name }))),
      ],
      module: JobsModule,
      providers: processors,
    };
  }
}
