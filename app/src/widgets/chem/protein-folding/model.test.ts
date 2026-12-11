import { describe, expect, it } from 'vitest'
import { Experiment } from './experiment'
import { cloneState, createState, evaluate, integrate, isStable, moveResidue, polarity } from './model'
import { AMINO_ACIDS, composeSequence, DEFAULT_SEQUENCE, RESIDUES } from './residues'
import type { Residue } from './residues'

describe('planar folding model', () => {
  it('matches the energy gradient and respects solvent changes without moving the chain', () => {
    const state = createState(10, 'water', 17)
    state.positions[5] = 0.5
    state.positions[9] = -0.3
    const flags = polarity(DEFAULT_SEQUENCE.slice(0, 10))
    const direction = new Float64Array(state.positions.length)
    const water = evaluate(state, flags, direction).effective
    for (let i = 0; i < direction.length; i++) {
      const up = cloneState(state)
      const down = cloneState(state)
      up.positions[i] += 0.00001
      down.positions[i] -= 0.00001
      expect(direction[i]).toBeCloseTo((evaluate(down, flags).effective - evaluate(up, flags).effective) / 0.00002, 5)
    }
    const coordinates = state.positions.slice()
    state.solvent = 'nonpolar'
    expect(evaluate(state, flags).effective).not.toBe(water)
    expect(state.positions).toEqual(coordinates)
  })

  it.each([10, 30, 36, 100])('stays connected and reduces nonpolar exposure at length %i', length => {
    const flags = polarity(Array.from({ length }, (_, i) => DEFAULT_SEQUENCE[i % DEFAULT_SEQUENCE.length]))
    const exposures: number[] = []
    for (const seed of [3, 17, 99]) {
      const state = createState(length, 'water', seed)
      const forces = new Float64Array(length * 2)
      for (let tick = 0; tick < 4200; tick++) {
        integrate(state, flags, forces)
        if (tick % 30 === 0) expect(isStable(state)).toBe(true)
      }
      exposures.push(evaluate(state, flags).nonpolarExposure ?? 1)
    }
    expect(exposures.reduce((a, b) => a + b) / exposures.length).toBeLessThan(0.94)
  })

  it('bounds spatial moves and preserves chain topology during a drag', () => {
    const state = createState(10, 'water', 13)
    moveResidue(state, 3, { x: 30, y: 60 })
    expect(state.positions[7]).toBeGreaterThan(0)
    for (let i = 0; i < 100; i++) moveResidue(state, 3, { x: 30, y: 60 })
    expect(isStable(state)).toBe(true)
    expect(state.step).toBe(0)
  })

  it('reconstructs checkpoints, exact replay, and branches on an intervention', () => {
    const experiment = new Experiment(DEFAULT_SEQUENCE, 'water', 56)
    experiment.edit({ kind: 'move', index: 12, target: { x: -5.5, y: 0.5 } })
    experiment.advance(73)
    experiment.edit({ kind: 'solvent', solvent: 'nonpolar' })
    experiment.advance(67)
    const recorded = experiment.snapshot()

    experiment.seek(51)
    expect(experiment.snapshot().solvent).toBe('water')
    experiment.advance(89)
    expect(experiment.snapshot().positions).toEqual(recorded.positions)

    experiment.replay()
    for (let i = 0; i < 20; i++) experiment.advance(7)
    expect(experiment.snapshot().positions).toEqual(recorded.positions)
    expect(experiment.snapshot().energy).toEqual(recorded.energy)

    experiment.seek(53)
    experiment.edit({ kind: 'solvent', solvent: 'nonpolar' })
    expect(experiment.snapshot().end).toBe(53)
    experiment.advance(87)
    expect(experiment.snapshot().positions).not.toEqual(recorded.positions)
  })

  it('undoes a pre-run spatial move and keeps same-step solvent changes', () => {
    const experiment = new Experiment(DEFAULT_SEQUENCE, 'water', 5)
    const initial = experiment.snapshot()
    experiment.edit({ kind: 'move', index: 4, target: { x: -13.5, y: 2 }, gesture: 1 })
    experiment.edit({ kind: 'move', index: 4, target: { x: -13.5, y: 2 }, gesture: 1 })
    experiment.edit({ kind: 'solvent', solvent: 'nonpolar' })
    expect(experiment.snapshot().history[0].markers).toEqual(['Move', 'Solvent'])
    experiment.undoMove()
    expect(experiment.snapshot().history[0].markers).toEqual(['Solvent'])
    expect(experiment.snapshot().positions).toEqual(initial.positions)
    expect(experiment.snapshot().solvent).toBe('nonpolar')
  })
})

describe('residue data and composition', () => {
  it('has 20 identities and regenerates the entire chain with the requested count', () => {
    expect(AMINO_ACIDS).toHaveLength(20)
    expect(DEFAULT_SEQUENCE).toHaveLength(36)
    const result: Residue[] = composeSequence(76, 37)
    expect(result).toHaveLength(76)
    expect(result.filter(code => RESIDUES[code].polar)).toHaveLength(37)
  })
})
