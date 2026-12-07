/** Toutes les queues du projet. Un nom absent de cette liste est refusé au démarrage. */
export const QUEUE_NAMES = [
  'cv-parsing',
  'digest',
  'exports',
  'maintenance',
  'matching',
  'notifications',
] as const;

export type QueueName = (typeof QUEUE_NAMES)[number];

export function isQueueName(value: string): value is QueueName {
  return (QUEUE_NAMES as readonly string[]).includes(value);
}
