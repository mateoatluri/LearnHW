import { Experiment } from './experiment'
import type { WorkerRequest, WorkerResponse } from './experiment'

let experiment: Experiment | undefined
let epoch = 0

self.addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  const { command, id } = data
  const respond = (snapshot: WorkerResponse['snapshot'], error?: string) => {
    const message: WorkerResponse = { id, epoch: data.epoch, snapshot, error }
    self.postMessage(message)
  }
  try {
    if (command.type === 'init') {
      epoch = data.epoch
      experiment = new Experiment(command.sequence, command.solvent, command.seed, command.disulfides)
    } else if (experiment && data.epoch === epoch) {
      switch (command.type) {
        case 'advance': experiment.advance(command.steps, command.until); break
        case 'seek': experiment.seek(command.step); break
        case 'replay': experiment.replay(); break
        case 'intervene': experiment.edit(command); break
        case 'undoMove': experiment.undoMove(); break
      }
    }
    respond(experiment?.snapshot() ?? null)
  } catch {
    respond(null, 'The simulation stopped unexpectedly. Restart to try again.')
  }
})
