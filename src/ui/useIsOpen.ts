import { useEffect, useRef } from 'react'

/** Whether this screen is still the one shown, for work that ends after a wait. */
export function useIsOpen() {
  const isOpen = useRef(false)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])
  return isOpen
}
