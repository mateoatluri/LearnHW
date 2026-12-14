import { useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { MetricsDisplay } from '../../../components/widget'
import { MAX_STEPS } from './experiment'
import type { Snapshot } from './experiment'
import type { Point } from './model'
import { RESIDUES } from './residues'
import type { Residue } from './residues'
import { ResidueMark } from './SequenceEditor'
import { ChainViewer, ComparisonShapes } from './ChainViewer'
import type { ChainFrame } from './ChainViewer'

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
  baseline: ChainFrame | null
  settings?: ReactNode
  onSaveBaseline: () => void
  onClearBaseline: () => void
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

function Inspector({ code, index, onClose, heading }: {
  code: Residue
  index: number
  onClose: () => void
  heading: RefObject<HTMLHeadingElement | null>
}) {
  const amino = RESIDUES[code]
  return <aside className="panel pf-primary pf-inspector" aria-label="Residue inspection">
    <div className="pf-section-head"><h2 ref={heading} className="h5" tabIndex={-1}>Residue inspection</h2>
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

function Energy({ snapshot }: { snapshot: Snapshot }) {
  const [quantity, setQuantity] = useState<'internal' | 'effective'>('internal')
  const { energy, history, end, step, solvent } = snapshot
  const value = energy[quantity]
  const current = { ...energy, step, solventId: solvent }
  const plotted = [...history.filter(sample => sample.step !== step && sample.step <= end), current].sort((a, b) => a.step - b.step)
  const values = plotted.map(sample => sample[quantity])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const midpoint = (min + max) / 2
  const halfRange = Math.max(0.25, (max - min) * 0.6)
  const x = (time: number) => 60 + Math.min(1, time / Math.max(end, 30)) * 242
  const y = (value: number) => 74 - (value - midpoint) / halfRange * 60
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
  const meterLimit = Math.max(1, 1.1 * Math.max(Math.abs(min), Math.abs(max)))
  const percent = Math.abs(value) / meterLimit * 50
  const metrics = [
    { label: 'Internal potential', value: energy.internal.toFixed(2) },
    { label: 'Effective model', value: energy.effective.toFixed(2) },
  ]
  return <div className="pf-energy">
    <div><h3 className="h6">Energy</h3><MetricsDisplay metrics={metrics} />
      <div className="pf-energy-track" aria-hidden="true"><span style={{ left: value < 0 ? `${50 - percent}%` : '50%', width: `${percent}%` }} /></div>
      <small className="pf-secondary">Model energy units
        {segmentStart && step > segmentStart.step && <> · Change since step {segmentStart.step}: {(value - segmentStart[quantity]).toFixed(2)}</>}
      </small>
      <dl className="pf-energy-terms">
        <dt>Internal potential</dt><dd>The energy from stretching bonds, bending the chain, and crowding residues.</dd>
        <dt>Effective model</dt><dd>Internal energy plus the effect of contacts between residues in the chosen solvent.</dd>
      </dl>
    </div>
    <div><div className="pf-section-head"><h3 className="h6">Energy history</h3>
      <select className="select pf-energy-select" aria-label="Energy quantity" value={quantity}
        onChange={event => setQuantity(event.target.value === 'effective' ? 'effective' : 'internal')}>
        <option value="internal">Internal potential</option><option value="effective">Effective model</option>
      </select></div>
      <svg className="pf-energy-chart" viewBox="0 0 314 148" role="img" aria-label="Energy history in model energy units by model step, with intervention markers">
        {[midpoint + halfRange, midpoint, midpoint - halfRange].map(tick =>
          <g key={tick}>
            <text x="54" y={y(tick)} textAnchor="end" dominantBaseline="middle">{tick.toFixed(2)}</text>
            <line x1="60" x2="302" y1={y(tick)} y2={y(tick)} stroke="var(--hw-border)" strokeDasharray="3 3" />
          </g>,
        )}
        {markers.flatMap(sample => sample.markers.map((marker, i) => {
          const markerX = x(sample.step) + (sample.markers.length > 1 ? (i - 0.5) * 4 : 0)
          return <line key={`${sample.step}-${marker}`} x1={markerX} x2={markerX} y1="14" y2="134"
            stroke={marker === 'Solvent' ? 'var(--hw-secondary-blue)' : 'var(--hw-gold)'} strokeDasharray="2 3"><title>{marker} at step {sample.step}</title></line>
        }))}
        <path d={path} stroke="var(--hw-red)" fill="none" strokeWidth="2" />
        <circle cx={x(step)} cy={y(value)} r="3" fill="var(--hw-red)" />
      </svg>
      <small className="pf-secondary">{atMarker ? `${atMarker} at this step · ` : ''}Gold: move · Blue: solvent change</small>
    </div>
  </div>
}

function exposureText(value: number | null) {
  return value === null ? 'No nonpolar residues' : `${Math.round(value * 100)}%`
}

export default function Simulation(props: Props) {
  const { sequence, title, snapshot, running, started, labels, selected, speed, error, baseline, settings } = props
  const { positions, step, end, solvent, energy, history } = snapshot
  const [target, setTarget] = useState(0)
  const inspectButton = useRef<HTMLButtonElement>(null)
  const saveBaselineButton = useRef<HTMLButtonElement>(null)
  const inspectorHeading = useRef<HTMLHeadingElement>(null)
  const status = running ? 'Running' : step >= MAX_STEPS ? 'History limit reached' : started ? 'Paused' : 'Ready'
  const activeInspector = selected !== null && !running
  const current = { sequence, title, positions, solvent, exposure: energy.nonpolarExposure, step }
  const initialExposure = history[0]?.nonpolarExposure ?? energy.nonpolarExposure

  function inspect(index: number) {
    setTarget(index)
    props.onInspect(index)
    requestAnimationFrame(() => inspectorHeading.current?.focus())
  }

  function closeInspector() {
    props.onInspect(null)
    inspectButton.current?.focus()
  }

  function nudge(x: number, y: number) {
    if (running || error) return
    props.onMove(target, { x: positions[target * 2] + x, y: positions[target * 2 + 1] + y })
  }

  const inspector = activeInspector && <Inspector code={sequence[selected]} index={selected}
    onClose={closeInspector} heading={inspectorHeading} />

  return <div className={`pf-simulation-grid ${inspector && !settings ? 'pf-inspection-open' : ''}`}
    onKeyDown={event => { if (event.key === 'Escape' && activeInspector) closeInspector() }}>
    <section className="panel pf-primary pf-simulation" aria-labelledby="pf-simulation-title">
      <div className="pf-section-head"><h2 className="h4" id="pf-simulation-title">{title}</h2>
        <span className="pf-status" role="status">{status} · {sequence.length} residues</span></div>
      <ChainViewer sequence={sequence} positions={positions} solvent={solvent} labels={labels} selected={selected}
        running={running} canMove={!error} onInspect={inspect}
        onDragStart={props.onDragStart} onDragEnd={props.onDragEnd} onMove={props.onMove} />
      <div className="pf-playback">
        <button className="btn" disabled={Boolean(error) || step >= MAX_STEPS} onClick={props.onPlay}>{running ? 'Pause' : step ? '▶ Resume' : '▶ Play'}</button>
        <button className="btn btn--outline" disabled={!step || Boolean(error)} onClick={() => props.onSeek(step - 300)}>Rewind</button>
        <button className="btn btn--outline" onClick={props.onRestart} aria-describedby="pf-reset-note">Restart</button>
      </div>
      <div className="pf-exposure">
        <h3 className="h6">Estimated nonpolar exposure</h3>
        <div className="pf-exposure-values">
          <span>Start <strong>{exposureText(initialExposure)}</strong></span>
          <span>Current <strong>{exposureText(energy.nonpolarExposure)}</strong></span>
        </div>
        <small className="pf-secondary">A lower percentage means the model estimates less contact with the solvent.</small>
      </div>
      <div className="pf-residue-controls">
        <div className="pf-residue-picker">
          <label className="label" htmlFor="pf-pick">Residue</label>
          <select id="pf-pick" className="select" value={target} onChange={event => setTarget(Number(event.target.value))}
            aria-describedby={running ? 'pf-inspect-note' : undefined}>
            {sequence.map((code, i) => <option key={i} value={i}>{i + 1} · {RESIDUES[code].name}</option>)}
          </select>
          <button ref={inspectButton} className="btn btn--outline" disabled={running} onClick={() => inspect(target)}>Inspect</button>
        </div>
        {running && <small className="pf-secondary" id="pf-inspect-note">Pause to inspect or move a residue.</small>}
        <details className="pf-move-tools">
          <summary>Move selected residue</summary>
          <div className="pf-row" role="group" aria-label="Move selected residue"
            aria-describedby={step < end ? 'pf-branch-note' : undefined}>
            {([['left', -0.16, 0, '←'], ['up', 0, -0.16, '↑'], ['down', 0, 0.16, '↓'], ['right', 0.16, 0, '→']] as const).map(([name, x, y, arrow]) =>
              <button key={name} className="btn btn--outline" aria-label={`Move ${name}`} disabled={running || Boolean(error)}
                onClick={() => nudge(x, y)}>{arrow}</button>,
            )}
          </div>
        </details>
      </div>
      {settings && inspector && <div className="pf-inline-inspector">{inspector}</div>}
      {settings}
      <label className="pf-time-control"><span>Run history</span>
        <input className="range" type="range" min={0} max={Math.max(end, 1)} value={step} disabled={!end || Boolean(error)}
          aria-describedby={step < end ? 'pf-branch-note' : undefined}
          onChange={event => props.onSeek(Number(event.target.value))} /><span>Step {step}</span>
      </label>
      {step < end && <p className="pf-history-note" id="pf-branch-note">Moving a residue or changing the solvent here replaces the history after step {step}.
        {baseline ? ' Your saved baseline stays available.' : ' The previous endpoint is kept as your baseline.'}</p>}
      <div className="pf-row pf-sim-actions">
        <button className="pf-quiet" onClick={props.onReplay} disabled={!end || running || Boolean(error)}>Replay run</button>
        <button className="pf-quiet" onClick={props.onNewTrial} aria-describedby="pf-reset-note">New trial</button>
        {!started && <button className="pf-quiet" onClick={props.onUndoMove} disabled={!snapshot.canUndoMove}>Undo move</button>}
        <label className="pf-speed">Speed <select className="select" value={speed} onChange={event => props.onSpeed(Number(event.target.value))}>
          <option value={0.5}>½×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
        </select></label>
      </div>
      <p className="pf-history-note" id="pf-reset-note">Restart and New trial clear this run. New trial adds a different pattern of random motion.
        {baseline ? ' Your saved baseline stays available.' : ' If no baseline is saved, the last recorded step becomes your baseline.'}</p>
      {error && <p className="alert" role="alert">{error}</p>}
    </section>
    {!settings && inspector && <div className="pf-inspection-slot">{inspector}</div>}
    <section className="panel pf-primary pf-results" aria-labelledby="pf-comparison-title">
      <div className="pf-section-head">
        <h2 className="h5" id="pf-comparison-title">Compare runs</h2>
        <div className="pf-row">
          <button ref={saveBaselineButton} className="btn btn--outline" onClick={props.onSaveBaseline} disabled={Boolean(error)}>
            {baseline ? 'Replace baseline' : 'Save baseline'}
          </button>
          {baseline && <button className="pf-quiet" onClick={() => {
            props.onClearBaseline()
            saveBaselineButton.current?.focus()
          }}>Clear baseline</button>}
        </div>
      </div>
      <p className="pf-comparison-note pf-secondary" role="status">{baseline
        ? `Baseline saved at step ${baseline.step}. Both shapes use the same scale.`
        : 'Save the current shape and exposure to compare with a later run.'}</p>
      {baseline && <ComparisonShapes baseline={baseline} current={current} />}
      <div className="divider" />
      <Energy snapshot={snapshot} />
    </section>
  </div>
}

export function Legend() {
  return <section className="panel pf-sidebar pf-legend" aria-label="Residue key"><h2 className="h5 eyebrow">Residue key</h2>
    <div className="pf-legend-row"><ResidueMark code="S" label={false} />Polar</div>
    <div className="pf-legend-row"><ResidueMark code="V" label={false} />Nonpolar</div>
    <div className="pf-legend-row"><span className="pf-key-selection" />Selected residue</div>
  </section>
}
