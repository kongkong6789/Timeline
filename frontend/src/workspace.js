let revision
let report
let queued
let pending
let savedSnapshot
const pendingFiles = new Map()

async function request(init) {
  const response = await fetch('/api/workspace/', { credentials: 'same-origin', ...init })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || `接口返回 HTTP ${response.status}`)
  }
  return data
}

export async function loadWorkspace(onStatus) {
  // 可选回调：不传时保持上一次的 report（避免历史页等二次加载把 report 设成 undefined）
  if (typeof onStatus === 'function') report = onStatus
  const data = await request()
  queued = undefined
  pendingFiles.clear()
  revision = data.revision
  savedSnapshot = JSON.stringify({ projects: data.projects, permissions: data.permissions, totalTimeline: data.totalTimeline, people: data.people })
  if (typeof report === 'function') report('数据库已连接')
  return data
}

export function queueSave(snapshot, files = []) {
  const references = new Set(snapshot.projects.flatMap(project => project.tasks.flatMap(
    task => (task.deliveryAttachments || []).map(attachment => attachment.id),
  )))
  for (const id of pendingFiles.keys()) if (!references.has(id)) pendingFiles.delete(id)
  for (const [id, file] of files) pendingFiles.set(id, file)
  queued = JSON.stringify(snapshot)
  if (pending || queued === savedSnapshot) return
  pending = saveQueued().finally(() => { pending = undefined })
  pending.catch(() => {})
}

export async function flush() {
  await pending
}

async function saveQueued() {
  if (typeof report === 'function') report('正在保存…')
  try {
    while (queued !== savedSnapshot) {
      const snapshot = queued
      const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.slice(10)
      const dataToSave = { revision, ...JSON.parse(snapshot) }
      const files = [...pendingFiles]
      const form = new FormData()
      if (files.length) {
        form.set('snapshot', JSON.stringify(dataToSave))
        for (const [id, file] of files) form.set(id, file)
      }
      const data = await request({
        method: files.length ? 'POST' : 'PUT',
        headers: files.length ? { 'X-CSRFToken': csrf ?? '' } : { 'Content-Type': 'application/json', 'X-CSRFToken': csrf ?? '' },
        body: files.length ? form : JSON.stringify(dataToSave),
      })
      for (const [id] of files) pendingFiles.delete(id)
      revision = data.revision
      savedSnapshot = snapshot
    }
    if (typeof report === 'function') report('已保存到数据库')
  } catch (error) {
    if (typeof report === 'function') report(`保存失败 · ${error.message}`)
    throw error
  }
}

export async function historyRequest(kind, project, version, restore = false) {
  await flush()
  if (queued && queued !== savedSnapshot) throw new Error('还有未保存的修改，请先保存')
  const params = new URLSearchParams({kind, project})
  if (version) params.set('version', version)
  const csrf = document.cookie.split('; ').find(c => c.startsWith('csrftoken='))?.slice(10)
  const response = await fetch('/api/workspace/history/?' + params, restore ? {
    method: 'POST', headers: {'Content-Type':'application/json','X-CSRFToken':csrf},
    body: JSON.stringify({revision})
  } : {})
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || '版本操作失败')
  return data
}
