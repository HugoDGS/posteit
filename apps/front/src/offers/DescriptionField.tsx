import { useId } from 'react';
import {
  FieldError,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  TextField,
} from 'react-aria-components';

import { Markdown } from '../components/Markdown';
import { characterCount } from './character-count';
import styles from './DescriptionField.module.css';

/** Au plus 10 000 caractères, comme le vérifie le service offer. */
export const MAX_DESCRIPTION_LENGTH = 10_000;

const count = new Intl.NumberFormat('fr-FR');

export interface DescriptionFieldProps {
  /** Erreur de saisie, affichée sous le champ et reliée à lui. */
  readonly error?: string;
  readonly onChange: (value: string) => void;
  readonly value: string;
}

/**
 * Description d'une offre, en Markdown, avec un onglet d'aperçu. La saisie
 * n'est pas coupée à la limite : le compteur la signale, pour qu'un texte
 * collé trop long ne perde pas sa fin sans prévenir.
 */
export function DescriptionField({ error, onChange, value }: Readonly<DescriptionFieldProps>) {
  const labelId = useId();
  const hasError = error !== undefined && error !== '';
  const length = characterCount(value);
  const isTooLong = length > MAX_DESCRIPTION_LENGTH;

  return (
    <div className={styles['description']}>
      <Tabs>
        <div className={styles['header']}>
          <span className={styles['label']} id={labelId}>
            Description
          </span>
          <TabList aria-label="Mode de la description" className={styles['tablist']}>
            <Tab className={styles['tab']} id="write">
              Écrire
            </Tab>
            <Tab className={styles['tab']} id="preview">
              Aperçu
            </Tab>
          </TabList>
        </div>
        <TabPanel id="write">
          <TextField
            aria-labelledby={labelId}
            className={styles['field']}
            isInvalid={hasError || isTooLong}
            onChange={onChange}
            value={value}
          >
            <TextArea className={styles['textarea']} rows={12} />
            <div className={styles['footer']}>
              <Text className={styles['hint']} slot="description">
                Markdown accepté. Le HTML est retiré.
              </Text>
              <span className={isTooLong ? styles['over'] : styles['count']}>
                {count.format(length)} / {count.format(MAX_DESCRIPTION_LENGTH)}
              </span>
            </div>
            <FieldError className={styles['error']}>
              {isTooLong && !hasError
                ? `La description dépasse ${count.format(MAX_DESCRIPTION_LENGTH)} caractères.`
                : error}
            </FieldError>
          </TextField>
        </TabPanel>
        <TabPanel className={styles['preview']} id="preview">
          {value.trim() === '' ? (
            <p className={styles['empty']}>Rien à afficher pour l’instant.</p>
          ) : (
            <Markdown>{value}</Markdown>
          )}
        </TabPanel>
      </Tabs>
    </div>
  );
}
