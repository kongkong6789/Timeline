let revision
let report
let queued
let pending
let savedSnapshot

async function request(init) {
  const response = await fetch('/api/workspace/', init)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || `接口返回 HTTP ${response.status}`)
  }
  return data
}

export async function loadWorkspace(onStatus) {
  report = onStatus
  const data = await request()
  revision = data.revision
  savedSnapshot = JSON.stringify({ projects: data.projects, permissions: data.permissions })
  report('数据库已连接')
  return data
}

export function queueSave(snapshot) {
  queued = JSON.stringify(snapshot)
  if (pending || queued === savedSnapshot) return
  pending = saveQueued().finally(() => { pending = undefined })
  pending.catch(() => {})
}

export async function flush() {
  await pending
}

async function saveQueued() {
  report('正在保存…')
  try {
    while (queued !== savedSnapshot) {
      const snapshot = queued
      const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.slice(10)
      const data = await request({
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf ?? '' },
        body: JSON.stringify({ revision, ...JSON.parse(snapshot) }),
      })
      revision = data.revision
      savedSnapshot = snapshot
    }
    report('已保存到数据库')
  } catch (error) {
    report(`保存失败 · ${error.message}`)
    throw error
  }
}
