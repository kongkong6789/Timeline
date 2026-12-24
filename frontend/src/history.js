// 历史版本接口：列表 / 详情 / 还原
async function request(url, init = {}) {
  const headers = { ...(init.headers || {}) }
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  if (init.method && init.method !== 'GET') {
    const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.slice(10) || ''
    headers['X-CSRFToken'] = csrf
  }
  const response = await fetch(url, { ...init, headers, credentials: 'same-origin' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `接口返回 HTTP ${response.status}`)
  return data
}

export function listHistory({ type, id, limit = 60 }) {
  const query = new URLSearchParams({ type, id, limit: String(limit) })
  return request(`/api/history/?${query}`)
}

export function getHistory(id) {
  return request(`/api/history/${id}/`)
}

export function restoreHistory(id) {
  return request(`/api/history/${id}/restore/`, { method: 'POST', body: '{}' })
}
