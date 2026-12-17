import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_STEPS } from './experiment'
import type { Command, Snapshot, WorkerRequest, WorkerResponse } from './experiment'
import type { DisulfideBond, Solvent } from './model'
import type { Residue } from './residues'

const STEPS_PER_UPDATE = 39

function nextSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0] || 1
}

export function useSimulation(initialSequence: Residue[]) {
  const worker = useRef<Worker | null>(null)
  const initial = useRef(initialSequence)
  const seed = useRef(0)
  const ids = useRef({ next: 0, interaction: 0, epoch: 0, pending: 0 })
  const replayEnd = useRef<number | null>(null)
  const endpoint = useRef<Snapshot | null>(null)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const send = useCallback((command: Command) => {
    if (!worker.current) return
    const state = ids.current
    const id = ++state.next
    if (command.type === 'advance') state.pending = id
    else state.interaction = id
    const request: WorkerRequest = { id, epoch: state.epoch, command }
    worker.current.postMessage(request)
  }, [])

  const reset = useCallback((sequence: Residue[], solvent: Solvent, freshSeed: boolean, disulfides?: readonly DisulfideBond[]) => {
    ids.current.epoch++
    ids.current.pending = 0
    replayEnd.current = null
    endpoint.current = null
    setRunning(false)
    setError(null)
    setSnapshot(null)
    if (freshSeed || !seed.current) seed.current = nextSeed()
    send({ type: 'init', sequence, solvent, seed: seed.current, disulfides })
  }, [send])

  useEffect(() => {
    const state = ids.current
    let instance: Worker
    try {
      instance = new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      setError('This browser could not start the simulation worker.')
      return
    }
    worker.current = instance
    const onMessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.epoch !== state.epoch) return
      if (data.id === state.pending) state.pending = 0
      if (data.id < state.interaction) return
      if (data.snapshot) {
        if (data.snapshot.step === data.snapshot.end) endpoint.current = data.snapshot
        setSnapshot(data.snapshot)
      }
      if (data.error || data.snapshot?.error) {
        setError(data.error ?? data.snapshot?.error ?? null)
        setRunning(false)
      }
      if (data.snapshot && (data.snapshot.step >= MAX_STEPS ||
        (replayEnd.current !== null && data.snapshot.step >= replayEnd.current))) {
        setRunning(false)
      }
    }
    const onError = () => {
      setError('This browser could not start the simulation worker. Reload the page to try again.')
      setRunning(false)
    }
    instance.addEventListener('message', onMessage)
    instance.addEventListener('error', onError)
    state.epoch++
    if (!seed.current) seed.current = nextSeed()
    send({ type: 'init', sequence: initial.current, solvent: 'water', seed: seed.current })
    return () => {
      instance.terminate()
      worker.current = null
      state.pending = 0
    }
  }, [send])

  useEffect(() => {
    if (!running) return
    let last = 0
    let frame = 0
    const onFrame = (now: number) => {
      if (!ids.current.pending && now - last >= 28) {
        last = now
        send({ type: 'advance', steps: Math.round(STEPS_PER_UPDATE * speed), until: replayEnd.current ?? undefined })
      }
      frame = requestAnimationFrame(onFrame)
    }
    frame = requestAnimationFrame(onFrame)
    return () => cancelAnimationFrame(frame)
  }, [running, speed, send])

  function play(next: boolean) {
    if (next && replayEnd.current !== null && snapshot && snapshot.step >= replayEnd.current) replayEnd.current = null
    setRunning(next)
  }

  function seek(step: number) {
    setRunning(false)
    replayEnd.current = null
    send({ type: 'seek', step })
  }

  function replay() {
    if (!snapshot?.end) return
    replayEnd.current = snapshot.end
    send({ type: 'replay' })
    setRunning(true)
  }

  function intervene(command: Extract<Command, { type: 'intervene' }>) {
    replayEnd.current = null
    send(command)
  }

  function getEndpoint() {
    return endpoint.current
  }

  return { snapshot, running, setRunning, speed, setSpeed, error, reset, seek, replay, intervene, send, play, getEndpoint }
}
