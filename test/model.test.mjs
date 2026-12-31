import assert from 'node:assert/strict'
import test from 'node:test'
import { BACKUP_LIMIT, exportBackup, filterTasks, parseBackup } from '../model.mjs'

const active = { id: 'a'.repeat(32), title: '<b>plain text</b>', done: false, createdAt: 20 }
const done = { id: 'b'.repeat(32), title: 'Completed', done: true, createdAt: 10 }

test('round trips all data with schema version and preserves text', () => {
  const archived = exportBackup([active, done])
  assert.equal(JSON.parse(archived).version, 1)
  assert.deepEqual(parseBackup(archived), [active, done])
  assert.deepEqual(parseBackup(exportBackup([])), [])
})

test('rejects invalid, oversized, unsupported, and duplicate records', () => {
  for (const data of [
    'invalid json', '{"version":2,"tasks":[]}', '{"version":1,"tasks":[],"extra":true}',
    ' '.repeat(BACKUP_LIMIT + 1), exportBackup([active, active]),
    exportBackup([{ ...active, done: 'false' }]), exportBackup([{ ...active, title: ' ' }]),
    exportBackup([{ ...active, title: 'a'.repeat(241) }]),
    exportBackup([{ ...active, id: '<script>' }]), exportBackup([{ ...active, createdAt: -1 }]),
    exportBackup([{ ...active, other: true }]),
  ]) assert.throws(() => parseBackup(data))
})

test('filters without removing tasks', () => {
  assert.deepEqual(filterTasks([active, done], 'active'), [active])
  assert.deepEqual(filterTasks([active, done], 'completed'), [done])
  assert.deepEqual(filterTasks([active, done], 'all'), [active, done])
})
