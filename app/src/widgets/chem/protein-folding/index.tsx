import { useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { WidgetShell } from '../../../components/widget'
import { DEFAULT_SEQUENCE, PRESETS } from './residues'
import type { Preset, Residue } from './residues'
import { SOLVENTS } from './model'
import type { Point, Solvent } from './model'
import type { ChainFrame } from './ChainViewer'
import type { Snapshot } from './experiment'
import SequenceEditor from './SequenceEditor'
import Simulation, { Legend } from './Simulation'
import { useSimulation } from './useSimulation'
import './styles.css'

type Mode = 'teaching' | 'sandbox'

const NARROW_LAYOUT = '(max-width: 720px)'

function subscribeToLayout(change: () => void) {
  const query = window.matchMedia(NARROW_LAYOUT)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

function isNarrowLayout() {
  return window.matchMedia(NARROW_LAYOUT).matches
}

export default function ProteinFoldingExplorer() {
  const narrow = useSyncExternalStore(subscribeToLayout, isNarrowLayout)
  const [mode, setMode] = useState<Mode>('teaching')
  const [preset, setPreset] = useState<Preset>('villin')
  const [sequence, setSequence] = useState(DEFAULT_SEQUENCE)
  const [environment, setEnvironment] = useState<Solvent>('water')
  const [labels, setLabels] = useState(true)
  const [editor, setEditor] = useState(false)
  const [started, setStarted] = useState(false)
  const [inspected, setInspected] = useState<number | null>(null)
  const [editorVersion, setEditorVersion] = useState(0)
  const [baseline, setBaseline] = useState<ChainFrame | null>(null)
  const resumeAfterDrag = useRef(false)
  const gestureNumber = useRef(0)
  const activeGesture = useRef<number | undefined>(undefined)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const simulation = useSimulation(DEFAULT_SEQUENCE)
  const { snapshot, running, error } = simulation
  const solvent = snapshot?.solvent ?? environment
  const title = preset === 'custom' ? 'Sandbox variant' : PRESETS[preset].title

  function frameFrom(state: Snapshot): ChainFrame {
    return {
      sequence, title, positions: state.positions, solvent: state.solvent, step: state.step,
      exposure: state.energy.nonpolarExposure, internalEnergy: state.energy.internal,
    }
  }

  function preserveEndpoint() {
    if (baseline || !snapshot?.end) return
    const endpoint = simulation.getEndpoint()
    if (!endpoint) return
    const frame = frameFrom(endpoint)
    setBaseline(previous => previous ?? frame)
  }

  function reset(next: Residue[], liquid: Solvent, freshSeed = false) {
    preserveEndpoint()
    setEnvironment(liquid)
    setInspected(null)
    setStarted(false)
    resumeAfterDrag.current = false
    activeGesture.current = undefined
    simulation.reset(next, liquid, freshSeed)
  }

  function openEditor() {
    if (started) return
    setInspected(null)
    setEditor(true)
  }

  function closeEditor() {
    setEditor(false)
    requestAnimationFrame(() => settingsButton.current?.focus())
  }

  function choosePreset(next: Exclude<Preset, 'custom'>) {
    if (next === preset) return
    const nextSequence = PRESETS[next].sequence
    setPreset(next)
    setSequence(nextSequence)
    setEditorVersion(value => value + 1)
    if (next !== 'villin') setMode('sandbox')
    reset(nextSequence, solvent, true)
  }

  function changeMode(next: Mode) {
    if (next === mode) return
    setMode(next)
    if (next === 'teaching' && preset !== 'villin') {
      setPreset('villin')
      setSequence(DEFAULT_SEQUENCE)
      setEditorVersion(value => value + 1)
      reset(DEFAULT_SEQUENCE, 'water', true)
    }
  }

  function changeSequence(next: Residue[]) {
    setSequence(next)
    setPreset('custom')
    setMode('sandbox')
    reset(next, solvent)
  }

  function changeSolvent(next: Solvent) {
    if (next === solvent) return
    if (snapshot && snapshot.step < snapshot.end) preserveEndpoint()
    setEnvironment(next)
    simulation.intervene({ type: 'intervene', kind: 'solvent', solvent: next })
  }

  function move(index: number, target: Point) {
    if (snapshot && snapshot.step < snapshot.end) preserveEndpoint()
    simulation.intervene({ type: 'intervene', kind: 'move', index, target, gesture: activeGesture.current })
  }

  function play() {
    if (!running) {
      setStarted(true)
      setInspected(null)
    }
    simulation.play(!running)
  }

  function startDrag() {
    activeGesture.current = ++gestureNumber.current
    resumeAfterDrag.current = running
    if (running) simulation.setRunning(false)
  }

  function endDrag() {
    activeGesture.current = undefined
    if (resumeAfterDrag.current) {
      setInspected(null)
      simulation.setRunning(true)
    }
    resumeAfterDrag.current = false
  }

  const modeControl = <div className="pf-mode" role="group" aria-label="Experiment mode">
    {(['teaching', 'sandbox'] as const).map(value =>
      <button key={value} className={`btn ${mode === value ? '' : 'btn--outline'}`} aria-pressed={mode === value}
        disabled={started && value === 'teaching' && preset !== 'villin'}
        onClick={() => changeMode(value)}>{value === 'teaching' ? 'Teaching' : 'Sandbox'}</button>,
    )}
  </div>
  const presetControl = <>
    <label className="label" htmlFor="pf-preset">Preset sequence</label>
    <select className="select" id="pf-preset" value={preset} disabled={started || !snapshot}
      onChange={event => choosePreset(event.target.value as Exclude<Preset, 'custom'>)}>
      {preset === 'custom' && <option value="custom">Sandbox variant · {sequence.length} residues</option>}
      {(Object.keys(PRESETS) as Exclude<Preset, 'custom'>[]).map(key =>
        <option key={key} value={key}>{PRESETS[key].title} · {PRESETS[key].sequence.length} residues</option>,
      )}
    </select>
  </>
  const sequenceTools = <>
    <button className="btn btn--outline btn--block" disabled={started || !snapshot}
      aria-current={editor ? 'page' : undefined} aria-describedby={started ? 'pf-edit-hint' : undefined}
      onClick={openEditor}>Edit sequence</button>
    {started && <small className="pf-secondary" id="pf-edit-hint">Restart to edit sequence.</small>}
    <label className="pf-check"><input type="checkbox" checked={labels} onChange={event => setLabels(event.target.checked)} />Show three-letter codes</label>
  </>
  const controls = <>
    <section className="panel pf-sidebar" aria-label="Experiment controls">
      {narrow ? modeControl : <h2 className="h5 eyebrow">Controls</h2>}
      {presetControl}
      <div className="pf-sidebar-group">
        <span className="label" id="pf-solvent-label">Solvent</span>
        <div className="pf-solvent" role="group" aria-labelledby="pf-solvent-label">
          {(Object.keys(SOLVENTS) as Solvent[]).map(value =>
            <button key={value} className={`btn ${solvent === value ? '' : 'btn--outline'}`}
              aria-pressed={solvent === value} disabled={!snapshot || Boolean(error)}
              aria-describedby={snapshot && snapshot.step < snapshot.end ? 'pf-branch-note' : undefined}
              onClick={() => changeSolvent(value)}>{SOLVENTS[value]}</button>,
          )}
        </div>
      </div>
      <div className="divider" />
      {sequenceTools}
    </section>
    <Legend />
  </>
  const mobileSettings = narrow && <details className="pf-mobile-settings">
    <summary>Experiment settings</summary>
    {controls}
  </details>

  return <main className={`page pf-page${editor ? '' : ' pf-workbench-page'}`}>
    <div className="container container--wide">
      <nav className="pf-crumbs" aria-label="Breadcrumb">
        <Link className="link" to="/">Home</Link><span aria-hidden="true">/</span>
        <Link className="link" to="/chem">Chemistry</Link><span aria-hidden="true">/</span>
        <span aria-current="page">Protein Folding Explorer</span>
      </nav>
      <div className="pf-title-row">
        <div><h1 className="h1">Protein Folding Explorer</h1>
          <p className="pf-intro">Build a chain and see how the surrounding liquid changes its shape.</p></div>
        {!narrow && modeControl}
      </div>
      <WidgetShell className={editor ? undefined : 'pf-workbench-shell'} controls={editor && !narrow ? controls : null}>
        {editor ? <>
          <SequenceEditor key={editorVersion} sequence={sequence} title={title} onChange={changeSequence} onBack={closeEditor} />
          {mobileSettings}
        </>
          : snapshot ? <Simulation key={sequence.length} sequence={sequence} snapshot={snapshot} title={title}
            running={running} started={started} labels={labels} selected={inspected} error={error}
            narrow={narrow} settingsButton={settingsButton} baseline={baseline}
            settings={<>{narrow && modeControl}{presetControl}{sequenceTools}</>} onSolvent={changeSolvent}
            onSaveBaseline={() => setBaseline(frameFrom(snapshot))} onClearBaseline={() => setBaseline(null)}
            speed={simulation.speed} onSpeed={simulation.setSpeed}
            onInspect={setInspected} onDragStart={startDrag} onDragEnd={endDrag} onMove={move}
            onPlay={play} onSeek={step => { setInspected(null); simulation.seek(step) }}
            onRestart={() => reset(sequence, solvent)} onNewTrial={() => reset(sequence, solvent, true)}
            onReplay={() => { setInspected(null); simulation.replay() }}
            onUndoMove={() => simulation.send({ type: 'undoMove' })} />
            : <section className="panel pf-primary" aria-label="Simulation">
              {error ? <><p role="alert">{error}</p><button className="btn" onClick={() => window.location.reload()}>Reload page</button></>
                : <p role="status">Preparing the chain…</p>}
            </section>}
      </WidgetShell>
      <div className="pf-footer">
        {editor && <p><strong>Sequence order matters.</strong> Try shuffling the chain while keeping the same composition.</p>}
        <p>Exploratory 2D model. Shapes and energy values describe this model. Use them to compare experiments.
          {preset === 'villin' && <> The HP36 sequence comes from the <a className="link" href="https://www.rcsb.org/structure/1VII">PDB 1VII structure record</a>. This prototype models side-chain contacts without a structural target.</>}</p>
        {preset === 'villin' && <details>
          <summary>About the HP36 reference</summary>
          <p>The deposited 36-residue construct includes an extra methionine at the start of the natural 35-residue segment.
            Its structure was measured in solution at pH 3.7 and 303 K. The Water setting is a simplified model and does not represent those exact conditions.{' '}
            <a className="link" href="https://www.rcsb.org/experimental/1VII">Experimental record</a></p>
        </details>}
      </div>
    </div>
  </main>
}
