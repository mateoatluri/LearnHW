import { cloneState, createState, evaluate, integrate, isStable, moveResidue, polarity } from './model'
import type { DisulfideBond, Metrics, ModelState, Point, Solvent } from './model'
import type { Residue } from './residues'

export const MAX_STEPS = 24_000
const CHECKPOINT_INTERVAL = 30

type Intervention = { kind: 'solvent'; solvent: Solvent } | { kind: 'move'; index: number; target: Point; gesture?: number }
type Event = Intervention & { step: number }
type Marker = 'Solvent' | 'Move'
export type EnergySample = Metrics & { step: number; solventId: Solvent; markers: Marker[] }

export interface Snapshot {
  positions: Float64Array
  disulfides: readonly DisulfideBond[]
  step: number
  end: number
  solvent: Solvent
  energy: Metrics
  history: EnergySample[]
  error: string | null
  canUndoMove: boolean
}

export type Command =
  | { type: 'init'; sequence: Residue[]; solvent: Solvent; seed: number; disulfides?: readonly DisulfideBond[] }
  | { type: 'advance'; steps: number; until?: number }
  | { type: 'seek'; step: number }
  | { type: 'replay' }
  | { type: 'undoMove' }
  | ({ type: 'intervene' } & Intervention)

export type WorkerRequest = { id: number; epoch: number; command: Command }
export type WorkerResponse = { id: number; epoch: number; snapshot: Snapshot | null; error?: string }

export class Experiment {
  private readonly initial: ModelState
  private state: ModelState
  private readonly flags: boolean[]
  private readonly forces: Float64Array
  private readonly checkpoints = new Map<number, ModelState>()
  private readonly samples = new Map<number, EnergySample>()
  private events = new Map<number, Event[]>()
  private end = 0
  private error: string | null = null

  constructor(sequence: Residue[], solvent: Solvent, seed: number, disulfides: readonly DisulfideBond[] = []) {
    const bonded = new Set<number>()
    for (const [a, b] of disulfides) {
      if (a === b || sequence[a] !== 'C' || sequence[b] !== 'C' || bonded.has(a) || bonded.has(b)) {
        throw new Error('Each disulfide bond must join two distinct, unpaired cysteines.')
      }
      bonded.add(a)
      bonded.add(b)
    }
    this.initial = createState(sequence.length, solvent, seed, disulfides.map(([a, b]) => [a, b]))
    this.state = cloneState(this.initial)
    this.flags = polarity(sequence)
    this.forces = new Float64Array(this.state.positions.length)
    this.record()
  }

  private record() {
    const { step, solvent } = this.state
    const markers: Marker[] = Array.from(new Set(
      this.events.get(step)?.map(event => event.kind === 'solvent' ? 'Solvent' : 'Move'),
    ))
    if (step % CHECKPOINT_INTERVAL === 0 || markers.length) this.checkpoints.set(step, cloneState(this.state))
    this.samples.set(step, {
      step, solventId: solvent, ...evaluate(this.state, this.flags),
      markers,
    })
  }

  private apply(event: Intervention) {
    if (event.kind === 'solvent') this.state.solvent = event.solvent
    else moveResidue(this.state, event.index, event.target)
  }

  private runStep() {
    integrate(this.state, this.flags, this.forces)
    this.events.get(this.state.step)?.forEach(event => this.apply(event))
  }

  advance(steps: number, until = MAX_STEPS) {
    const stop = Math.min(until, MAX_STEPS)
    for (let i = 0; i < steps && !this.error && this.state.step < stop; i++) {
      const previousStep = this.state.step
      this.runStep()
      if (!isStable(this.state)) {
        this.seek(previousStep)
        this.error = 'The model became unstable. Restart the experiment to try again.'
        return
      }
      if (this.state.step > this.end) {
        this.end = this.state.step
        if (this.end % CHECKPOINT_INTERVAL === 0) this.record()
      }
    }
  }

  seek(target: number) {
    const step = Math.min(this.end, Math.max(0, Math.round(target)))
    let closest = 0
    for (const candidate of this.checkpoints.keys()) {
      if (candidate <= step && candidate > closest) closest = candidate
    }
    this.state = cloneState(this.checkpoints.get(closest) ?? this.initial)
    while (this.state.step < step) this.runStep()
  }

  replay() {
    this.state = cloneState(this.initial)
    this.events.get(0)?.forEach(event => this.apply(event))
  }

  edit(event: Intervention) {
    const { step } = this.state
    if (event.kind === 'solvent' && event.solvent === this.state.solvent) return
    const oldX = event.kind === 'move' ? this.state.positions[event.index * 2] : 0
    const oldY = event.kind === 'move' ? this.state.positions[event.index * 2 + 1] : 0
    this.apply(event)
    if (event.kind === 'move' &&
      oldX === this.state.positions[event.index * 2] && oldY === this.state.positions[event.index * 2 + 1]) return
    if (step < this.end) {
      for (const table of [this.events, this.checkpoints, this.samples]) {
        for (const key of table.keys()) if (key > step) table.delete(key)
      }
      this.end = step
    }
    const events = this.events.get(step) ?? []
    events.push({ ...event, step })
    this.events.set(step, events)
    this.record()
  }

  undoMove() {
    if (this.state.step !== 0 || this.end !== 0) return
    const events = this.events.get(0) ?? []
    let lastMove = events.length - 1
    while (lastMove >= 0 && events[lastMove].kind !== 'move') lastMove--
    if (lastMove < 0) return
    const event = events[lastMove]
    const group = event.kind === 'move' ? event.gesture : undefined
    const remaining = events.filter((candidate, i) =>
      i !== lastMove && (group === undefined || candidate.kind !== 'move' || candidate.gesture !== group),
    )
    this.events.set(0, remaining)
    this.replay()
    this.record()
  }

  snapshot(): Snapshot {
    const stride = Math.max(1, Math.ceil(this.end / CHECKPOINT_INTERVAL / 140))
    const history = Array.from(this.samples.values()).filter(sample =>
      sample.markers.length || sample.step % (stride * CHECKPOINT_INTERVAL) === 0,
    )
    return {
      positions: this.state.positions.slice(), disulfides: this.state.disulfides, step: this.state.step, end: this.end,
      solvent: this.state.solvent, energy: evaluate(this.state, this.flags), history, error: this.error,
      canUndoMove: this.end === 0 && (this.events.get(0)?.some(event => event.kind === 'move') ?? false),
    }
  }
}
