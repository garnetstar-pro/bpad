import { useEffect, useState, type RefObject } from 'react'

// State of a window that can cover the whole page. While it does, everything
// it hides, up to the `within` ancestor, is out of reach of the keyboard.
export function useMaximized(root: RefObject<HTMLElement | null>, within: string) {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    if (!maximized) return
    const covered: Element[] = []
    for (let el: Element | null = root.current; el && !el.matches(within); el = el.parentElement) {
      covered.push(...Array.from(el.parentElement?.children ?? []).filter((c) => c !== el && !c.hasAttribute('inert')))
    }
    covered.forEach((el) => el.setAttribute('inert', ''))
    return () => covered.forEach((el) => el.removeAttribute('inert'))
  }, [maximized, root, within])
  return [maximized, setMaximized] as const
}
