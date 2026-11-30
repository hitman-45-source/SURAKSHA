/**
 * Simulates realistic network latency (300–800 ms) for mock service responses
 * and deep-clones data to avoid accidental mutation of static JSON imports.
 */
export async function mockRequest<T>(dataOrFactory: T | (() => T)): Promise<T> {
  const delayMs = 300 + Math.floor(Math.random() * 500);
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  const raw = typeof dataOrFactory === 'function' ? (dataOrFactory as () => T)() : dataOrFactory;
  return structuredClone(raw);
}

/**
 * Executes a real API request and logs a warning + falls back to mock data if it fails,
 * keeping the SURAKSHA prototype functional even when a backend server is offline.
 */
export async function withMockFallback<T>(
  apiCall: () => Promise<T>,
  fallback: () => T | Promise<T>,
  context: string,
): Promise<T> {
  try {
    return await apiCall();
  } catch (err) {
    console.warn(`[SURAKSHA API] ${context} failed, falling back to mock data:`, err);
    return structuredClone(await fallback());
  }
}
