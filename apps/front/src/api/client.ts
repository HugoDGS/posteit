/** Adresse de la gateway en local, si VITE_API_URL n'est pas définie. */
export const DEFAULT_API_URL = 'http://127.0.0.1:3000';

export interface ApiClient {
  /**
   * Appelle la gateway. `path` commence par `/`. Le type `T` de la réponse
   * n'est pas vérifié à l'exécution : il doit suivre le contrat de la gateway
   * (Swagger).
   */
  request<T>(path: string, options?: RequestOptions): Promise<ApiResult<T>>;
}

export interface ApiClientOptions {
  readonly baseUrl?: string;
  /** Remplacé dans les tests par un fetch simulé. */
  readonly fetch?: typeof fetch;
}

/**
 * Erreur d'un appel à l'API, à traiter selon son `kind` :
 * - `http` : la gateway a répondu avec un statut d'erreur (4xx, 5xx) ;
 * - `network` : la gateway n'a pas répondu (hors ligne, arrêtée, CORS refusé) ;
 * - `invalid-response` : la réponse n'est pas du JSON valide ;
 * - `aborted` : l'appel a été annulé, par exemple au démontage d'un composant.
 *
 * `message` peut être montré à l'utilisateur.
 */
export type ApiError =
  | { readonly kind: 'aborted'; readonly message: string }
  | {
      readonly kind: 'http';
      readonly message: string;
      /** Tous les messages renvoyés, un par champ refusé pour une erreur de validation. */
      readonly messages: readonly string[];
      readonly status: number;
    }
  | { readonly kind: 'invalid-response'; readonly message: string; readonly status: number }
  | { readonly kind: 'network'; readonly message: string };

/** Résultat d'un appel : les erreurs sont renvoyées, jamais levées. */
export type ApiResult<T> =
  { readonly data: T; readonly ok: true } | { readonly error: ApiError; readonly ok: false };

export interface RequestOptions {
  /** Corps de la requête, envoyé en JSON ; un FormData part tel quel, en multipart. */
  readonly body?: unknown;
  readonly method?: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';
  /** `blob` pour un fichier à télécharger ; les erreurs restent lues en JSON. */
  readonly responseType?: 'blob' | 'json';
  readonly signal?: AbortSignal;
  /** Jeton d'accès reçu à la connexion, envoyé en « Authorization: Bearer … ». */
  readonly token?: string;
}

const NETWORK_ERROR_MESSAGE = 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.';
const INVALID_RESPONSE_MESSAGE = 'Réponse inattendue du serveur, réessayez plus tard.';
const ABORTED_MESSAGE = 'La requête a été annulée.';

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = withoutTrailingSlashes(options.baseUrl ?? apiUrlFromEnvironment());
  // Lu à chaque appel, pas à la création : le client suit un fetch remplacé ensuite.
  const fetchFunction = options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  return {
    // T est le type que l'appelant attend : la réponse n'est pas vérifiée (voir ApiClient).
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    async request<T>(
      path: string,
      { body, method = 'GET', responseType = 'json', signal, token }: RequestOptions = {},
    ) {
      const headers = new Headers({ Accept: 'application/json' });
      // Le navigateur écrit lui-même le Content-Type d'un FormData, avec sa frontière.
      const isForm = body instanceof FormData;

      if (body !== undefined && !isForm) headers.set('Content-Type', 'application/json');
      if (token !== undefined) headers.set('Authorization', `Bearer ${token}`);

      let response: Response;

      try {
        response = await fetchFunction(`${baseUrl}${path}`, {
          body: body === undefined || isForm ? body : JSON.stringify(body),
          headers,
          method,
          signal,
        });
      } catch (error) {
        return failure(
          isAbortError(error)
            ? { kind: 'aborted', message: ABORTED_MESSAGE }
            : { kind: 'network', message: NETWORK_ERROR_MESSAGE },
        );
      }

      let payload: unknown;

      try {
        payload =
          responseType === 'blob' && response.ok ? await response.blob() : await readJson(response);
      } catch (error) {
        if (isAbortError(error)) return failure({ kind: 'aborted', message: ABORTED_MESSAGE });
        if (response.ok) {
          return failure({
            kind: 'invalid-response',
            message: INVALID_RESPONSE_MESSAGE,
            status: response.status,
          });
        }
        // Une erreur sans corps JSON (proxy, page HTML) reste une erreur HTTP.
        payload = undefined;
      }

      if (!response.ok) return failure(httpError(response, payload));

      // Le corps n'est pas vérifié : son type est celui du contrat de la gateway.
      return { data: payload as T, ok: true };
    },
  };
}

/** Client de l'application, vers la gateway de VITE_API_URL. */
export const api = createApiClient();

function apiUrlFromEnvironment(): string {
  const configured = import.meta.env.VITE_API_URL;

  return configured === undefined || configured === '' ? DEFAULT_API_URL : configured;
}

function failure(error: ApiError): ApiResult<never> {
  return { error, ok: false };
}

/**
 * Les erreurs de la gateway suivent le format de NestJS :
 * `{ statusCode, error, message }`, où `message` est une liste pour une erreur
 * de validation.
 */
function httpError(response: Response, payload: unknown): ApiError {
  const messages = messagesFrom(payload);
  const fallback = response.statusText === '' ? `Erreur ${response.status}` : response.statusText;

  return {
    kind: 'http',
    message: messages[0] ?? fallback,
    messages,
    status: response.status,
  };
}

/** Par son nom et non par instanceof DOMException, qui varie selon l'environnement (navigateur, Node). */
function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

function messagesFrom(payload: unknown): string[] {
  if (typeof payload !== 'object' || payload === null || !('message' in payload)) return [];

  const { message } = payload;

  if (typeof message === 'string') return [message];
  if (Array.isArray(message)) return message.filter((item) => typeof item === 'string');

  return [];
}

/** Une réponse vide (204 No Content) donne `undefined`. */
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();

  return text === '' ? undefined : (JSON.parse(text) as unknown);
}

function withoutTrailingSlashes(url: string): string {
  let end = url.length;

  while (end > 0 && url[end - 1] === '/') end -= 1;

  return url.slice(0, end);
}
