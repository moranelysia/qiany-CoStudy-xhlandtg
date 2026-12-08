import ActivityWorker from './worker?worker&inline'

export function createActivityWorker(): Worker {
  return new ActivityWorker()
}
