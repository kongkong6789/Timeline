function csrfToken() {
  return document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.slice(10) || ''
}

async function request(url, init = {}) {
  const headers = { ...(init.headers || {}) }
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  if (init.method && init.method !== 'GET') headers['X-CSRFToken'] = csrfToken()
  const response = await fetch(url, { ...init, headers, credentials: 'same-origin' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `接口返回 HTTP ${response.status}`)
  return data
}

export function authStatus() {
  return request('/api/auth/status/')
}

export function setupAdmin(payload) {
  return request('/api/auth/setup/', { method: 'POST', body: JSON.stringify(payload) })
}

export function login(payload) {
  return request('/api/auth/login/', { method: 'POST', body: JSON.stringify(payload) })
}

export function logout() {
  return request('/api/auth/logout/', { method: 'POST', body: '{}' })
}

export function changePassword(payload) {
  return request('/api/auth/password/', { method: 'POST', body: JSON.stringify(payload) })
}

export function listAccounts() {
  return request('/api/auth/accounts/')
}

export function ensureDefaultAccounts() {
  return request('/api/auth/accounts/defaults/', { method: 'POST', body: '{}' })
}

export function createAccount(payload) {
  return request('/api/auth/accounts/', { method: 'POST', body: JSON.stringify(payload) })
}

export function updateAccount(id, payload) {
  return request(`/api/auth/accounts/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export function deleteAccount(id) {
  return request(`/api/auth/accounts/${id}/`, { method: 'DELETE' })
}

export function issueReset(id) {
  return request(`/api/auth/accounts/${id}/reset/`, { method: 'POST', body: '{}' })
}

export function resetPassword(payload) {
  return request('/api/auth/reset/', { method: 'POST', body: JSON.stringify(payload) })
}
