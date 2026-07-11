import { lazy, type ComponentType } from 'react';

const IMPORT_RETRY_DELAYS_MS = [200, 600];

function wait(delayMs: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, delayMs);
  });
}

async function loadWithRetry<T>(loader: () => Promise<T>) {
  let lastError: unknown;

  for (let attempt = 0; attempt <= IMPORT_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await loader();
    } catch (error) {
      lastError = error;

      if (attempt === IMPORT_RETRY_DELAYS_MS.length) {
        break;
      }

      await wait(IMPORT_RETRY_DELAYS_MS[attempt]);
    }
  }

  throw lastError;
}

export function lazyRoute<
  TModule extends Record<string, unknown>,
  TKey extends keyof TModule,
>(loader: () => Promise<TModule>, exportName: TKey) {
  return lazy(async () => {
    const module = await loadWithRetry(loader);
    const component = module[exportName];

    if (!component) {
      throw new Error(`Route export "${String(exportName)}" was not found.`);
    }

    return {
      default: component as ComponentType,
    };
  });
}
