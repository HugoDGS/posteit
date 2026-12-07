/**
 * google.protobuf.Timestamp, sous la forme que génère ts-proto (forceLong par
 * défaut : seconds en number). Déclaré ici, car ts-proto ne génère ce type que
 * pour les contrats qui l'importent : les deux sont compatibles.
 */
export interface Timestamp {
  nanos: number;
  seconds: number;
}

const MS_PER_SECOND = 1000;
const NANOS_PER_MS = 1_000_000;

/**
 * Timestamp reçu vers Date, à la milliseconde. Un message absent arrive en
 * null avec les options du loader (et non en undefined, comme le dit le type
 * généré) : les deux donnent undefined.
 */
export function toDate(timestamp: null | Timestamp | undefined): Date | undefined {
  if (timestamp === null || timestamp === undefined) {
    return undefined;
  }

  return new Date(timestamp.seconds * MS_PER_SECOND + Math.floor(timestamp.nanos / NANOS_PER_MS));
}

/**
 * Date vers Timestamp, pour un champ à envoyer. Accepte null et undefined,
 * qui donnent undefined : le champ n'est alors pas envoyé.
 */
export function toTimestamp(date: Date): Timestamp;
export function toTimestamp(date: Date | null | undefined): Timestamp | undefined;
export function toTimestamp(date: Date | null | undefined): Timestamp | undefined {
  if (date === null || date === undefined) {
    return undefined;
  }

  const ms = date.getTime();

  if (Number.isNaN(ms)) {
    throw new RangeError('toTimestamp : date invalide');
  }

  // Math.floor, et non Math.trunc : avant 1970, nanos doit rester positif.
  const seconds = Math.floor(ms / MS_PER_SECOND);

  return { nanos: (ms - seconds * MS_PER_SECOND) * NANOS_PER_MS, seconds };
}
