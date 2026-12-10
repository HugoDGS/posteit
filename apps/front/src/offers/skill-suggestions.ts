import type { SkillOption } from './SkillsPicker';

/**
 * Compétences de test, en attendant le référentiel tenu par l'admin plateforme
 * (#71). Les identifiants suivent la forme prévue : stables et en minuscules.
 */
export const SKILL_SUGGESTIONS: readonly SkillOption[] = [
  { id: 'angular', label: 'Angular' },
  { id: 'docker', label: 'Docker' },
  { id: 'gestion-de-projet', label: 'Gestion de projet' },
  { id: 'git', label: 'Git' },
  { id: 'java', label: 'Java' },
  { id: 'kubernetes', label: 'Kubernetes' },
  { id: 'mongodb', label: 'MongoDB' },
  { id: 'nestjs', label: 'NestJS' },
  { id: 'nodejs', label: 'Node.js' },
  { id: 'postgresql', label: 'PostgreSQL' },
  { id: 'python', label: 'Python' },
  { id: 'react', label: 'React' },
  { id: 'reseaux', label: 'Réseaux' },
  { id: 'scrum', label: 'Scrum' },
  { id: 'typescript', label: 'TypeScript' },
];
