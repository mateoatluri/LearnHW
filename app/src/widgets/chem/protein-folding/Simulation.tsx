import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { MetricsDisplay } from '../../../components/widget'
import { MAX_STEPS } from './experiment'
import type { Snapshot } from './experiment'
import { SOLVENTS } from './model'
import type { Point } from './model'
import { RESIDUES } from './residues'
import type { Residue } from './residues'
import { ResidueMark } from './SequenceEditor'

const WIDTH = 750
const HEIGHT = 295

interface View {
  scale: number
  centerX: number
  centerY: number
}
interface Drag {
  id: number
  index: number
  x: number
  y: number
  view: View
  moved: boolean
}

interface Props {
  sequence: Residue[]
  title: string
  snapshot: Snapshot
  running: boolean
  started: boolean
  labels: boolean
  selected: number | null
  speed: number
  error: string | null
  onInspect: (index: number | null) => void
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (index: number, target: Point) => void
  onPlay: () => void
  onSeek: (step: number) => void
  onRestart: () => void
  onNewTrial: () => void
  onReplay: () => void
  onUndoMove: () => void
  onSpeed: (speed: number) => void
}

function fit(positions: Float64Array, zoom: number): View {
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
  const scale = Math.min(42, (WIDTH - 84) / Math.max(1, right - left), (HEIGHT - 80) / Math.max(1, bottom - top))
  return { scale: scale * zoom, centerX: (left + right) / 2, centerY: (top + bottom) / 2 }
}

function Inspector({ code, index, onClose }: { code: Residue; index: number; onClose: () => void }) {
  const amino = RESIDUES[code]
  return <aside className="panel pf-primary pf-inspector" aria-label="Residue inspection">
    <div className="pf-section-head"><h2 className="h5 eyebrow">Residue inspection</h2>
      <button className="pf-quiet" onClick={onClose}>Close ×</button></div>
    <h3 className="h4">{amino.name}</h3>
    <p className="pf-secondary">Residue {index + 1} · {amino.code} · {code} · {amino.polar ? 'Polar' : 'Nonpolar'}</p>
    <figure className="pf-molecule">
      {code === 'P' ? <svg viewBox="0 0 230 105" role="img" aria-label="Proline ring, where the three-carbon side chain closes back onto the amino nitrogen">
        <path d="M63 36 120 36 142 66 92 90 53 65Z M120 36l39-15" fill="none" stroke="currentColor" strokeWidth="2" />
        <g fill="currentColor" fontSize="15" fontWeight="600">
          <text x="29" y="33">H₂N⁺</text><text x="114" y="29">Cα</text><text x="163" y="24">COO⁻</text>
        </g>
      </svg> : <svg viewBox="0 0 230 104" role="img" aria-label="Condensed free amino-acid structure with an amino group, an alpha carbon, a carboxylate group, and a side chain">
        <path d="M49 50h48m33 0h26m-44 9v20m-1-39V24" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <g fill="currentColor" fontSize="16" fontWeight="600">
          <text x="12" y="55">H₃N⁺</text><text x="99" y="55">Cα</text>
          <text x="160" y="55">COO⁻</text><text x="106" y="20">H</text><text x="107" y="97">R</text>
        </g>
        <g fill="currentColor" fontSize="12"><text x="13" y="74">Amino group</text><text x="157" y="74">Carboxylate</text></g>
      </svg>}
      <figcaption><strong>Side chain (R)</strong><br />{amino.side}</figcaption>
    </figure>
    <h4 className="h6">Free amino acid</h4>
    <p>{amino.detail}</p>
    <p className="pf-secondary">This condensed diagram shows a free amino acid near neutral water. In a chain, neighboring residues are joined by peptide bonds. The model uses category colors and omits charge interactions.</p>
  </aside>
}

function Energy({ snapshot, length }: { snapshot: Snapshot; length: number }) {
  const [quantity, setQuantity] = useState<'internal' | 'effective'>('internal')
  const { energy, history, end, step, solvent } = snapshot
  const limit = length * 3
  const value = energy[quantity]
  const x = (time: number) => 12 + Math.min(1, time / Math.max(end, 30)) * 290
  const y = (value: number) => 39 - Math.max(-1, Math.min(1, value / limit)) * 29
  const current = { ...energy, step, solventId: solvent }
  const plotted = [...history.filter(sample => sample.step !== step && sample.step <= end), current].sort((a, b) => a.step - b.step)
  const path = plotted.map((sample, index) => {
    const previous = plotted[index - 1]
    const kind = previous?.solventId === sample.solventId ? 'L' : 'M'
    return `${kind}${x(sample.step)},${y(sample[quantity])}`
  }).join(' ')
  const segmentStart = [...plotted].reverse().find((sample, index, reverse) =>
    sample.step <= step && sample.solventId === solvent &&
    (!reverse[index + 1] || reverse[index + 1].solventId !== solvent),
  )
  const atMarker = history.find(sample => sample.step === step)?.markers.join(' and ')
  const markers = history.filter(sample => sample.markers.length)
  const percent = Math.min(50, Math.abs(value) / limit * 50)
  const metrics = [
    { label: 'Internal potential', value: energy.internal.toFixed(2) },
    { label: 'Effective model', value: energy.effective.toFixed(2) },
  ]
  return <div className="pf-energy">
    <div><h3 className="h6">Energy</h3><MetricsDisplay metrics={metrics} />
      <div className="pf-energy-track" aria-hidden="true"><span style={{ left: value < 0 ? `${50 - percent}%` : '50%', width: `${percent}%` }} /></div>
      <small className="pf-secondary">Model energy units{Math.abs(value) > limit ? ' · outside display range' : ''}
        {segmentStart && step > segmentStart.step ? ` · Δ ${(value - segmentStart[quantity]).toFixed(2)}` : ''}</small>
    </div>
    <div><div className="pf-section-head"><h3 className="h6">Energy history</h3>
      <select className="select pf-energy-select" aria-label="Energy quantity" value={quantity}
        onChange={event => setQuantity(event.target.value === 'effective' ? 'effective' : 'internal')}>
        <option value="internal">Internal potential</option><option value="effective">Effective model</option>
      </select></div>
      <svg className="pf-energy-chart" viewBox="0 0 314 78" role="img" aria-label="Energy history by model step, with intervention markers">
        <path d="M12 10h290m-290 29h290m-290 29h290" fill="none" stroke="var(--hw-border)" strokeDasharray="3 3" />
        {markers.flatMap(sample => sample.markers.map((marker, i) => {
          const markerX = x(sample.step) + (sample.markers.length > 1 ? (i - 0.5) * 4 : 0)
          return <line key={`${sample.step}-${marker}`} x1={markerX} x2={markerX} y1="10" y2="68"
            stroke={marker === 'Solvent' ? 'var(--hw-secondary-blue)' : 'var(--hw-gold)'} strokeDasharray="2 3"><title>{marker} at step {sample.step}</title></line>
        }))}
        <path d={path} stroke="var(--hw-red)" fill="none" strokeWidth="2" />
        <circle cx={x(step)} cy={y(value)} r="3" fill="var(--hw-red)" />
      </svg>
      <small className="pf-secondary">{atMarker ? `${atMarker} at this step · ` : ''}Gold: move · Blue: solvent change</small>
    </div>
  </div>
}

export default function Simulation(props: Props) {
  const { sequence, title, snapshot, running, started, labels, selected, speed, error } = props
  const [zoom, setZoom] = useState(1)
  const [target, setTarget] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  const beads = useRef(new Map<number, SVGGElement>())
  const { positions, step, end, solvent, energy } = snapshot
  const view = drag.current?.moved ? drag.current.view : fit(positions, zoom)
  const radius = Math.min(13, Math.max(3, view.scale * 0.41))
  const showBeadText = labels && radius >= 7
  const points = sequence.map((_, index) => ({
    x: WIDTH / 2 + (positions[index * 2] - view.centerX) * view.scale,
    y: HEIGHT / 2 + (positions[index * 2 + 1] - view.centerY) * view.scale,
  }))
  const keyboardTarget = target ?? selected ?? 0

  function close() {
    if (selected !== null) beads.current.get(selected)?.focus()
    props.onInspect(null)
  }

  function startPointer(index: number, event: ReactPointerEvent<SVGGElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    svg.current?.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, index, x: event.clientX, y: event.clientY, view, moved: false }
  }

  function movePointer(event: ReactPointerEvent<SVGSVGElement>) {
    const active = drag.current
    if (!active || event.pointerId !== active.id) return
    if (!active.moved) {
      if (Math.hypot(active.x - event.clientX, active.y - event.clientY) < 4) return
      active.moved = true
      props.onDragStart()
    }
    const transform = svg.current?.getScreenCTM()
    if (!transform) return
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
    const { centerX, centerY, scale } = active.view
    props.onMove(active.index, { x: (point.x - WIDTH / 2) / scale + centerX, y: (point.y - HEIGHT / 2) / scale + centerY })
  }

  function finishPointer(event: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) {
    const active = drag.current
    if (!active || event.pointerId !== active.id) return
    drag.current = null
    if (active.moved) props.onDragEnd()
    else if (!running && !cancelled) {
      setTarget(active.index)
      props.onInspect(active.index)
    }
  }

  function nudge(index: number, x: number, y: number) {
    if (running || error) return
    props.onMove(index, { x: positions[index * 2] + x, y: positions[index * 2 + 1] + y })
  }

  const status = running ? 'Running' : step >= MAX_STEPS ? 'History limit reached' : started ? 'Paused' : 'Ready'
  const activeInspector = selected !== null && !running
  const longest = points.length - 1
  return <div className={`pf-simulation-grid ${activeInspector ? 'pf-inspection-open' : ''}`}
    onKeyDown={event => { if (event.key === 'Escape' && activeInspector) close() }}>
    <section className="panel pf-primary pf-simulation" aria-labelledby="pf-simulation-title">
      <div className="pf-section-head"><h2 className="h4" id="pf-simulation-title">{title}</h2>
        <span className="pf-status">{status} · {sequence.length} residues</span></div>
      <div className={`pf-chain-frame ${solvent === 'nonpolar' ? 'pf-nonpolar-solvent' : ''}`}>
        <span className="pf-solvent-tag">{SOLVENTS[solvent]}</span>
        <svg className="pf-chain" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} ref={svg} aria-label="Two-dimensional amino acid chain"
          onPointerMove={movePointer} onPointerUp={event => finishPointer(event, false)}
          onPointerCancel={event => finishPointer(event, true)} onLostPointerCapture={event => finishPointer(event, true)}>
          <polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="var(--hw-secondary-black)" strokeWidth="2.2" />
          <text x={points[0].x - radius - 9} y={points[0].y - radius - 1} className="pf-terminal">N</text>
          <text x={points[longest].x + radius + 3} y={points[longest].y + radius + 10} className="pf-terminal">C</text>
          {points.map((point, index) => {
            const amino = RESIDUES[sequence[index]]
            return <g key={index} ref={element => { if (element) beads.current.set(index, element); else beads.current.delete(index) }}
              transform={`translate(${point.x}, ${point.y})`} role="button" tabIndex={index === keyboardTarget ? 0 : -1}
              aria-label={`Residue ${index + 1}, ${amino.name}`} aria-pressed={selected === index}
              className="pf-bead" onPointerDown={event => startPointer(index, event)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  if (!running) props.onInspect(index)
                }
                const offset = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, -0.16], ArrowDown: [0, 0.16] }[event.key]
                if (offset) {
                  event.preventDefault()
                  nudge(index, offset[0], offset[1])
                }
              }}>
              <title>{index + 1}. {amino.name} ({amino.code})</title>
              <circle r={radius + 3} fill="transparent" className="pf-bead-hit" />
              {selected === index && <circle r={radius + 3} fill="none" stroke="var(--hw-gold)" strokeWidth="3" />}
              <circle r={radius} className={amino.polar ? 'pf-polar' : 'pf-nonpolar'} stroke="var(--hw-secondary-black)" strokeWidth="1" />
              {showBeadText && <text y={radius * 0.38} textAnchor="middle" className="pf-chain-code" style={{ fontSize: Math.min(11, radius * 0.77) }}>{amino.code}</text>}
              {amino.polar ? <circle cy={showBeadText ? -radius * 0.55 : 0} r={radius * 0.13} /> :
                <path d={`M ${-radius * 0.25} ${showBeadText ? -radius * 0.55 : 0} h ${radius * 0.5}`} stroke="currentColor" />}
            </g>
          })}
        </svg>
      </div>
      <div className="pf-playback">
        <button className="btn" disabled={Boolean(error) || step >= MAX_STEPS} onClick={props.onPlay}>{running ? 'Pause' : step ? '▶ Resume' : '▶ Play'}</button>
        <button className="btn btn--outline" disabled={!step || Boolean(error)} onClick={() => props.onSeek(step - 300)}>Rewind</button>
        <button className="btn btn--outline" onClick={props.onRestart}>Restart</button>
        <label className="pf-speed">Speed <select className="select" value={speed} onChange={event => props.onSpeed(Number(event.target.value))}>
          <option value={0.5}>½×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
        </select></label>
      </div>
      <label className="pf-time-control"><span>Run history</span>
        <input className="range" type="range" min={0} max={Math.max(end, 1)} value={step} disabled={!end || Boolean(error)}
          onChange={event => props.onSeek(Number(event.target.value))} /><span>Step {step}</span>
      </label>
      <div className="pf-row pf-editor-tools pf-sim-actions">
        <button className="pf-quiet" onClick={props.onReplay} disabled={!end || running || Boolean(error)}>Replay run</button>
        <button className="pf-quiet" onClick={props.onNewTrial}>New trial</button>
        {!started && <button className="pf-quiet" onClick={props.onUndoMove} disabled={!snapshot.canUndoMove}>Undo move</button>}
        <label>Zoom <select className="select" value={zoom} onChange={event => setZoom(Number(event.target.value))}>
          <option value={1}>Fit</option><option value={1.5}>1.5×</option><option value={2}>2×</option><option value={3}>3×</option>
        </select></label>
      </div>
      {!showBeadText && labels && <small className="pf-secondary">Zoom in to display bead labels.</small>}
      <details className="pf-keyboard-tools">
        <summary>Inspect or move a residue</summary>
        <div className="pf-row">
          <label htmlFor="pf-pick">Residue</label>
          <select id="pf-pick" className="select" value={keyboardTarget} disabled={running}
            onChange={event => setTarget(Number(event.target.value))}>{sequence.map((code, i) =>
              <option key={i} value={i}>{i + 1} · {RESIDUES[code].name}</option>,
            )}</select>
          <button className="pf-quiet" disabled={running} onClick={() => props.onInspect(keyboardTarget)}>Inspect</button>
          {([['left', -0.16, 0, '←'], ['up', 0, -0.16, '↑'], ['down', 0, 0.16, '↓'], ['right', 0.16, 0, '→']] as const).map(([name, x, y, arrow]) =>
            <button key={name} className="btn btn--outline" aria-label={`Move ${name}`} disabled={running || Boolean(error)}
              onClick={() => nudge(keyboardTarget, x, y)}>{arrow}</button>,
          )}
        </div>
        <p className="pf-secondary">You can also focus a bead, press Enter to inspect it, or use the arrow keys to move it while paused.</p>
      </details>
      <div className="divider" />
      <Energy snapshot={snapshot} length={sequence.length} />
      {energy.nonpolarExposure !== null && <small className="pf-exposure pf-secondary">Estimated nonpolar exposure: {Math.round(energy.nonpolarExposure * 100)}%</small>}
      {error && <p className="alert" role="alert">{error}</p>}
    </section>
    <div className="pf-inspection-slot">
      {activeInspector && selected !== null && <Inspector code={sequence[selected]} index={selected} onClose={close} />}
    </div>
  </div>
}

export function Legend() {
  return <section className="panel pf-sidebar" aria-label="Residue key"><h2 className="h5 eyebrow">Residue key</h2>
    <div className="pf-legend-row"><ResidueMark code="S" label={false} />Polar</div>
    <div className="pf-legend-row"><ResidueMark code="V" label={false} />Nonpolar</div>
    <div className="pf-legend-row"><span className="pf-key-selection" />Selected residue</div>
  </section>
}
