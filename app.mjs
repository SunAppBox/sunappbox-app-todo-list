import {
  BACKUP_LIMIT, changeDatabase, exportBackup, filterTasks, openDatabase, parseBackup, readDatabase,
} from './model.mjs'

const chinese = navigator.language.toLowerCase().startsWith('zh')
const copy = chinese ? {
  title: '待办清单', import: '导入', export: '导出', progressLabel: '完成进度',
  newTask: '新任务', placeholder: '接下来要做什么？', add: '添加', filter: '筛选任务',
  active: '未完成', all: '全部', completed: '已完成', clear: '清理已完成', tasks: '任务',
  undo: '撤销', cancel: '取消', confirm: '确认', save: '保存', edit: '编辑任务',
  remove: '删除任务', toggle: '切换完成状态', missing: '这项任务已不存在。',
  empty: '还没有任务。添加第一项吧。', emptyActive: '没有未完成的任务。', emptyDone: '还没有已完成的任务。',
  blocked: '无法使用浏览器存储。请在允许本地存储的光匣窗口或浏览器中打开。',
  writeError: '保存失败。请检查浏览器存储设置。',
  limit: '最多可保存 1500 项任务。', titleError: '请输入任务内容。',
  cleared: '已清理完成的任务。', deleted: '已删除任务。', restored: '已撤销这次移除。',
  imported: '已恢复备份。', exportError: '无法导出备份。', invalid: '备份无效或文件过大，现有任务未改变。',
  clearCopy: '将移除所有已完成任务。清理后可以撤销。',
  replace: '用备份替换任务？', replaceCopy: count => '将用备份中的 ' + count + ' 项任务替换当前清单。建议先导出当前数据。',
} : {
  title: 'Todo List', import: 'Import', export: 'Export', progressLabel: 'Progress',
  newTask: 'New task', placeholder: 'What needs doing?', add: 'Add', filter: 'Filter tasks',
  active: 'Active', all: 'All', completed: 'Completed', clear: 'Clear completed', tasks: 'Tasks',
  undo: 'Undo', cancel: 'Cancel', confirm: 'Confirm', save: 'Save', edit: 'Edit task',
  remove: 'Delete task', toggle: 'Toggle completed', missing: 'This task is no longer available.',
  empty: 'Your list is empty. Add a task to get started.', emptyActive: 'No active tasks.', emptyDone: 'No completed tasks yet.',
  blocked: 'Browser storage is unavailable. Open in a SunAppBox window or browser that allows local storage.',
  writeError: 'Could not save. Check your browser storage settings.',
  limit: 'This list can hold up to 1,500 tasks.', titleError: 'Enter a task title.',
  cleared: 'Completed tasks cleared.', deleted: 'Task deleted.', restored: 'Removal undone.',
  imported: 'Backup restored.', exportError: 'Could not export a backup.', invalid: 'Invalid or oversized backup. Your tasks were kept.',
  clearCopy: 'This removes all completed tasks. You can undo it afterward.',
  replace: 'Replace tasks from backup?', replaceCopy: count => 'Replace this list with ' + count + ' tasks from the backup. Export your current list first if you want to keep it.',
}

const byId = id => document.getElementById(id)
const tasksList = byId('tasks')
const taskInput = byId('task')
const fileInput = byId('file')
const dialog = byId('dialog')
const editInput = byId('edit-title')
const filters = [...document.querySelectorAll('[data-filter]')]
const controls = [taskInput, ...['add-button', 'import', 'export', 'clear', 'undo'].map(byId)]
const iconPaths = {
  edit: 'M13.5 6.5l4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7',
}
let database
let tasks = []
let filter = 'all'
let busy = false
let undoTasks = []
let dialogAction

document.documentElement.lang = chinese ? 'zh-CN' : 'en'
document.title = copy.title
for (const [id, key] of Object.entries({
  heading: 'title', 'progress-label': 'progressLabel', 'add-button': 'add',
  import: 'import', export: 'export', clear: 'clear', undo: 'undo', cancel: 'cancel',
})) byId(id).textContent = copy[key]
taskInput.setAttribute('aria-label', copy.newTask)
taskInput.placeholder = copy.placeholder
byId('filters').setAttribute('aria-label', copy.filter)
tasksList.setAttribute('aria-label', copy.tasks)
for (const button of filters) button.textContent = copy[button.dataset.filter]

function notice(message, options = {}) {
  const feedback = byId('feedback')
  feedback.hidden = !message
  feedback.dataset.error = String(Boolean(options.error))
  byId('status').textContent = message
  byId('undo').hidden = !options.undo
}

function updateControls() {
  for (const control of controls) control.disabled = !database || busy
  byId('clear').disabled ||= !tasks.some(task => task.done)
  for (const control of tasksList.querySelectorAll('button, input')) control.disabled = !database || busy
}

function iconButton(action, label, title) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.action = action
  button.title = label
  button.setAttribute('aria-label', label + ' — ' + title)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [name, value] of Object.entries({
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.65',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(name, value)
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', iconPaths[action])
  svg.append(path)
  button.append(svg)
  return button
}

function taskRow(task) {
  const row = document.createElement('li')
  row.className = task.done ? 'task completed' : 'task'
  row.dataset.id = task.id
  const label = document.createElement('label')
  label.className = 'toggle'
  const checkbox = document.createElement('input')
  checkbox.type = 'checkbox'
  checkbox.checked = task.done
  checkbox.dataset.action = 'toggle'
  checkbox.setAttribute('aria-label', copy.toggle + ' — ' + task.title)
  label.append(checkbox)
  const title = document.createElement('span')
  title.className = 'task-title'
  title.textContent = task.title
  row.append(label, title, iconButton('edit', copy.edit, task.title), iconButton('delete', copy.remove, task.title))
  return row
}

function render(focus) {
  const done = tasks.filter(task => task.done).length
  byId('count').textContent = done + ' / ' + tasks.length
  byId('progress').max = tasks.length || 1
  byId('progress').value = done
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter))
  const visible = [...filterTasks(tasks, filter)].sort((a, b) => b.createdAt - a.createdAt)
  tasksList.replaceChildren(...visible.map(taskRow))
  const empty = byId('empty')
  empty.hidden = !database || visible.length > 0
  empty.textContent = filter === 'active' ? copy.emptyActive : filter === 'completed' ? copy.emptyDone : copy.empty
  tasksList.setAttribute('aria-busy', 'false')
  updateControls()
  if (focus) {
    const target = tasksList.querySelector('[data-id="' + focus.id + '"] [data-action="' + focus.action + '"]')
    const fallback = filters.find(button => button.dataset.filter === filter)
    if (target) target.focus()
    else fallback.focus()
  }
}

async function mutate(change, options = {}) {
  if (!database || busy) return false
  busy = true
  updateControls()
  try {
    tasks = await changeDatabase(database, change)
    if (options.showNew && filter === 'completed') filter = 'active'
    if (options.removed) undoTasks = options.removed()
    notice(options.message ?? '', { undo: undoTasks.length > 0 && Boolean(options.removed) })
    return true
  } catch (error) {
    const message = error?.message === 'limit' ? copy.limit
      : error?.message === 'missing' ? copy.missing : copy.writeError
    notice(message, { error: true, undo: undoTasks.length > 0 })
    return false
  } finally {
    busy = false
    render(options.focus)
  }
}

function showDialog(title, options) {
  byId('dialog-title').textContent = title
  byId('dialog-copy').hidden = !options.copy
  byId('dialog-copy').textContent = options.copy ?? ''
  editInput.hidden = options.edit === undefined
  editInput.required = !editInput.hidden
  editInput.value = options.edit ?? ''
  byId('confirm').textContent = options.confirm ?? copy.confirm
  dialogAction = options.action
  editInput.setCustomValidity('')
  dialog.showModal()
  if (!editInput.hidden) {
    editInput.focus()
    editInput.select()
  } else byId('cancel').focus()
}

editInput.addEventListener('input', () => editInput.setCustomValidity(''))
byId('dialog-form').addEventListener('submit', event => {
  event.preventDefault()
  if (event.submitter?.value === 'cancel') {
    dialog.close()
    return
  }
  const title = editInput.value.trim()
  if (!editInput.hidden && !title) {
    editInput.setCustomValidity(copy.titleError)
    editInput.reportValidity()
    return
  }
  const action = dialogAction
  dialog.close()
  action?.(title)
})

byId('add').addEventListener('submit', async event => {
  event.preventDefault()
  const title = taskInput.value.trim()
  if (!title) {
    taskInput.setCustomValidity(copy.titleError)
    taskInput.reportValidity()
    return
  }
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('')
  const added = await mutate(current => [{ id, title, done: false, createdAt: Date.now() }, ...current], { showNew: true })
  if (added) taskInput.value = ''
  taskInput.focus()
})
taskInput.addEventListener('input', () => taskInput.setCustomValidity(''))

byId('filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter]')
  if (!button) return
  filter = button.dataset.filter
  render()
})

function updateTask(current, id, patch) {
  if (!current.some(task => task.id === id)) throw new Error('missing')
  return current.map(task => task.id === id ? { ...task, ...patch } : task)
}

tasksList.addEventListener('change', event => {
  if (event.target.dataset.action !== 'toggle') return
  const { checked } = event.target
  const { id } = event.target.closest('.task').dataset
  void mutate(current => updateTask(current, id, { done: checked }), { focus: { id, action: 'toggle' } })
})

function removeTasks(predicate, message, focus) {
  let removed = []
  return mutate(current => {
    removed = current.filter(predicate)
    if (!removed.length) throw new Error('missing')
    return current.filter(task => !predicate(task))
  }, { message, removed: () => removed, focus })
}

tasksList.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]')
  if (!button || busy) return
  const { id } = button.closest('.task').dataset
  const { action } = button.dataset
  if (action === 'edit') {
    const task = tasks.find(item => item.id === id)
    if (!task) return
    showDialog(copy.edit, {
      edit: task.title, confirm: copy.save,
      action: title => mutate(current => updateTask(current, id, { title }), { focus: { id, action } }),
    })
  } else void removeTasks(task => task.id === id, copy.deleted, { id, action })
})

byId('clear').addEventListener('click', () => showDialog(copy.clear, {
  copy: copy.clearCopy, action: () => removeTasks(task => task.done, copy.cleared),
}))
byId('undo').addEventListener('click', async () => {
  if (await mutate(current => {
    const ids = new Set(current.map(task => task.id))
    return [...current, ...undoTasks.filter(task => !ids.has(task.id))]
  }, { message: copy.restored })) undoTasks = []
})

byId('import').addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0]
  fileInput.value = ''
  if (!file || busy) return
  try {
    if (file.size > BACKUP_LIMIT) throw new Error('size')
    const restored = parseBackup(await file.text())
    showDialog(copy.replace, {
      copy: copy.replaceCopy(restored.length), action: async () => {
        if (await mutate(() => restored, { message: copy.imported })) undoTasks = []
      },
    })
  } catch {
    notice(copy.invalid, { error: true, undo: undoTasks.length > 0 })
  }
})

byId('export').addEventListener('click', async () => {
  if (!database || busy) return
  try {
    const data = exportBackup(await readDatabase(database))
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'sunappbox-todo-' + new Date().toISOString().slice(0, 10) + '.json'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    notice(copy.exportError, { error: true })
  }
})

updateControls()
try {
  const connection = await openDatabase()
  tasks = await readDatabase(connection)
  database = connection
} catch {
  notice(copy.blocked, { error: true })
}
render()
