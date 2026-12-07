export interface SafeJsonResult<T> {
  ok: boolean;
  status: number;
  isHtmlFallback: boolean;
  data: T | null;
  error?: string;
}

/**
 * Safely executes fetch() and parses JSON without crashing on HTML SPA fallbacks
 * (e.g. `Unexpected token '<', "<!doctype "... is not valid JSON`).
 */
export async function safeFetchJson<T>(
  url: string,
  options?: RequestInit
): Promise<SafeJsonResult<T>> {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    const rawText = await res.text();
    const trimmed = rawText.trim();

    if (
      !trimmed ||
      trimmed.startsWith('<') ||
      trimmed.toLowerCase().startsWith('<!doctype') ||
      (contentType && contentType.includes('text/html'))
    ) {
      return {
        ok: false,
        status: res.status,
        isHtmlFallback: true,
        data: null,
        error: 'API server route returned HTML instead of JSON.',
      };
    }

    const parsed = JSON.parse(trimmed) as T & { error?: string };
    return {
      ok: res.ok,
      status: res.status,
      isHtmlFallback: false,
      data: parsed,
      error: !res.ok ? parsed.error || `Request failed (${res.status}).` : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      isHtmlFallback: true,
      data: null,
      error: err instanceof Error ? err.message : 'Network error.',
    };
  }
}
