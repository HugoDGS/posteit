import { useState } from 'react';
import {
  Button,
  ComboBox,
  FieldError,
  Group,
  Input,
  type Key,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  type Selection,
  Tag,
  TagGroup,
  TagList,
  Text,
  useFilter,
} from 'react-aria-components';

import type { OfferSkill } from '../api/offers';

import styles from './SkillsPicker.module.css';

/** Au plus 30 compétences par offre, comme le vérifie le service offer. */
export const MAX_SKILLS = 30;

/** Compétence proposée, prise dans le référentiel. */
export interface SkillOption {
  readonly id: string;
  readonly label: string;
}

export interface SkillsPickerProps {
  /** Erreur de saisie, affichée sous le champ et reliée à lui. */
  readonly error?: string;
  readonly onChange: (skills: readonly OfferSkill[]) => void;
  readonly suggestions: readonly SkillOption[];
  readonly value: readonly OfferSkill[];
}

/**
 * Choix des compétences d'une offre. Une compétence ajoutée est souhaitée :
 * le recruteur la rend obligatoire en la sélectionnant, au clic ou à la barre
 * d'espace. Une compétence obligatoire écarte du matching les candidats qui ne
 * l'ont pas, d'où ce choix volontaire.
 */
export function SkillsPicker({ error, onChange, suggestions, value }: Readonly<SkillsPickerProps>) {
  const [query, setQuery] = useState('');
  const { contains } = useFilter({ sensitivity: 'base' });
  const chosen = new Set(value.map((skill) => skill.id));
  const available = suggestions.filter((skill) => !chosen.has(skill.id));
  // La saisie et la liste sont contrôlées : React Aria ne filtre pas, c'est à nous.
  const matching = available.filter((skill) => contains(skill.label, query));
  const isFull = value.length >= MAX_SKILLS;
  const hasError = error !== undefined && error !== '';

  function add(key: Key | null) {
    const skill = available.find((option) => option.id === key);

    if (skill) onChange([...value, { id: skill.id, label: skill.label, mandatory: false }]);
    setQuery('');
  }

  function changeMandatory(selection: Selection) {
    onChange(
      value.map((skill) => ({
        ...skill,
        mandatory: selection === 'all' || selection.has(skill.id),
      })),
    );
  }

  function remove(keys: Set<Key>) {
    onChange(value.filter((skill) => !keys.has(skill.id)));
  }

  return (
    <div className={styles['picker']}>
      <ComboBox
        allowsEmptyCollection
        className={styles['combobox']}
        inputValue={query}
        isDisabled={isFull}
        isInvalid={hasError}
        items={matching}
        onChange={add}
        onInputChange={setQuery}
        // null, et non undefined : le choix reste contrôlé et vide, l'entrée se vide après l'ajout.
        // eslint-disable-next-line unicorn/no-null
        value={null}
      >
        <Label className={styles['label']}>Compétences</Label>
        <Group className={styles['group']}>
          <Input className={styles['input']} placeholder="Ajouter une compétence…" />
          <Button aria-label="Afficher les compétences" className={styles['toggle']}>
            ▾
          </Button>
        </Group>
        <Text className={styles['hint']} slot="description">
          {isFull
            ? `${MAX_SKILLS} compétences au plus : retirez-en une pour en ajouter une autre.`
            : 'Sélectionnez une compétence choisie pour la rendre obligatoire.'}
        </Text>
        <FieldError className={styles['error']}>{error}</FieldError>
        <Popover className={styles['popover']}>
          <ListBox
            className={styles['listbox']}
            renderEmptyState={() => (
              <p className={styles['empty']}>Aucune compétence ne correspond.</p>
            )}
          >
            {(skill: SkillOption) => (
              <ListBoxItem className={styles['option']} id={skill.id}>
                {skill.label}
              </ListBoxItem>
            )}
          </ListBox>
        </Popover>
      </ComboBox>
      <TagGroup
        aria-label="Compétences choisies"
        className={styles['tags']}
        onRemove={remove}
        onSelectionChange={changeMandatory}
        selectedKeys={value.filter((skill) => skill.mandatory).map((skill) => skill.id)}
        selectionMode="multiple"
      >
        <TagList
          className={styles['taglist']}
          items={value}
          renderEmptyState={() => <p className={styles['empty']}>Aucune compétence choisie.</p>}
        >
          {(skill) => (
            <Tag
              className={styles['tag']}
              id={skill.id}
              textValue={`${skill.label}, ${skill.mandatory ? 'obligatoire' : 'souhaitée'}`}
            >
              {skill.label}
              <span className={styles['status']}>
                {skill.mandatory ? 'obligatoire' : 'souhaitée'}
              </span>
              {/* Le nom lu est « Retirer » suivi de celui de la compétence. */}
              <Button aria-label="Retirer" className={styles['remove']} slot="remove">
                ×
              </Button>
            </Tag>
          )}
        </TagList>
      </TagGroup>
      <p className={styles['count']}>
        {value.length} / {MAX_SKILLS}
      </p>
    </div>
  );
}
