import type { WorkerHost } from '@nestjs/bullmq';
import type { Type } from '@nestjs/common';

import type { QueueName } from './queues.js';

/**
 * Les processeurs de chaque queue. Chaque lot ajoute ici la classe qui traite
 * sa queue, décorée par `@Processor('<queue>')` et héritant de `WorkerHost`.
 * Seuls les processeurs des queues de `JOB_QUEUES` sont chargés.
 */
export type ProcessorRegistry = Record<QueueName, Type<WorkerHost>[]>;

export const PROCESSORS: ProcessorRegistry = {
  'cv-parsing': [],
  digest: [],
  exports: [],
  maintenance: [],
  matching: [],
  notifications: [],
};
