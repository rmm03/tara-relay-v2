import { useEffect, useState, type RefObject } from 'react'
import type { Size } from './label-placement'

export function useSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState({ width: 390, height: 460 })
  useEffect(() => {
    const element = ref.current!
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}
