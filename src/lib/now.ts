// Request-time clock for dynamic Server Components.
// Isolated in its own module on purpose: the React Compiler purity rule
// bans Date.now() inside components, but a dynamic Server Component runs
// once per request on the server — there is no client re-render, so a
// request-time read is exactly what we want (e.g. "is this lock still active?").
export function requestNowMs(): number {
  return Date.now();
}
