// Static pages only: carries the campaign tag of an ad link (?src=ads1) over to
// links within bpad, so a sign-up can be counted for that campaign. Nothing is
// stored. A separate file because the CSP does not allow inline scripts.
const src = new URLSearchParams(location.search).get('src')
if (src && /^[a-z0-9]{1,16}$/.test(src)) {
  for (const link of document.links) {
    if (link.origin !== location.origin) continue
    const url = new URL(link.href)
    url.searchParams.set('src', src)
    link.href = url.href
  }
}
