/**
 * The current time in milliseconds, for Server Components.
 *
 * Server Components render once per request, so reading the clock is safe
 * there. Call this only after dynamic data has been accessed (e.g. after
 * `requireUser()` or `requireBusiness()`, which read request cookies), so the page is never
 * prerendered with a frozen time.
 */
export function requestTime(): number {
  return Date.now();
}
