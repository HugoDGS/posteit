/** Queue où profile met l'analyse de chaque CV déposé ; le job-runner la traite. */
export const CV_PARSING_QUEUE = 'cv-parsing';

/**
 * Job d'analyse d'un CV. Le job-runner lit le CV par DownloadCv(userId), pas
 * dans la base de profile. Si le fichier rendu n'est plus fileId, le candidat
 * a redéposé entre-temps : le job est périmé, et le job du nouveau dépôt
 * fera l'analyse.
 */
export interface CvParsingJob {
  fileId: string;
  userId: string;
}

/**
 * jobId = fileId : un même dépôt n'est jamais mis deux fois en queue. Trois
 * essais espacés si l'analyse échoue ; les jobs réussis sont effacés, les
 * derniers échecs gardés pour comprendre.
 */
export const CV_PARSING_JOB_OPTIONS = {
  attempts: 3,
  backoff: { delay: 5000, type: 'exponential' },
  removeOnComplete: true,
  removeOnFail: 100,
} as const;
