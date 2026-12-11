import { useEffect, useRef } from 'react'
import './PortraitReveal.css'

const MIN_RADIUS = 86
const MAX_RADIUS = 156
const RADIUS_RATIO = 0.38

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function getLocalPoint(root, clientX, clientY, angle) {
  const rect = root.getBoundingClientRect()
  const width = root.offsetWidth
  const height = root.offsetHeight
  const dx = clientX - (rect.left + rect.width / 2)
  const dy = clientY - (rect.top + rect.height / 2)
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)

  return {
    x: cos * dx + sin * dy + width / 2,
    y: -sin * dx + cos * dy + height / 2,
    width,
  }
}

function getRotation(card) {
  if (!card) return 0

  const transform = window.getComputedStyle(card).transform
  if (!transform || transform === 'none') return 0

  const matrix = transform.match(/matrix\(([^)]+)\)/)
  if (!matrix) return 0

  const [a, b] = matrix[1].split(',').map(Number)
  return Math.atan2(b, a)
}

export default function PortraitReveal({ src, alt }) {
  const rootRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined

    const card = root.closest('.portrait-card')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    let angle = getRotation(card)
    let spotRadius = clamp(root.offsetWidth * RADIUS_RATIO, MIN_RADIUS, MAX_RADIUS)
    let frame = 0
    let lastTime = 0

    const state = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      radius: spotRadius * 0.78,
      targetRadius: spotRadius,
      alpha: 0,
      targetAlpha: 0,
      active: false,
    }

    const write = () => {
      root.style.setProperty('--reveal-x', `${state.x.toFixed(2)}px`)
      root.style.setProperty('--reveal-y', `${state.y.toFixed(2)}px`)
      root.style.setProperty('--reveal-radius', `${state.radius.toFixed(2)}px`)
      root.style.setProperty(
        '--reveal-glow-radius',
        `${(state.radius * 1.16).toFixed(2)}px`,
      )
      root.style.setProperty('--reveal-alpha', state.alpha.toFixed(3))
    }

    const settle = () =>
      Math.abs(state.targetAlpha - state.alpha) < 0.001 &&
      Math.abs(state.targetRadius - state.radius) < 0.04 &&
      Math.abs(state.targetX - state.x) < 0.04 &&
      Math.abs(state.targetY - state.y) < 0.04

    const tick = (time) => {
      frame = 0
      const delta = Math.min(time - lastTime || 16, 42)
      lastTime = time

      const snap = reduceMotion.matches
      const followEase = snap ? 1 : 1 - Math.exp(-delta / 64)
      const lensEase = snap ? 1 : 1 - Math.exp(-delta / 110)

      state.x += (state.targetX - state.x) * followEase
      state.y += (state.targetY - state.y) * followEase
      state.radius += (state.targetRadius - state.radius) * lensEase
      state.alpha += (state.targetAlpha - state.alpha) * (snap ? 1 : 1 - Math.exp(-delta / 130))

      if (settle()) {
        state.x = state.targetX
        state.y = state.targetY
        state.radius = state.targetRadius
        state.alpha = state.targetAlpha
        write()
        return
      }

      write()
      frame = window.requestAnimationFrame(tick)
    }

    const schedule = () => {
      if (frame) return
      lastTime = performance.now()
      frame = window.requestAnimationFrame(tick)
    }

    const updateSpot = (event) => {
      const point = getLocalPoint(root, event.clientX, event.clientY, angle)
      spotRadius = clamp(point.width * RADIUS_RATIO, MIN_RADIUS, MAX_RADIUS)
      state.targetX = point.x
      state.targetY = point.y
      state.targetRadius = spotRadius

      if (!state.active && state.alpha < 0.02) {
        state.x = point.x
        state.y = point.y
        state.radius = spotRadius * 0.78
        state.alpha = 0
      }

      state.active = true

      state.targetAlpha = 1
      schedule()
    }

    const handleEnter = (event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      updateSpot(event)
    }

    const handleMove = (event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      updateSpot(event)
    }

    const handleLeave = () => {
      state.active = false
      state.targetAlpha = 0
      state.targetRadius = spotRadius * 1.24
      schedule()
    }

    const handleResize = () => {
      angle = getRotation(card)
      spotRadius = clamp(root.offsetWidth * RADIUS_RATIO, MIN_RADIUS, MAX_RADIUS)
      if (!state.active) {
        state.radius = spotRadius
        state.targetRadius = spotRadius
      } else if (state.targetAlpha > 0) {
        state.targetRadius = spotRadius
      }
      schedule()
    }

    const resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(root)
    write()

    root.addEventListener('pointerenter', handleEnter)
    root.addEventListener('pointermove', handleMove)
    root.addEventListener('pointerleave', handleLeave)
    finePointer.addEventListener('change', handleResize)

    return () => {
      resizeObserver.disconnect()
      finePointer.removeEventListener('change', handleResize)
      root.removeEventListener('pointerenter', handleEnter)
      root.removeEventListener('pointermove', handleMove)
      root.removeEventListener('pointerleave', handleLeave)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className="portrait-reveal" ref={rootRef}>
      <img
        className="portrait-reveal__base"
        src={src}
        alt={alt}
        draggable={false}
      />
      <img
        className="portrait-reveal__glow"
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <img
        className="portrait-reveal__color"
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    </div>
  )
}
