import { useEffect, useRef, useState } from 'react'
import { OperationField } from '../../../components/widget'
import { AMINO_ACIDS, composeSequence, MAX_LENGTH, MIN_LENGTH, PAGE_SIZE, RESIDUES, shuffleSequence } from './residues'
import type { Residue } from './residues'

interface Props {
  sequence: Residue[]
  onChange: (sequence: Residue[]) => void
  onBack: () => void
  title: string
}

export function ResidueMark({ code, label }: { code: Residue; label: boolean }) {
  const amino = RESIDUES[code]
  return <span className={`pf-mark ${amino.polar ? 'pf-polar' : 'pf-nonpolar'}`}>
    <span aria-hidden="true">{amino.polar ? '●' : '−'}</span>{label && amino.code}
  </span>
}

export default function SequenceEditor({ sequence, onChange, onBack, title }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [page, setPage] = useState(0)
  const [selection, select] = useState<number | null>(null)
  const [identity, setIdentity] = useState<Residue>('G')
  const [undo, setUndo] = useState<Residue[][]>([])
  const [dragged, setDragged] = useState<number | null>(null)
  const [targetPolar, setTargetPolar] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const pages = Math.ceil(sequence.length / PAGE_SIZE)
  const start = page * PAGE_SIZE
  const stop = Math.min(start + PAGE_SIZE, sequence.length)
  const selected = selection === null ? null : RESIDUES[sequence[selection]]
  const polar = sequence.filter(code => RESIDUES[code].polar).length

  useEffect(() => { heading.current?.focus() }, [])

  function apply(next: Residue[], nextSelection: number | null, nextPage: number, message: string) {
    setUndo(previous => [...previous.slice(-39), sequence])
    onChange(next)
    select(nextSelection)
    setPage(nextPage)
    setTargetPolar(null)
    setNotice(message)
  }

  function insert() {
    if (sequence.length >= MAX_LENGTH) return
    const index = selection === null ? sequence.length : selection + 1
    const next = [...sequence]
    next.splice(index, 0, identity)
    apply(next, selection === null ? null : index, Math.floor(index / PAGE_SIZE), `Added ${RESIDUES[identity].name} at position ${index + 1}.`)
  }

  function remove() {
    if (sequence.length <= MIN_LENGTH) return
    const index = selection ?? sequence.length - 1
    const next = [...sequence]
    next.splice(index, 1)
    apply(next, null, Math.min(page, Math.ceil(next.length / PAGE_SIZE) - 1), `Deleted residue ${index + 1}.`)
  }

  function replace() {
    if (selection === null || sequence[selection] === identity) return
    const next = [...sequence]
    next[selection] = identity
    apply(next, selection, page, `Replaced residue ${selection + 1} with ${RESIDUES[identity].name}.`)
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= sequence.length) return
    const next = [...sequence]
    const [code] = next.splice(from, 1)
    next.splice(to, 0, code)
    apply(next, to, Math.floor(to / PAGE_SIZE), `Moved ${RESIDUES[code].name} from position ${from + 1} to ${to + 1}.`)
  }

  function changePage(next: number) {
    setPage(next)
    select(null)
  }

  function undoChange() {
    const previous = undo.at(-1)
    if (!previous) return
    setUndo(undo.slice(0, -1))
    onChange(previous)
    select(null)
    setPage(Math.min(page, Math.ceil(previous.length / PAGE_SIZE) - 1))
    setTargetPolar(null)
    setNotice('Sequence change undone.')
  }

  function commitComposition(value: number) {
    const target = Math.round(value / 100 * sequence.length)
    if (target !== polar) {
      apply(composeSequence(sequence.length, target), null, 0, 'Regenerated the full sequence.')
    }
    setTargetPolar(null)
  }

  const options = <select className="select" id="pf-identity" value={identity} onChange={event => setIdentity(event.target.value as Residue)}>
    {AMINO_ACIDS.map(code => {
      const amino = RESIDUES[code]
      return <option key={code} value={code}>{amino.name} ({amino.code}) · {amino.polar ? 'polar' : 'nonpolar'}</option>
    })}
  </select>

  return <section className="panel pf-primary pf-editor" aria-labelledby="pf-editor-title">
    <div className="pf-section-head"><div><h2 className="h4" id="pf-editor-title" ref={heading} tabIndex={-1}>Primary structure editor</h2>
      <p className="pf-secondary">{title} · {sequence.length} residues</p></div>
      <button className="btn btn--outline" onClick={onBack}>Back to simulation</button></div>
    <div className="pf-editor-tray">
      <div className="pf-tiles">
        {sequence.slice(start, stop).map((code, offset) => {
          const index = start + offset
          return <button key={index} className="pf-tile" draggable aria-pressed={selection === index}
            aria-label={`Residue ${index + 1}, ${RESIDUES[code].name}`}
            onClick={() => select(selection === index ? null : index)}
            onDragStart={event => {
              event.dataTransfer.setData('text/plain', String(index))
              event.dataTransfer.effectAllowed = 'move'
              setDragged(index)
            }}
            onDragEnd={() => setDragged(null)}
            onDragOver={event => { if (dragged !== null) event.preventDefault() }}
            onDrop={event => {
              event.preventDefault()
              if (dragged !== null) move(dragged, index)
              setDragged(null)
            }}>
            <small>{index + 1}</small><ResidueMark code={code} label />
          </button>
        })}
      </div>
      <div className="pf-pagination">
        <button className="btn btn--outline" disabled={page === 0} onClick={() => changePage(page - 1)}>← Previous 20</button>
        <span>Positions {start + 1}–{stop} of {sequence.length} · Page {page + 1} of {pages}</span>
        <button className="btn btn--outline" disabled={page + 1 >= pages} onClick={() => changePage(page + 1)}>Next 20 →</button>
      </div>
    </div>
    <div className="pf-editor-actions">
      <div className="pf-section-head"><h3 className="h6">{selected && selection !== null ? `Selected: ${selection + 1} · ${selected.name} (${selected.code})` : 'No residue selected'}</h3>
        {selected && <button className="pf-quiet" onClick={() => select(null)}>Clear selection</button>}</div>
      {selected && selection !== null ? <OperationField htmlFor="pf-identity" label="Amino acid to add or replace"
        buttonLabel="Replace selected" onAction={replace} disabled={sequence[selection] === identity}>{options}</OperationField>
        : <div className="op-field"><label className="label" htmlFor="pf-identity">Amino acid to add</label>{options}</div>}
      <div className="pf-row pf-editor-tools">
        <button className="btn btn--outline" disabled={sequence.length >= MAX_LENGTH} onClick={insert}>{selection === null ? 'Add to end' : `Add after ${selection + 1}`}</button>
        <button className="btn btn--outline" disabled={sequence.length <= MIN_LENGTH} onClick={remove}>{selection === null ? `Delete last (${sequence.length})` : `Delete residue ${selection + 1}`}</button>
        <span className="pf-secondary">{sequence.length === MIN_LENGTH ? 'Minimum 10 residues.' : sequence.length === MAX_LENGTH ? 'Maximum 100 residues.' : 'Drag to reorder or select a residue to move it.'}</span>
      </div>
      {selection !== null && <div className="pf-row pf-editor-tools" aria-label="Move selected residue">
        <button className="pf-quiet" disabled={selection === 0} onClick={() => move(selection, selection - 1)}>Move earlier</button>
        <button className="pf-quiet" disabled={selection === sequence.length - 1} onClick={() => move(selection, selection + 1)}>Move later</button>
        <button className="pf-quiet" disabled={page === 0} onClick={() => move(selection, selection - PAGE_SIZE)}>Move to previous page</button>
        <button className="pf-quiet" disabled={page + 1 >= pages} onClick={() => move(selection, Math.min(selection + PAGE_SIZE, sequence.length - 1))}>Move to next page</button>
      </div>}
    </div>
    <div className="pf-composition">
      <div><h3 className="h6">Composition of entire chain</h3><p className="pf-secondary">Adjusting the slider regenerates all {sequence.length} residues at the current length.</p></div>
      <label className="pf-composition-range"><span><strong>{polar} polar</strong><strong>{sequence.length - polar} nonpolar</strong></span>
        <input className="range" type="range" value={targetPolar ?? Math.round(polar / sequence.length * 100)}
          aria-label="Target percentage of polar residues"
          onChange={event => setTargetPolar(Number(event.target.value))}
          onPointerUp={event => commitComposition(Number(event.currentTarget.value))}
          onPointerCancel={() => setTargetPolar(null)}
          onKeyUp={() => { if (targetPolar !== null) commitComposition(targetPolar) }}
          onBlur={() => { if (targetPolar !== null) commitComposition(targetPolar) }} />
        {targetPolar !== null && <small>Target {targetPolar}% polar</small>}
      </label>
      <div className="pf-row">
        <button className="btn btn--outline" onClick={() => apply(shuffleSequence(sequence), null, 0, 'Shuffled the sequence and kept its composition.')}>Shuffle order</button>
        <button className="btn btn--outline" onClick={undoChange} disabled={!undo.length}>Undo</button>
      </div>
    </div>
    <p className="pf-sr-only" role="status">{notice}</p>
  </section>
}
