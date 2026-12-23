// The campaign tag from an ad link (?src=ads1), sent once with a registration.
// Read when the app loads, because routing changes the address later, and kept
// in memory only: no cookie or localStorage may be used for this.
export function readSource(search: string): string | undefined {
  const src = new URLSearchParams(search).get('src')
  return src && /^[a-z0-9]{1,16}$/.test(src) ? src : undefined
}

export const signupSource =
  typeof window === 'undefined' ? undefined : readSource(window.location?.search ?? '')
