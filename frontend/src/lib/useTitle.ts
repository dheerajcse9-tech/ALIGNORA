import { useEffect } from 'react'

/** Sets the browser tab title for a page (FR-23). */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
