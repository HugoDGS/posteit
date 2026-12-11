import { useState } from 'react';
import {
  ComboBox,
  FieldError,
  Input,
  type Key,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Text,
  useAsyncList,
} from 'react-aria-components';

import type { ApiResult } from '../api/client';
import type { Commune } from '../api/profiles';

import styles from './CommunePicker.module.css';

/** La gateway refuse une recherche plus courte. */
export const MIN_QUERY_LENGTH = 2;

export interface CommunePickerProps {
  /** Erreur de saisie, affichée sous le champ et reliée à lui. */
  readonly error?: string;
  readonly onChange: (commune: Commune | undefined) => void;
  /** Recherche à la gateway ; remplacée dans les tests. */
  readonly search: (query: string, signal: AbortSignal) => Promise<ApiResult<readonly Commune[]>>;
  readonly value: Commune | undefined;
}

/**
 * Choix de la commune dans la table de profile, par début de nom. Chaque
 * frappe annule la recherche précédente. Le département s'affiche à côté du
 * nom : il distingue les homonymes (Saint-Denis 93 et 974).
 */
export function CommunePicker({ error, onChange, search, value }: Readonly<CommunePickerProps>) {
  const [failure, setFailure] = useState<string>();
  const list = useAsyncList<Commune>({
    // La saisie de départ est la commune déjà choisie : elle reste dans la liste.
    initialFilterText: value?.name ?? '',
    async load({ filterText = '', signal }) {
      const query = filterText.trim();

      // eslint-disable-next-line @typescript-eslint/no-misused-spread -- on compte des caractères
      if ([...query].length < MIN_QUERY_LENGTH) return { items: [] };

      const result = await search(query, signal);

      if (result.ok) {
        setFailure(undefined);

        return { items: result.data };
      }
      if (result.error.kind !== 'aborted') setFailure(result.error.message);

      return { items: [] };
    },
  });
  // La commune choisie reste une option, même quand la recherche ne la rend plus.
  const items =
    value === undefined || list.items.some((commune) => commune.inseeCode === value.inseeCode)
      ? list.items
      : [value, ...list.items];
  const message = error ?? failure;

  function choose(key: Key | null) {
    onChange(items.find((commune) => commune.inseeCode === key));
  }

  return (
    <ComboBox
      allowsEmptyCollection
      className={styles['picker']}
      inputValue={list.filterText}
      isInvalid={message !== undefined}
      items={items}
      onChange={choose}
      onInputChange={(text) => {
        list.setFilterText(text);
      }}
      // null, et non undefined : le choix reste contrôlé quand rien n'est choisi.
      // eslint-disable-next-line unicorn/no-null
      value={value?.inseeCode ?? null}
    >
      <Label className={styles['label']}>Commune</Label>
      <Input className={styles['input']} placeholder="Tapez le début du nom…" />
      <Text className={styles['hint']} slot="description">
        {value === undefined
          ? 'Tapez le début du nom, puis choisissez dans la liste.'
          : `Commune choisie : ${value.name} (${value.department}).`}
      </Text>
      <FieldError className={styles['error']}>{message}</FieldError>
      <Popover className={styles['popover']}>
        <ListBox
          className={styles['listbox']}
          renderEmptyState={() => (
            <p className={styles['empty']}>
              {list.isLoading ? 'Recherche…' : 'Aucune commune ne correspond.'}
            </p>
          )}
        >
          {(commune: Commune) => (
            <ListBoxItem
              className={styles['option']}
              id={commune.inseeCode}
              textValue={commune.name}
            >
              {commune.name} <span className={styles['department']}>{commune.department}</span>
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
