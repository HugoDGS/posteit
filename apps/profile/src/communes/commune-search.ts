import { type Commune as CommuneMessage } from '@posteit/contracts/profile';

import { type Communes } from './communes.js';

const LIMIT_DEFAULT = 10;
const LIMIT_MAX = 20;

interface Entry {
  code: string;
  key: string;
  name: string;
}

/** Recherche par début de nom dans la table, voir SearchCommunes (profile.proto). */
export class CommuneSearch {
  private readonly entries: readonly Entry[];

  constructor(private readonly communes: Communes) {
    // Clés calculées et triées une fois : noms les plus courts d'abord (le nom
    // exact en tête), puis alphabétique. Une recherche s'arrête dès qu'elle a
    // ses `limit` communes, sans trier.
    this.entries = [...communes]
      .map(([code, { name }]) => ({ code, key: searchKey(name), name }))
      .toSorted(
        (a, b) =>
          a.key.length - b.key.length || a.key.localeCompare(b.key) || a.code.localeCompare(b.code),
      );
  }

  /** `query` et `limit` déjà validés (2 à 100 caractères, limit de 0 à 20). */
  search(query: string, limit: number): CommuneMessage[] {
    const max = limit === 0 ? LIMIT_DEFAULT : Math.min(limit, LIMIT_MAX);
    const code = query.trim().toUpperCase();
    const byCode = this.communes.get(code);

    if (byCode !== undefined) return [toMessage({ code, key: '', name: byCode.name })];

    const key = searchKey(query);

    if (key === '') return [];

    const found: CommuneMessage[] = [];

    for (const entry of this.entries) {
      if (found.length === max) break;
      if (entry.key.startsWith(key)) found.push(toMessage(entry));
    }

    return found;
  }
}

/** Sans accents, casse, tirets ni apostrophes : « L'Haÿ-les-Roses » → « l hay les roses ». */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replaceAll(/[^\da-z]+/g, ' ')
    .trim();
}

/** 69123 → 69, 2A004 → 2A ; outre-mer (97x, 98x) : trois chiffres, 97411 → 974. */
function department(code: string): string {
  return code.startsWith('97') || code.startsWith('98') ? code.slice(0, 3) : code.slice(0, 2);
}

function toMessage({ code, name }: Entry): CommuneMessage {
  return { department: department(code), inseeCode: code, name };
}
