import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * Opens every new page at the top, as a normal website does. Without this, a link clicked halfway
 * down one page (a GD in the dashboard list, "Open that scorecard") opens the next page halfway down.
 * Back and forward are left to the browser.
 */
export function ScrollToTop() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigationType])

  return null
}
