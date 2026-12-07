import type { DateRange } from '../types';

export interface FieldError {
  field: string;
  message: string;
}

/** Thrown for any failed API call; `status` is 0 when the server could not be reached. */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldError[];

  constructor(status: number, message: string, fieldErrors: FieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  json?: unknown;
  /** A raw body (e.g. an image), sent with its own Content-Type. */
  blob?: Blob;
}

const dataChangedListeners = new Set<() => void>();

/**
 * Calls `listener` after every successful request other than a GET, i.e. after anything that may
 * have changed data, so views derived from it (like the notification bell) can refresh right away.
 * Returns a function that unsubscribes.
 */
export function onDataChanged(listener: () => void): () => void {
  dataChangedListeners.add(listener);
  return () => {
    dataChangedListeners.delete(listener);
  };
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { json, blob, headers, ...rest } = options;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...rest,
      headers: json === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: blob ?? (json === undefined ? undefined : JSON.stringify(json)),
    });
  } catch {
    throw new ApiError(0, UNREACHABLE_MESSAGE);
  }

  const body: unknown =
    response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) throw toApiError(response.status, body);
  if ((rest.method ?? 'GET').toUpperCase() !== 'GET') {
    dataChangedListeners.forEach((listener) => listener());
  }
  return body as T;
}

const UNREACHABLE_MESSAGE = 'Could not reach the server. Check your connection and try again.';

function toApiError(status: number, body: unknown): ApiError {
  const error =
    typeof body === 'object' && body !== null && 'error' in body
      ? (body as { error: { message?: string; details?: unknown } }).error
      : undefined;
  // A 5xx without our error JSON came from a proxy in front of the API (in development, Vite's
  // when the backend isn't running), so the server itself was never reached.
  if (!error && status >= 500) return new ApiError(0, UNREACHABLE_MESSAGE);
  const fieldErrors = Array.isArray(error?.details) ? (error.details as FieldError[]) : [];
  return new ApiError(status, error?.message ?? `Request failed (${status})`, fieldErrors);
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

/**
 * `?from=…&to=…` for a period (without one, the server's default period), plus each of `filters`
 * that is set, a list as the name repeated (`channelId=1&channelId=3`); nothing for none.
 */
export function periodQuery(
  period?: DateRange,
  filters: Record<string, readonly (string | number)[] | undefined> = {},
): string {
  const params = new URLSearchParams();
  if (period) {
    params.set('from', period.from);
    params.set('to', period.to);
  }
  for (const [name, values] of Object.entries(filters)) {
    for (const value of values ?? []) params.append(name, String(value));
  }
  const search = params.toString();
  return search ? `?${search}` : '';
}
