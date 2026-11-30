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
