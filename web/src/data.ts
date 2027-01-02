import type { Detail, Grid, Library } from './types'

const held = new Map<string, Promise<unknown>>()

function load<T>(path: string): Promise<T> {
  let found = held.get(path)
  if (!found) {
    found = fetch(path).then((r) => {
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error(path)
      return r.json()
    })
    held.set(path, found)
    found.catch(() => held.delete(path))
  }
  return found as Promise<T>
}

export const library = () => load<Library>('/data/deals.json')
export const detail = (id: string) => load<Detail>(`/data/deals/${id}.json`)
export const grid = (id: string, conditions: string) =>
  load<Grid>(`/data/lab/${id}/${conditions}.json`)

const groups = new Map<string, Promise<Detail[]>>()
export function details(ids: string[]): Promise<Detail[]> {
  const key = ids.join()
  let found = groups.get(key)
  if (!found) {
    found = Promise.all(ids.map(detail))
    groups.set(key, found)
    found.catch(() => groups.delete(key))
  }
  return found
}
