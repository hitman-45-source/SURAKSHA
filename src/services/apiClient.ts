import { DEFAULT_API_BASE_URL } from '@/config/env';

const REQUEST_TIMEOUT_MS = 10_000;
const NETWORK_MAX_RETRIES = 1;
const RETRY_DELAY_MS = 300;

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
    this.name = 'ApiError';
  }
}

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;
  return String(raw).trim().replace(/\/+$/, '');
}

export function getWsBaseUrl(): string {
  const apiBase = getApiBaseUrl();
  try {
    const parsed = new URL(
      apiBase,
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000',
    );
    return parsed.origin.replace(/^http/, 'ws');
  } catch {
    return apiBase.replace(/\/api$/, '').replace(/^http/, 'ws');
  }
}

function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  // Prevent double `/api/api/...` when base ends with `/api` and caller passes `/api/...`
  const cleanPath =
    base.endsWith('/api') && (normalizedPath === '/api' || normalizedPath.startsWith('/api/'))
      ? normalizedPath.slice(4) || '/'
      : normalizedPath;
  return `${base}${cleanPath}`;
}

function getAuthHeaders(): Record<string, string> {
  // Placeholder for future JWT / Bearer token integration
  const token =
    typeof localStorage !== 'undefined' ? localStorage.getItem('suraksha_auth_token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function extractJsonError(
  rawBody: string,
  fallbackStatusText: string,
): {
  message: string;
  details?: unknown;
} {
  if (!rawBody) return { message: fallbackStatusText || 'Request failed' };
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    const detailMessage =
      typeof parsed.detail === 'string'
        ? parsed.detail
        : typeof parsed.message === 'string'
          ? parsed.message
          : typeof parsed.error === 'string'
            ? parsed.error
            : null;
    return {
      message: detailMessage || fallbackStatusText || 'Request failed',
      details: parsed,
    };
  } catch {
    return { message: rawBody || fallbackStatusText };
  }
}

function isNetworkOrTimeoutError(error: unknown): boolean {
  if (error instanceof ApiError) {
    // Only retry transient server/gateway timeouts if needed, NOT 4xx client errors
    return error.status === 0;
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  if (error instanceof TypeError) {
    // Fetch throws TypeError on DNS failure, connection refused, CORS/offline network errors
    return true;
  }
  return error instanceof Error && /network|fetch|timeout|aborted/i.test(error.message);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
        ...(options.headers as Record<string, string> | undefined),
      },
    });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const url = buildApiUrl(path);
  let lastError: unknown;

  for (let attempt = 0; attempt <= NETWORK_MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, options, timeoutMs);

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        const { message, details } = extractJsonError(rawBody, response.statusText);
        throw new ApiError(response.status, message || `HTTP ${response.status}`, details);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const rawJson = await response.text();
      if (!rawJson) {
        throw new ApiError(response.status, 'Empty JSON response from API');
      }
      try {
        return JSON.parse(rawJson) as T;
      } catch (parseErr) {
        throw new ApiError(response.status, 'Invalid JSON response from API', parseErr);
      }
    } catch (error) {
      lastError = error;
      if (attempt < NETWORK_MAX_RETRIES && isNetworkOrTimeoutError(error)) {
        await delay(RETRY_DELAY_MS);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

export const apiClient = {
  get: <T>(path: string) => apiRequest<T>(path, { method: 'GET' }),
  post: <T>(path: string, body: unknown) =>
    apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    apiRequest<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
};
