export const DATABASE_NAME = 'sunappbox-todo-list'
export const BACKUP_LIMIT = 3 * 1024 * 1024
export const TASK_LIMIT = 1500
export const TITLE_LIMIT = 240

function exactKeys(value, expected) {
  return value !== null && typeof value === 'object' &&
    Object.keys(value).length === expected.length &&
    expected.every(key => Object.hasOwn(value, key))
}

export function parseBackup(text) {
  if (new TextEncoder().encode(text).length > BACKUP_LIMIT) throw new Error('size')
  const backup = JSON.parse(text)
  if (!exactKeys(backup, ['version', 'tasks']) || backup.version !== 1 ||
      !Array.isArray(backup.tasks) || backup.tasks.length > TASK_LIMIT) throw new Error('format')

  const ids = new Set()
  return backup.tasks.map(task => {
    if (!exactKeys(task, ['id', 'title', 'done', 'createdAt']) ||
        typeof task.id !== 'string' || !/^[a-f0-9]{32}$/.test(task.id) || ids.has(task.id) ||
        typeof task.title !== 'string' || !task.title.trim() || task.title.length > TITLE_LIMIT ||
        typeof task.done !== 'boolean' || !Number.isSafeInteger(task.createdAt) ||
        task.createdAt < 0 || task.createdAt > 8640000000000000) throw new Error('task')
    ids.add(task.id)
    return { id: task.id, title: task.title.trim(), done: task.done, createdAt: task.createdAt }
  })
}

export function exportBackup(tasks) {
  return JSON.stringify({ version: 1, tasks }, null, 2)
}

export function filterTasks(tasks, filter) {
  if (filter === 'active') return tasks.filter(task => !task.done)
  if (filter === 'completed') return tasks.filter(task => task.done)
  return tasks
}

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('todo')
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('blocked'))
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}

export function readDatabase(db) {
  return new Promise((resolve, reject) => {
    const request = db.transaction('todo').objectStore('todo').get('tasks')
    request.onsuccess = () => resolve(request.result ?? [])
    request.onerror = () => reject(request.error)
  })
}

// Read and mutate in one transaction so two open windows cannot overwrite each other’s changes.
export function changeDatabase(db, mutate) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('todo', 'readwrite')
    const store = tx.objectStore('todo')
    const read = store.get('tasks')
    let result
    let cause
    read.onsuccess = () => {
      try {
        result = mutate(read.result ?? [])
        if (result.length > TASK_LIMIT) throw new Error('limit')
        store.put(result, 'tasks')
      } catch (error) {
        cause = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(cause ?? tx.error)
  })
}
