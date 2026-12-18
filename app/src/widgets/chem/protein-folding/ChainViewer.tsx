import { useEffect, useRef, useState } from 'react'
import type { Dispatch, PointerEvent as ReactPointerEvent, ReactNode, SetStateAction } from 'react'
import { SOLVENTS } from './model'
import type { DisulfideBond, Point, Solvent } from './model'
import { RESIDUES } from './residues'
import type { Residue } from './residues'

const WIDTH = 750
const HEIGHT = 295
const MIN_ZOOM = 0.5
const MAX_ZOOM = 6

interface View {
  scale: number
  center: Point
}

interface Camera {
  zoom: number
  center: Point
}

interface Drag {
  id: number
  index: number | null
  start: Point
  view: View
  residueStart: Point | null
  moved: boolean
}

export interface ChainFrame {
  sequence: readonly Residue[]
  positions: Float64Array
  disulfides: readonly DisulfideBond[]
  solvent: Solvent
  exposure: number | null
  internalEnergy: number
  step: number
  title: string
}

interface Props {
  sequence: readonly Residue[]
  positions: Float64Array
  disulfides: readonly DisulfideBond[]
  solvent: Solvent
  labels: boolean
  selected: number | null
  running: boolean
  canMove: boolean
  onInspect: (index: number) => void
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (index: number, target: Point) => void
}

function bounds(positions: Float64Array) {
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (let i = 0; i < positions.length; i += 2) {
    left = Math.min(left, positions[i])
    right = Math.max(right, positions[i])
    top = Math.min(top, positions[i + 1])
    bottom = Math.max(bottom, positions[i + 1])
  }
  return { width: right - left, height: bottom - top, center: { x: (left + right) / 2, y: (top + bottom) / 2 } }
}

function chainPoints(positions: Float64Array, view: View, width = WIDTH, height = HEIGHT) {
  return Array.from({ length: positions.length / 2 }, (_, index) => ({
    x: width / 2 + (positions[index * 2] - view.center.x) * view.scale,
    y: height / 2 + (positions[index * 2 + 1] - view.center.y) * view.scale,
  }))
}

function bondLine(points: Point[]) {
  return points.map(({ x, y }) => `${x},${y}`).join(' ')
}

function DisulfideLinks({ bonds, points }: { bonds: readonly DisulfideBond[]; points: Point[] }) {
  return bonds.map(([a, b]) => {
    const start = points[a]
    const end = points[b]
    const dx = end.x - start.x
    const dy = end.y - start.y
    // Lift the link off the backbone when the chain is drawn straight.
    const bend = Math.min(0.3, 48 / Math.max(1, Math.hypot(dx, dy)))
    const controlX = (start.x + end.x) / 2 + dy * bend
    const controlY = (start.y + end.y) / 2 - dx * bend
    return <path key={`${a}-${b}`} className="pf-disulfide-link"
      d={`M ${start.x} ${start.y} Q ${controlX} ${controlY} ${end.x} ${end.y}`} fill="none" />
  })
}

function describeDisulfides(bonds: readonly DisulfideBond[]) {
  return bonds.map(([a, b]) => `. Disulfide bond between cysteines ${a + 1} and ${b + 1}`).join('')
}

function pointerInSvg(svg: SVGSVGElement, x: number, y: number) {
  const transform = svg.getScreenCTM()
  return transform ? new DOMPoint(x, y).matrixTransform(transform.inverse()) : null
}

function zoomCamera(previous: Camera | null, factor: number, center: Point, baseScale: number, offset = { x: 0, y: 0 }) {
  const previousZoom = previous?.zoom ?? 1
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, previousZoom * factor))
  if (zoom === previousZoom) return previous
  const origin = previous?.center ?? center
  const shift = (1 / previousZoom - 1 / zoom) / baseScale
  return { zoom, center: { x: origin.x + offset.x * shift, y: origin.y + offset.y * shift } }
}

function listenForPointerZoom(target: HTMLElement | SVGSVGElement, zoomAt: (factor: number, x: number, y: number) => void) {
  function wheel(event: Event) {
    if (!(event instanceof WheelEvent) || !event.ctrlKey || !event.cancelable) return
    event.preventDefault()
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? target.clientHeight : 1
    zoomAt(Math.exp(-event.deltaY * units * 0.008), event.clientX, event.clientY)
  }

  // Safari reports trackpad pinches as gesture events with a cumulative scale.
  let previousScale = 1
  function gestureStart(event: Event) {
    event.preventDefault()
    previousScale = 1
  }
  function gestureChange(event: Event) {
    const gesture = event as MouseEvent & { scale: number }
    if (!Number.isFinite(gesture.scale) || gesture.scale <= 0) return
    event.preventDefault()
    zoomAt(gesture.scale / previousScale, gesture.clientX, gesture.clientY)
    previousScale = gesture.scale
  }

  target.addEventListener('wheel', wheel, { passive: false })
  target.addEventListener('gesturestart', gestureStart, { passive: false })
  target.addEventListener('gesturechange', gestureChange, { passive: false })
  return () => {
    target.removeEventListener('wheel', wheel)
    target.removeEventListener('gesturestart', gestureStart)
    target.removeEventListener('gesturechange', gestureChange)
  }
}

function ViewerZoom({ label, zoom, onZoom, onReset }: {
  label: string
  zoom: number
  onZoom: (factor: number) => void
  onReset: () => void
}) {
  return <div className="pf-zoom" role="group" aria-label={label}>
    <button type="button" className="btn btn--outline" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => onZoom(1 / 1.5)}>−</button>
    <button type="button" className="btn btn--outline" aria-label="Reset view" onClick={onReset}>{Math.round(zoom * 100)}%</button>
    <button type="button" className="btn btn--outline" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => onZoom(1.5)}>+</button>
  </div>
}

export function ChainViewer({ sequence, positions, disulfides, solvent, labels, selected, running, canMove, onInspect, onDragStart, onDragEnd, onMove }: Props) {
  const [camera, setCamera] = useState<Camera | null>(null)
  const [dragging, setDragging] = useState(false)
  const [frozenView, setFrozenView] = useState<View | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  const { center: { x: centerX, y: centerY } } = bounds(positions)
  const center = { x: centerX, y: centerY }
  const fitCenter = useRef(center)
  // Use the starting chain length to set the scale for the entire run.
  const baseScale = Math.min(42, (WIDTH - 84) / (sequence.length - 1))
  const zoom = camera?.zoom ?? 1
  const view = frozenView ?? { center: camera?.center ?? center, scale: baseScale * zoom }
  const points = chainPoints(positions, view)
  const last = points[points.length - 1]
  const radius = Math.min(13, Math.max(3, view.scale * 0.41))
  const showBeadText = labels && radius >= 7

  useEffect(() => {
    fitCenter.current = { x: centerX, y: centerY }
  }, [centerX, centerY])

  useEffect(() => {
    const node = svg.current
    const listenerTarget = frame.current
    if (!node || !listenerTarget) return

    return listenForPointerZoom(listenerTarget, (factor, x, y) => {
      if (drag.current) return
      const anchor = pointerInSvg(node, x, y)
      if (!anchor) return
      setCamera(previous => zoomCamera(previous, factor, fitCenter.current, baseScale, {
        x: anchor.x - WIDTH / 2,
        y: anchor.y - HEIGHT / 2,
      }))
    })
  }, [baseScale])

  function startPointer(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current) return
    const bead = (event.target as Element).closest<SVGGElement>('[data-residue]')
    const index = bead && !event.altKey ? Number(bead.dataset.residue) : null
    if (index === null && !camera) return
    const start = pointerInSvg(event.currentTarget, event.clientX, event.clientY)
    if (!start) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const residueStart = index === null ? null : { x: positions[index * 2], y: positions[index * 2 + 1] }
    drag.current = { id: event.pointerId, index, start, view, residueStart, moved: false }
  }

  function movePointer(event: ReactPointerEvent<SVGSVGElement>) {
    const active = drag.current
    if (!active || event.pointerId !== active.id) return
    const point = pointerInSvg(event.currentTarget, event.clientX, event.clientY)
    if (!point) return
    const dx = point.x - active.start.x
    const dy = point.y - active.start.y
    if (!active.moved) {
      const width = event.currentTarget.getBoundingClientRect().width
      if (Math.hypot(dx, dy) * width / WIDTH < 4 || (active.index !== null && !canMove)) return
      active.moved = true
      setDragging(true)
      if (active.index !== null) {
        setFrozenView(active.view)
        onDragStart()
      }
    }

    const { center: origin, scale } = active.view
    if (active.index === null) {
      setCamera({ zoom: scale / baseScale, center: { x: origin.x - dx / scale, y: origin.y - dy / scale } })
    } else if (active.residueStart) {
      onMove(active.index, {
        x: active.residueStart.x + dx / scale,
        y: active.residueStart.y + dy / scale,
      })
    }
  }

  function finishPointer(event: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
    setFrozenView(null)
    if (active.index === null) return
    if (active.moved) onDragEnd()
    else if (!running && !cancelled) onInspect(active.index)
  }

  function adjustZoom(factor: number) {
    setCamera(previous => zoomCamera(previous, factor, center, baseScale))
  }

  return <div className="pf-viewer">
    <div ref={frame} className={`pf-chain-frame ${solvent === 'nonpolar' ? 'pf-nonpolar-solvent' : ''}`}>
      <span className="pf-solvent-tag">
        <span className="pf-solvent-swatch" aria-hidden="true" />
        {SOLVENTS[solvent]}
      </span>
      <svg className={`pf-chain ${camera ? 'pf-chain-pannable' : ''} ${dragging ? 'pf-chain-dragging' : ''}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`} ref={svg} role="img" aria-label={`Two-dimensional amino acid chain${describeDisulfides(disulfides)}`}
        onPointerDown={startPointer} onPointerMove={movePointer} onPointerUp={event => finishPointer(event, false)}
        onPointerCancel={event => finishPointer(event, true)} onLostPointerCapture={event => finishPointer(event, true)}>
        <polyline points={bondLine(points)} fill="none" stroke="var(--hw-secondary-black)" strokeWidth="2.2" />
        <DisulfideLinks bonds={disulfides} points={points} />
        <text x={points[0].x - radius - 9} y={points[0].y - radius - 1} className="pf-terminal">N</text>
        <text x={last.x + radius + 3} y={last.y + radius + 10} className="pf-terminal">C</text>
        {points.map((point, index) => {
          const amino = RESIDUES[sequence[index]]
          return <g key={index} transform={`translate(${point.x}, ${point.y})`} className="pf-bead" data-residue={index}>
            <title>{index + 1}. {amino.name} ({amino.code})</title>
            <circle r={radius + 3} fill="transparent" />
            {selected === index && <circle r={radius + 3} fill="none" stroke="var(--hw-gold)" strokeWidth="3" />}
            <circle r={radius} className={amino.polar ? 'pf-polar' : 'pf-nonpolar'} stroke="var(--hw-secondary-black)" strokeWidth="1" />
            {showBeadText && <text y={radius * 0.38} textAnchor="middle" className="pf-chain-code" style={{ fontSize: Math.min(11, radius * 0.77) }}>{amino.code}</text>}
            {amino.polar ? <circle cy={showBeadText ? -radius * 0.55 : 0} r={radius * 0.13} /> :
              <path d={`M ${-radius * 0.25} ${showBeadText ? -radius * 0.55 : 0} h ${radius * 0.5}`} stroke="currentColor" />}
          </g>
        })}
      </svg>
      <ViewerZoom label="Viewer zoom" zoom={zoom} onZoom={adjustZoom} onReset={() => setCamera(null)} />
    </div>
    {camera && <small className="pf-secondary pf-pan-hint">Drag the background to pan. Select the zoom percentage to reset the view.</small>}
    {labels && !showBeadText && <small className="pf-secondary pf-pan-hint">Zoom in for three-letter codes.</small>}
  </div>
}

function ComparisonChain({ frame, points, scale, closeUp = false }: {
  frame: ChainFrame; points: Point[]; scale: number; closeUp?: boolean
}) {
  return <>
    <polyline points={bondLine(points)} fill="none" stroke="var(--hw-secondary-black)" strokeWidth={closeUp ? 1.5 : 3} />
    <DisulfideLinks bonds={frame.disulfides} points={points} />
    {points.map(({ x, y }, index) =>
      <circle key={index} cx={x} cy={y} r={Math.min(10, scale * 0.4)} className={RESIDUES[frame.sequence[index]].polar ? 'pf-polar' : 'pf-nonpolar'} />,
    )}
  </>
}

function ComparisonPlot({ label, frame, width, height, fit, camera, setCamera, sharedFit }: {
  label: string
  frame: ChainFrame
  width: number
  height: number
  fit: View
  camera: Camera | null
  setCamera: Dispatch<SetStateAction<Camera | null>>
  sharedFit: boolean
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: number; start: Point; view: View; zoom: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const fitRef = useRef(fit)
  const zoom = camera?.zoom ?? 1
  const view = { center: camera?.center ?? fit.center, scale: fit.scale * zoom }

  useEffect(() => {
    fitRef.current = fit
  }, [fit])

  useEffect(() => {
    const node = svg.current
    if (!node) return
    return listenForPointerZoom(node, (factor, x, y) => {
      if (drag.current) return
      const anchor = pointerInSvg(node, x, y)
      if (!anchor) return
      setCamera(previous => zoomCamera(previous, factor, fitRef.current.center, fitRef.current.scale, {
        x: anchor.x - width / 2,
        y: anchor.y - height / 2,
      }))
    })
  }, [width, height, setCamera])

  function startPointer(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current || (event.pointerType === 'touch' && !camera)) return
    const start = pointerInSvg(event.currentTarget, event.clientX, event.clientY)
    if (!start) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, start, view, zoom }
    setDragging(true)
  }

  function movePointer(event: ReactPointerEvent<SVGSVGElement>) {
    const active = drag.current
    if (!active || event.pointerId !== active.id) return
    const point = pointerInSvg(event.currentTarget, event.clientX, event.clientY)
    if (!point) return
    const { center, scale } = active.view
    setCamera({ zoom: active.zoom, center: {
      x: center.x - (point.x - active.start.x) / scale,
      y: center.y - (point.y - active.start.y) / scale,
    } })
  }

  function finishPointer(event: ReactPointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
  }

  return <>
    <svg ref={svg} className={`pf-comparison-drawing${camera ? ' pf-chain-pannable' : ''}${dragging ? ' pf-chain-dragging' : ''}`}
      viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`${label} chain shape${sharedFit ? ' at the shared comparison scale' : ''}${describeDisulfides(frame.disulfides)}`}
      onPointerDown={startPointer} onPointerMove={movePointer} onPointerUp={finishPointer}
      onPointerCancel={finishPointer} onLostPointerCapture={finishPointer}>
      <ComparisonChain frame={frame} points={chainPoints(frame.positions, view, width, height)} scale={view.scale} closeUp />
    </svg>
    <ViewerZoom label={`${label} zoom`} zoom={zoom}
      onZoom={factor => setCamera(previous => zoomCamera(previous, factor, fit.center, fit.scale))} onReset={() => setCamera(null)} />
  </>
}

export function ComparisonShapes({ baseline, current, closeUp }: {
  baseline: ChainFrame | null
  current: ChainFrame
  closeUp?: { baselineAction: ReactNode }
}) {
  const expanded = Boolean(closeUp)
  const currentPlot = useRef<HTMLDivElement>(null)
  const [plotSize, setPlotSize] = useState({ width: WIDTH, height: HEIGHT })
  const [baselineCamera, setBaselineCamera] = useState<Camera | null>(null)
  const [currentCamera, setCurrentCamera] = useState<Camera | null>(null)

  useEffect(() => {
    const plot = currentPlot.current
    if (!expanded || !plot) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setPlotSize({ width, height })
    })
    observer.observe(plot)
    return () => observer.disconnect()
  }, [expanded])

  const { width, height } = expanded ? plotSize : { width: WIDTH, height: HEIGHT }
  const currentBounds = bounds(current.positions)
  const savedBounds = baseline ? bounds(baseline.positions) : currentBounds
  const fitScale = Math.min(
    42,
    Math.max(1, width - (expanded ? 32 : 70)) / Math.max(1, savedBounds.width, currentBounds.width),
    Math.max(1, height - (expanded ? 96 : 54)) / Math.max(1, savedBounds.height, currentBounds.height),
  )
  const differentSequences = baseline && (baseline.title !== current.title || baseline.sequence.length !== current.sequence.length)

  return <>
    {expanded && <div className="pf-comparison-zoom">
      <button className="btn btn--outline" onClick={() => {
        setBaselineCamera(null)
        setCurrentCamera(null)
      }}>Fit both</button>
      <small className="pf-secondary">Zoom in, then drag to pan.</small>
    </div>}
    <div className="pf-comparison-shapes">
      {([['Baseline', baseline, savedBounds.center], ['Current', current, currentBounds.center]] as const).map(([label, frame, center]) => {
        const fit = { scale: fitScale, center }

        if (closeUp) return <figure className="pf-comparison-shape" key={label}>
          <figcaption className="pf-comparison-caption">
            <div>
              <strong>{label}</strong>
              {frame && <small>{SOLVENTS[frame.solvent]} · Step {frame.step.toLocaleString()}</small>}
              {frame && differentSequences && <small>{frame.title} · {frame.sequence.length} residues</small>}
            </div>
            {label === 'Baseline' && frame && closeUp.baselineAction}
          </figcaption>
          <div className="pf-comparison-plot" ref={label === 'Current' ? currentPlot : undefined}>
            {frame ? <ComparisonPlot label={label} frame={frame} width={width} height={height} fit={fit}
              camera={label === 'Baseline' ? baselineCamera : currentCamera}
              setCamera={label === 'Baseline' ? setBaselineCamera : setCurrentCamera}
              sharedFit={Boolean(baseline) && !baselineCamera && !currentCamera} /> : <div className="pf-comparison-empty">
              <p>Save the current shape as a baseline.</p>
              {closeUp.baselineAction}
            </div>}
          </div>
          {frame && <dl className="pf-comparison-metrics">
            <div><dt>Internal energy</dt><dd>{frame.internalEnergy.toFixed(2)} <small>model units</small></dd></div>
            <div><dt>Nonpolar exposure</dt><dd>{frame.exposure === null ? 'No nonpolar residues' : `${Math.round(frame.exposure * 100)}%`}</dd></div>
          </dl>}
        </figure>

        return <figure className="pf-comparison-shape" key={label}>
          <figcaption>
            <strong>{label}</strong>
            {frame ? <>
              <span className="pf-comparison-energy">{frame.internalEnergy.toFixed(2)}</span>
              <small>{frame.exposure === null ? 'No nonpolar residues' : `${Math.round(frame.exposure * 100)}% exposed`}</small>
              {differentSequences &&
                <small>{frame.title} · {frame.sequence.length} residues</small>}
              <small>{SOLVENTS[frame.solvent]} · Step {frame.step}</small>
            </> : <small>Save the current run to compare.</small>}
          </figcaption>
          {frame && <svg viewBox={`0 0 ${width} ${height}`} role="img"
            aria-label={`${label} chain shape${baseline ? ' at the shared comparison scale' : ''}${describeDisulfides(frame.disulfides)}`}>
            <ComparisonChain frame={frame} points={chainPoints(frame.positions, fit, width, height)} scale={fitScale} />
          </svg>}
        </figure>
      })}
    </div>
  </>
}
