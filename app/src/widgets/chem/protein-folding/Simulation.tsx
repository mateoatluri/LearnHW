import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { MetricsDisplay } from '../../../components/widget'
import { MAX_STEPS } from './experiment'
import type { Snapshot } from './experiment'
import { SOLVENTS } from './model'
import type { Point, Solvent } from './model'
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
  narrow: boolean
  settings: ReactNode
  editButton: RefObject<HTMLButtonElement | null>
  onEdit: () => void
  onSolvent: (solvent: Solvent) => void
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
  const chart = useRef<SVGSVGElement>(null)
  const [{ width, height }, setChartSize] = useState({ width: 314, height: 125 })
  useEffect(() => {
    if (!chart.current) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setChartSize({ width, height })
    })
    observer.observe(chart.current)
    return () => observer.disconnect()
  }, [])

  const { energy, history, end, step, solvent } = snapshot
  const value = energy[quantity]
  const current = { ...energy, step, solventId: solvent }
  const plotted = [...history.filter(sample => sample.step !== step && sample.step <= end), current].sort((a, b) => a.step - b.step)
  const values = plotted.map(sample => sample[quantity])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const midpoint = (min + max) / 2
  const halfRange = Math.max(0.25, (max - min) * 0.6)
  const left = 51
  const right = Math.max(left + 1, width - 8)
  const top = 10
  const bottom = Math.max(top + 1, height - 19)
  const lastStep = Math.max(end, 30)
  const x = (time: number) => left + Math.min(1, time / lastStep) * (right - left)
  const y = (value: number) => (top + bottom) / 2 - (value - midpoint) / halfRange * (bottom - top) / 2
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
  return <section className="panel pf-primary pf-energy" aria-labelledby="pf-energy-title">
    <div className="pf-section-head">
      <h2 className="h5" id="pf-energy-title">Energy history</h2>
      <select className="select pf-energy-select" aria-label="Energy quantity" value={quantity}
        onChange={event => setQuantity(event.target.value === 'effective' ? 'effective' : 'internal')}>
        <option value="internal">Internal potential</option><option value="effective">Effective model</option>
      </select>
    </div>
    <MetricsDisplay metrics={metrics} />
    <svg ref={chart} className="pf-energy-chart" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`${quantity === 'internal' ? 'Internal potential' : 'Effective model'} energy in model units by step, with intervention markers`}>
      {[midpoint + halfRange, midpoint, midpoint - halfRange].map(tick =>
        <g key={tick}>
          <text x={left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle">{tick.toFixed(2)}</text>
          <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--hw-border)" strokeDasharray="3 3" />
        </g>,
      )}
      {markers.flatMap(sample => sample.markers.map((marker, i) => {
        const markerX = x(sample.step) + (sample.markers.length > 1 ? (i - 0.5) * 4 : 0)
        return <line key={`${sample.step}-${marker}`} x1={markerX} x2={markerX} y1={top} y2={bottom}
          stroke={marker === 'Solvent' ? 'var(--hw-secondary-blue)' : 'var(--hw-gold)'} strokeDasharray="2 3"><title>{marker} at step {sample.step}</title></line>
      }))}
      <path d={path} stroke="var(--hw-red)" fill="none" strokeWidth="2" />
      <circle cx={x(step)} cy={y(value)} r="3" fill="var(--hw-red)" />
      <text x={left} y={height - 3}>0</text>
      <text x={right} y={height - 3} textAnchor="end">{lastStep.toLocaleString()}</text>
    </svg>
    <div className="pf-energy-caption pf-secondary">
      <small>Model energy units</small>
      <small>{atMarker ? `${atMarker} at this step · ` : ''}Step · Gold: move · Blue: solvent change</small>
    </div>
    <details className="pf-energy-details">
      <summary>About energy</summary>
      <div className="pf-energy-track" aria-hidden="true"><span style={{ left: value < 0 ? `${50 - percent}%` : '50%', width: `${percent}%` }} /></div>
      {segmentStart && step > segmentStart.step && <small className="pf-secondary">
        Change since step {segmentStart.step} in {quantity === 'internal' ? 'internal potential' : 'effective model'} energy: {(value - segmentStart[quantity]).toFixed(2)}
      </small>}
      <dl className="pf-energy-terms">
        <dt>Internal potential</dt><dd>The energy from stretching backbone and disulfide bonds, bending the chain, and crowding residues.</dd>
        <dt>Effective model</dt><dd>Internal energy plus the effect of contacts between residues in the chosen solvent.</dd>
      </dl>
    </details>
  </section>
}

function exposureText(value: number | null) {
  return value === null ? 'No nonpolar residues' : `${Math.round(value * 100)}%`
}

export default function Simulation(props: Props) {
  const { sequence, title, snapshot, running, started, labels, selected, speed, error, baseline, settings, narrow } = props
  const { positions, disulfides, step, end, solvent, energy, history } = snapshot
  const [target, setTarget] = useState(0)
  const [comparisonExpanded, setComparisonExpanded] = useState(false)
  const comparisonToggle = useRef<HTMLButtonElement>(null)
  const baselineButton = useRef<HTMLButtonElement>(null)
  const inspectButton = useRef<HTMLButtonElement>(null)
  const residueTools = useRef<HTMLDetailsElement>(null)
  const settingsDone = useRef<HTMLButtonElement>(null)
  const inspectorHeading = useRef<HTMLHeadingElement>(null)
  const status = running ? 'Running' : step >= MAX_STEPS ? 'History limit reached' : started ? 'Paused' : 'Ready'
  const activeInspector = selected !== null && !running
  const current = { sequence, title, positions, disulfides, solvent, exposure: energy.nonpolarExposure, internalEnergy: energy.internal, step }
  const initialExposure = history[0]?.nonpolarExposure ?? energy.nonpolarExposure

  function inspect(index: number) {
    setTarget(index)
    props.onInspect(index)
    requestAnimationFrame(() => inspectorHeading.current?.focus())
  }

  function closeInspector() {
    props.onInspect(null)
    if (residueTools.current) residueTools.current.open = true
    requestAnimationFrame(() => inspectButton.current?.focus())
  }

  function toggleComparison() {
    setComparisonExpanded(expanded => !expanded)
    requestAnimationFrame(() => comparisonToggle.current?.focus())
  }

  function nudge(x: number, y: number) {
    if (running || error) return
    props.onMove(target, { x: positions[target * 2] + x, y: positions[target * 2 + 1] + y })
  }

  const inspector = activeInspector && <Inspector code={sequence[selected]} index={selected}
    onClose={closeInspector} heading={inspectorHeading} />
  const settingsTrigger = <button className="btn btn--outline pf-settings-trigger" popoverTarget="pf-run-settings">Settings</button>

  const toolbar = <section key="controls" className="panel pf-control-bar" aria-label="Simulation controls">
    <div className="pf-playback" role="group" aria-label="Playback">
      <button className="btn pf-play" disabled={Boolean(error) || step >= MAX_STEPS} onClick={props.onPlay}>{running ? 'Pause' : step ? '▶ Resume' : '▶ Play'}</button>
      <button className="btn btn--outline" disabled={!step || Boolean(error)} onClick={() => props.onSeek(step - 300)}>Rewind</button>
      <button className="btn btn--outline" onClick={props.onRestart} aria-describedby="pf-reset-note">Restart</button>
    </div>
    {narrow && settingsTrigger}
    <label className="pf-time-control"><span>Run history</span>
      <input className="range" type="range" min={0} max={Math.max(end, 1)} value={step} disabled={!end || Boolean(error)}
        aria-valuetext={`Step ${step}`} aria-describedby={step < end ? 'pf-branch-note' : undefined}
        onChange={event => props.onSeek(Number(event.target.value))} />
      <span aria-hidden="true">{step.toLocaleString()}</span>
    </label>
    {!narrow && settingsTrigger}
    {step < end && <p className="pf-history-note" id="pf-branch-note">Moving a residue or changing the solvent here replaces the history after step {step}.
      {baseline ? ' Your saved baseline stays available.' : ' The previous endpoint is kept as your baseline.'}</p>}
    <p className="pf-sr-only" id="pf-reset-note">Restart and New trial clear this run. New trial adds a different pattern of random motion.
      {baseline ? ' Your saved baseline stays available.' : ' If no baseline is saved, the last recorded step becomes your baseline.'}</p>
    <section className="panel pf-run-settings" id="pf-run-settings" popover="auto" aria-labelledby="pf-settings-title">
      <div className="pf-section-head"><h2 className="h5" id="pf-settings-title">Run settings</h2>
        <button ref={settingsDone} className="pf-quiet" popoverTarget="pf-run-settings" popoverTargetAction="hide">Done</button>
      </div>
      <div className="pf-run-fields">
        <div>
          <label className="label" htmlFor="pf-speed">Speed</label>
          <select id="pf-speed" className="select" value={speed} onChange={event => props.onSpeed(Number(event.target.value))}>
            <option value={0.5}>½×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="pf-solvent">Solvent</label>
          <select id="pf-solvent" className="select" value={solvent} disabled={Boolean(error)}
            aria-describedby={step < end ? 'pf-branch-note' : undefined}
            onChange={event => props.onSolvent(event.target.value === 'nonpolar' ? 'nonpolar' : 'water')}>
            {Object.entries(SOLVENTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
      </div>
      {settings}
      <div className="pf-row pf-sim-actions">
        <button className="pf-quiet" onClick={props.onReplay} disabled={!end || running || Boolean(error)}>Replay run</button>
        <button className="pf-quiet" onClick={props.onNewTrial} aria-describedby="pf-reset-note">New trial</button>
        {!started && <button className="pf-quiet" onClick={props.onUndoMove} disabled={!snapshot.canUndoMove}>Undo move</button>}
        {baseline && <button className="pf-quiet" onClick={() => {
          props.onClearBaseline()
          settingsDone.current?.focus()
        }}>Clear baseline</button>}
      </div>
    </section>
  </section>

  const viewer = <section key="viewer" className="panel pf-primary pf-simulation" aria-labelledby="pf-simulation-title">
    <div className="pf-section-head">
      <div><h2 className="h4" id="pf-simulation-title">{title}</h2>
        <span className="pf-status" data-running={running} role="status">{status} · {sequence.length} residues</span></div>
      <div className="pf-sequence-action">
        <button ref={props.editButton} className="btn btn--outline" disabled={started}
          aria-describedby={started ? 'pf-edit-hint' : undefined} onClick={props.onEdit}>Edit sequence</button>
        {started && <small className="pf-secondary" id="pf-edit-hint">Restart to edit sequence.</small>}
      </div>
    </div>
    <ChainViewer sequence={sequence} positions={positions} disulfides={disulfides} solvent={solvent} labels={labels} selected={selected}
      running={running} canMove={!error} onInspect={inspect}
      onDragStart={props.onDragStart} onDragEnd={props.onDragEnd} onMove={props.onMove} />
    <div className="pf-viewer-caption">
      <div className="pf-residue-key" aria-label="Residue key">
        <span><ResidueMark code="S" label={false} />Polar</span>
        <span><ResidueMark code="V" label={false} />Nonpolar</span>
        {disulfides.length > 0 && <span><span className="pf-disulfide-key" aria-hidden="true" />Disulfide bond</span>}
      </div>
      <div className="pf-exposure">
        <span>Estimated nonpolar exposure</span>
        <div className="pf-exposure-values">
          <span>Start <strong>{exposureText(initialExposure)}</strong></span>
          <span>Current <strong>{exposureText(energy.nonpolarExposure)}</strong></span>
        </div>
      </div>
    </div>
    {running ? <small className="pf-secondary" id="pf-inspect-note">Pause to inspect or move a residue.</small> :
      <details ref={residueTools} className="pf-residue-controls">
        <summary>Inspect or move a residue</summary>
        <div className="pf-residue-picker">
          <label className="label" htmlFor="pf-pick">Residue</label>
          <select id="pf-pick" className="select" value={target} onChange={event => setTarget(Number(event.target.value))}>
            {sequence.map((code, i) => <option key={i} value={i}>{i + 1} · {RESIDUES[code].name}</option>)}
          </select>
          <button ref={inspectButton} className="btn btn--outline" onClick={() => inspect(target)}>Inspect</button>
        </div>
        <div className="pf-row pf-move-buttons" role="group" aria-label="Move selected residue"
          aria-describedby={step < end ? 'pf-branch-note' : undefined}>
          {([['left', -0.16, 0, '←'], ['up', 0, -0.16, '↑'], ['down', 0, 0.16, '↓'], ['right', 0.16, 0, '→']] as const).map(([name, x, y, arrow]) =>
            <button key={name} className="btn btn--outline" aria-label={`Move ${name}`} disabled={Boolean(error)}
              onClick={() => nudge(x, y)}>{arrow}</button>,
          )}
        </div>
      </details>}
    {error && <p className="alert" role="alert">{error}</p>}
  </section>

  const saveBaseline = <button ref={baselineButton} className={`btn${comparisonExpanded && !baseline ? '' : ' btn--outline'}`}
    disabled={Boolean(error)} onClick={() => {
      props.onSaveBaseline()
      if (comparisonExpanded && !baseline) requestAnimationFrame(() => baselineButton.current?.focus())
    }}>
    {baseline ? 'Replace baseline' : 'Save baseline'}
  </button>

  const comparisonButton = <button ref={comparisonToggle} className={`btn${comparisonExpanded ? ' btn--outline' : ''}`} onClick={toggleComparison}>
    {comparisonExpanded ? 'Back to simulation' : 'Look closer'}
  </button>

  const comparison = <section key="comparison" className="panel pf-primary pf-results" aria-labelledby="pf-comparison-title">
    <div className="pf-section-head">
      <div>
        <h2 className="h5" id="pf-comparison-title">Compare runs</h2>
        {!comparisonExpanded && <small className="pf-secondary">Internal energy in model units</small>}
      </div>
      <div className="pf-comparison-actions">
        {!comparisonExpanded && saveBaseline}
        {comparisonButton}
      </div>
    </div>
    <ComparisonShapes baseline={baseline} current={current} closeUp={comparisonExpanded ? { baselineAction: saveBaseline } : undefined} />
  </section>

  const energyPanel = <Energy key="energy" snapshot={snapshot} />
  const inspection = inspector && <div key="inspection" className="pf-inspection-slot">{inspector}</div>
  const panels = comparisonExpanded
    ? (narrow ? [comparison, toolbar, viewer, inspection, energyPanel] : [toolbar, comparison, viewer, energyPanel, inspection])
    : (narrow ? [viewer, toolbar, inspection, energyPanel, comparison] : [toolbar, viewer, energyPanel, comparison, inspection])

  return <div className={`pf-simulation-grid${inspector ? ' pf-inspection-open' : ''}${comparisonExpanded ? ' pf-comparison-expanded' : ''}`}
    onKeyDown={event => {
      if (event.key === 'Escape' && activeInspector && !event.currentTarget.querySelector(':popover-open')) closeInspector()
    }}>
    {panels}
  </div>
}

export function Legend() {
  return <section className="panel pf-sidebar pf-legend" aria-label="Residue key"><h2 className="h5 eyebrow">Residue key</h2>
    <div className="pf-legend-row"><ResidueMark code="S" label={false} />Polar</div>
    <div className="pf-legend-row"><ResidueMark code="V" label={false} />Nonpolar</div>
    <div className="pf-legend-row"><span className="pf-key-selection" />Selected residue</div>
  </section>
}
