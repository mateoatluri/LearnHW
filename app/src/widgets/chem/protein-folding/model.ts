import { RESIDUES } from './residues'
import type { Residue } from './residues'

export type Solvent = 'water' | 'nonpolar'
export const SOLVENTS: Record<Solvent, string> = { water: 'Water', nonpolar: 'Nonpolar model solvent' }
export type Point = { x: number; y: number }
export type DisulfideBond = readonly [first: number, second: number]

export interface ModelState {
  positions: Float64Array
  velocities: Float64Array
  random: number
  step: number
  solvent: Solvent
  disulfides: readonly DisulfideBond[]
}

export interface Metrics {
  internal: number
  solvent: number
  effective: number
  nonpolarExposure: number | null
}

const STEP = 0.018
const BOND_STIFFNESS = 86
// Bead-center distance and stiffness in model units.
const DISULFIDE_LENGTH = 1.35
const DISULFIDE_STIFFNESS = 16
const STERIC_STIFFNESS = 95
const STERIC_RADIUS = 0.84
const CONTACT_RANGE = 3.2
const LOCAL_RANGE = 1.48

export function createState(length: number, solvent: Solvent, seed: number, disulfides: readonly DisulfideBond[] = []): ModelState {
  const positions = new Float64Array(length * 2)
  for (let i = 0; i < length; i++) positions[i * 2] = i - (length - 1) / 2
  return { positions, velocities: new Float64Array(length * 2), random: seed >>> 0 || 1, step: 0, solvent, disulfides }
}

export function cloneState(state: ModelState): ModelState {
  return { ...state, positions: state.positions.slice(), velocities: state.velocities.slice() }
}

function noise(state: ModelState) {
  let x = state.random
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.random = x >>> 0
  return state.random / 4294967296 * 2 - 1
}

function harmonic(stiffness: number, delta: number) {
  return 0.5 * stiffness * delta * delta
}

// One bead per residue. The solvent term rewards favorable nearby contacts as a
// proxy for shielding from solvent. The energies are deliberately uncalibrated.
export function evaluate(state: ModelState, polar: readonly boolean[], forces?: Float64Array): Metrics {
  const { positions, solvent } = state
  forces?.fill(0)
  let internal = 0
  let solvation = 0
  for (const [first, second] of state.disulfides) {
    const a = first * 2
    const b = second * 2
    const dx = positions[b] - positions[a]
    const dy = positions[b + 1] - positions[a + 1]
    const distance = Math.max(Math.hypot(dx, dy), 1e-8)
    const extension = distance - DISULFIDE_LENGTH
    internal += harmonic(DISULFIDE_STIFFNESS, extension)
    if (forces) {
      const scale = DISULFIDE_STIFFNESS * extension / distance
      forces[a] += scale * dx
      forces[a + 1] += scale * dy
      forces[b] -= scale * dx
      forces[b + 1] -= scale * dy
    }
  }
  const contacts = forces ? null : new Float64Array(polar.length)
  for (let i = 0; i < polar.length; i++) {
    const a = i * 2
    for (let j = i + 1; j < polar.length; j++) {
      const b = j * 2
      const dx = positions[b] - positions[a]
      const dy = positions[b + 1] - positions[a + 1]
      const square = dx * dx + dy * dy
      const adjacent = j === i + 1
      if (!adjacent && square >= CONTACT_RANGE * CONTACT_RANGE) continue
      const distance = Math.max(Math.sqrt(square), 1e-8)
      let slope = 0
      if (adjacent) {
        const extension = distance - 1
        internal += harmonic(BOND_STIFFNESS, extension)
        slope = BOND_STIFFNESS * extension
      } else {
        if (distance < STERIC_RADIUS) {
          const overlap = distance - STERIC_RADIUS
          internal += harmonic(STERIC_STIFFNESS, overlap)
          slope += STERIC_STIFFNESS * overlap
        }
        if (j === i + 2 && distance < LOCAL_RANGE) {
          const bend = distance - LOCAL_RANGE
          internal += harmonic(2.4, bend)
          slope += 2.4 * bend
        }
        if (j > i + 2) {
          const t = Math.max(0, (distance - STERIC_RADIUS) / (CONTACT_RANGE - STERIC_RADIUS))
          const contact = 1 - t * t * (3 - 2 * t)
          const favored = solvent === 'water' ? !polar[i] && !polar[j] : polar[i] && polar[j]
          const strength = favored ? 1.25 : polar[i] !== polar[j] ? 0.14 : 0.04
          solvation -= strength * contact
          slope += strength * 6 * t * (1 - t) / (CONTACT_RANGE - STERIC_RADIUS)
          if (contacts) {
            contacts[i] += contact
            contacts[j] += contact
          }
        }
      }
      if (forces) {
        const fx = slope * dx / distance
        const fy = slope * dy / distance
        forces[a] += fx
        forces[a + 1] += fy
        forces[b] -= fx
        forces[b + 1] -= fy
      }
    }
  }
  let exposure = 0
  let count = 0
  contacts?.forEach((contact, index) => {
    if (!polar[index]) {
      exposure += Math.exp(-contact)
      count++
    }
  })
  return { internal, solvent: solvation, effective: internal + solvation, nonpolarExposure: count ? exposure / count : null }
}

export function polarity(sequence: readonly Residue[]) {
  return sequence.map(code => RESIDUES[code].polar)
}

export function integrate(state: ModelState, flags: readonly boolean[], forces: Float64Array) {
  evaluate(state, flags, forces)
  const damping = state.solvent === 'water' ? 0.975 : 0.968
  const thermalKick = state.step < 100 ? 0.095 : 0.065
  for (let i = 0; i < state.positions.length; i++) {
    state.velocities[i] = state.velocities[i] * damping + STEP * forces[i] + thermalKick * noise(state)
    state.positions[i] += STEP * state.velocities[i]
  }
  state.step++
}

function orientation(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function crosses(a: Point, b: Point, c: Point, d: Point) {
  return orientation(a, b, c) * orientation(a, b, d) < 0 && orientation(c, d, a) * orientation(c, d, b) < 0
}

export function moveResidue(state: ModelState, index: number, target: Point) {
  const { positions, velocities } = state
  const count = positions.length / 2
  if (index < 0 || index >= count || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return
  const at = (i: number): Point => ({ x: positions[2 * i], y: positions[2 * i + 1] })
  const current = at(index)
  const dx = target.x - current.x
  const dy = target.y - current.y
  const scale = Math.min(1, 0.24 / (Math.hypot(dx, dy) || 1))
  const candidate = { x: current.x + dx * scale, y: current.y + dy * scale }
  const neighbors = [index - 1, index + 1].filter(i => i >= 0 && i < count)
  for (let i = 0; i < count; i++) {
    if (i === index) continue
    const p = at(i)
    const distance = Math.hypot(candidate.x - p.x, candidate.y - p.y)
    if (distance < 0.68 || (neighbors.includes(i) && distance > 1.27)) return
    if (i + 1 < count && i + 1 !== index) {
      const next = at(i + 1)
      if (crosses(current, candidate, p, next)) return
      if (neighbors.some(n => n !== i && n !== i + 1 && crosses(candidate, at(n), p, next))) return
    }
  }
  positions[index * 2] = candidate.x
  positions[index * 2 + 1] = candidate.y
  velocities[index * 2] = 0
  velocities[index * 2 + 1] = 0
}

export function isStable(state: ModelState) {
  const p = state.positions
  for (let i = 0; i < p.length; i += 2) {
    if (!Number.isFinite(p[i]) || !Number.isFinite(p[i + 1])) return false
    if (i > 0) {
      const bond = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
      if (bond < 0.45 || bond > 1.65) return false
    }
  }
  return true
}
