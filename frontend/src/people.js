import { uid } from './uid.js'
import { issueReset, createAccount, deleteAccount, listAccounts, updateAccount } from './auth.js'

const iconPaths = {
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6"/><circle cx="9" cy="7" r="4"/>',
  building: '<path d="M3 21h18M5 21V5l7-3 7 3v16M9 8h.01M15 8h.01M9 12h.01M15 12h.01M10 21v-5h4v5"/>',
  brief: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18m-9 0v2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 5H5v14h14v-7m-9 2 1-4 7-7 3 3-7 7z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
}
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name]}</svg>`
const usernamePattern = /^[A-Za-z0-9_\u4e00-\u9fff]{2,32}$/
const defaultPassword = '123456'

function defaultUsername(name, taken) {
  let base = [...String(name || '').trim()].filter(char => /^[A-Za-z0-9_\u4e00-\u9fff]$/.test(char)).join('')
  if (base.length < 2) base = (base + '成员').slice(0, 32)
  base = base.slice(0, 32)
  let candidate = base
  let index = 2
  while (taken.has(candidate)) {
    const suffix = String(index)
    candidate = base.slice(0, 32 - suffix.length) + suffix
    index += 1
  }
  return candidate
}

function departmentTone(department) {
  const index = ['运营部', '制片部', '后期部', '品牌传播部', '设计部'].indexOf(department)
  return `people-tone-${index < 0 ? 5 + ([...department].reduce((sum, char) => sum + char.codePointAt(0), 0) % 2) : index}`
}

export function titleParts(person) {
  if (person.titleEnglish?.trim()) return [person.title, person.titleEnglish]
  const title = person.title.trim()
  const bilingual = title.replace(/^[（(](.*)[）)]$/, '$1').trim()
  const leadingEnglish = bilingual.match(/^([A-Za-z][\x20-\x7e]*?)\s*(\p{Script=Han}.*)$/u)
  const trailingEnglish = bilingual.match(/^(.*\p{Script=Han})\s+([A-Za-z][\x20-\x7e]*)$/u)
  if (leadingEnglish) return [leadingEnglish[2], leadingEnglish[1].replace(/\s*-$/, '')]
  if (trailingEnglish) return [trailingEnglish[1], trailingEnglish[2]]
  return [title, '']
}

export function usePeople({ $, esc, render, renderOverlay, refresh, saveState, flush, toast, nextTick, unassign, session, refreshSession }) {
  let records = []
  let accounts = []
  let search = ''
  let department = ''
  let editor = null
  let trigger = null
  const get = id => records.find(person => person.id === id)
  const groupOf = person => person.department || '未分组'
  const groups = () => [...new Set(records.map(groupOf))]
  const option = (id, label, active) => `<option value="${esc(id)}" ${active === id ? 'selected' : ''}>${esc(label)}</option>`
  const managesAccounts = () => session()?.role === 'admin'
  const accountOf = personId => accounts.find(account => account.personId === personId)

  function ownerOptions(task) {
    task = task || {}
    const active = get(task.ownerId) ? task.ownerId : task.owner ? 'legacy' : ''
    return option('', '未分配', active) +
      (active === 'legacy' ? option('legacy', task.owner + '（原记录）', active) : '') +
      groups().map(group => `<optgroup label="${esc(group)}">${records.filter(person => groupOf(person) === group)
        .map(person => option(person.id, [person.name, person.title, person.titleEnglish].filter(Boolean).join(' · '), active)).join('')}</optgroup>`).join('')
  }

  async function refreshAccounts() {
    if (!managesAccounts()) {
      accounts = []
      return accounts
    }
    accounts = (await listAccounts()).accounts
    return accounts
  }

  function page() {
    const query = search.trim().toLowerCase()
    const filtered = records.filter(person => {
      const account = accountOf(person.id)
      return (!department || groupOf(person) === department) &&
        [person.name, person.title, person.titleEnglish, groupOf(person), account?.username, account?.role === 'admin' ? '管理员' : account ? '成员' : '']
          .some(value => value?.toLowerCase().includes(query))
    })
    const departments = groups()
    const opened = records.filter(person => accountOf(person.id)).length
    const stats = [
      ['users', '团队成员', records.length, '当前人员库'],
      ['building', '组织部门', new Set(records.map(person => person.department).filter(Boolean)).size, '按部门统一管理'],
      managesAccounts()
        ? ['brief', '已开通登录', opened, '成员与登录账号一起维护']
        : ['brief', '职位类型', new Set(records.map(person => titleParts(person)[0])).size, '当前职位分布'],
    ]
    const departmentButton = (name, label, count) =>
      `<button type="button" class="people-group ${departmentTone(name)}" aria-pressed="${department === name}" data-action="people-filter" data-group="${esc(name)}">${name ? '<span class="people-dot"></span>' : icon('users')}<span>${esc(label)}</span><span class="people-count">${count}</span></button>`
    const accountCells = person => {
      if (!managesAccounts()) return ''
      const account = accountOf(person.id)
      return `<td>${account ? esc(account.username) : '<span class="people-muted">未开通</span>'}</td>
        <td>${account ? (account.role === 'admin' ? '管理员' : '成员') : '—'}</td>
        <td>${account ? (account.active ? '可登录' : '已停用') : '—'}</td>`
    }
    const rows = filtered.map(person => {
      const [title, english] = titleParts(person)
      const group = groupOf(person)
      return `<tr class="${departmentTone(group)}">
        <td><div class="people-name"><span class="people-avatar" aria-hidden="true">${esc([...person.name][0] || '')}</span><strong>${esc(person.name)}</strong></div></td>
        <td><span class="people-job">${esc(title)}</span>${english ? `<span class="people-english">${esc(english)}</span>` : ''}</td>
        <td><span class="people-department"><span class="people-dot"></span>${esc(group)}</span></td>
        ${accountCells(person)}
        <td><div class="people-actions">
          <button type="button" class="people-icon-button" title="编辑" aria-label="编辑 ${esc(person.name)}" data-action="people-open" data-id="${esc(person.id)}">${icon('edit')}</button>
          <button type="button" class="people-icon-button people-delete" title="删除" aria-label="删除 ${esc(person.name)}" data-action="people-delete" data-id="${esc(person.id)}">${icon('trash')}</button>
        </div></td>
      </tr>`
    }).join('')
    const columns = managesAccounts() ? 7 : 4
    return `<section class="people-page${managesAccounts() ? ' people-page-accounts' : ''}">
      <header class="people-header">
        <div><div class="people-eyebrow">PEOPLE &amp; ORGANIZATION</div><h1>人员管理</h1><p>${managesAccounts() ? '统一维护团队成员、职位、部门和登录账号。' : '统一维护团队成员、职位和部门信息。'}</p></div>
        <button type="button" class="people-primary" data-action="people-open">${icon('plus')}新增人员</button>
      </header>
      <div class="people-stats">${stats.map(([symbol, label, count, detail]) => `
        <div class="people-stat"><div class="people-stat-icon">${icon(symbol)}</div><div><div class="people-stat-label">${label}</div><strong>${count}</strong><div class="people-stat-detail">${detail}</div></div></div>`).join('')}</div>
      <section class="people-directory" aria-labelledby="peopleListTitle">
        <div class="people-filters">
          <div><h2 id="peopleListTitle">团队成员</h2><p>${esc(department || '全部部门')} · ${filtered.length} 位成员</p></div>
          <label class="people-search">${icon('search')}<input type="text" role="searchbox" id="peopleSearch" value="${esc(search)}" placeholder="${managesAccounts() ? '搜索姓名、账号、职位或部门' : '搜索姓名、职位或部门'}" aria-label="搜索人员"></label>
        </div>
        <nav class="people-tabs" aria-label="部门筛选">
          ${departmentButton('', '全部成员', records.length)}
          ${departments.map(group => departmentButton(group, group, records.filter(person => groupOf(person) === group).length)).join('')}
        </nav>
        <div class="people-table-scroll"><table class="people-table"><thead><tr><th scope="col">姓名</th><th scope="col">职位</th><th scope="col">所属部门</th>${managesAccounts() ? '<th scope="col">登录账号</th><th scope="col">角色</th><th scope="col">状态</th>' : ''}<th scope="col">管理</th></tr></thead>
          <tbody>${rows || `<tr><td class="people-empty" colspan="${columns}">没有符合条件的成员</td></tr>`}</tbody>
        </table></div>
        <footer class="people-result">显示 ${filtered.length} / ${records.length} 位成员</footer>
      </section>
    </section>`
  }

  function suggestedUsername(name) {
    return defaultUsername(name, new Set(accounts.map(account => account.username)))
  }

  function accountFields(person) {
    if (!managesAccounts()) return ''
    const account = person ? accountOf(person.id) : null
    const username = account?.username || (person ? suggestedUsername(person.name) : '')
    return `<div class="people-account-fields">
      <label class="field">登录账号<input id="peopleUsername" type="text" maxlength="32" ${account ? 'readonly' : ''} placeholder="默认为姓名" value="${esc(username)}" data-default="${esc(account ? '' : username)}"></label>
      <label class="field">${account ? '新密码（留空则不修改）' : '登录密码'}<input id="peoplePassword" type="password" maxlength="72" autocomplete="new-password" placeholder="${account ? '至少 6 位' : '默认 123456'}" value="${account ? '' : defaultPassword}"></label>
      <label class="field">角色
        <select id="peopleRole">
          <option value="member" ${account?.role !== 'admin' ? 'selected' : ''}>成员</option>
          <option value="admin" ${account?.role === 'admin' ? 'selected' : ''}>管理员</option>
        </select>
      </label>
      ${account?.active ? `<div><button class="people-secondary" type="button" data-action="people-reset-code" data-id="${esc(account.id)}">生成密码重置码</button><output style="display:block;overflow-wrap:anywhere;user-select:text"></output></div>` : ''}
      <label class="people-check"><input id="peopleActive" type="checkbox" ${account?.active === false ? '' : 'checked'}>允许登录</label>
    </div>`
  }

  function modal() {
    if (!editor) return ''
    const person = get(editor.id)
    const deleting = editor.mode === 'delete'
    const [title, english] = person ? titleParts(person) : ['', '']
    return `<div class="dialog-back people-dialog-back" data-action="people-close"><section class="dialog people-dialog" role="dialog" aria-modal="true" aria-labelledby="peopleDialogTitle" data-action="stop">
      <div class="people-modal-head">
        <div>${deleting ? '' : '<div class="people-eyebrow">MEMBER PROFILE</div>'}
          <h2 id="peopleDialogTitle">${deleting ? '删除人员' : person ? '编辑人员' : '新增人员'}</h2>
          <p>${deleting ? '该成员将从项目及任务负责人中移除，登录账号也会一并删除。总 TIMELINE 保留原负责人姓名。' : managesAccounts() ? '成员资料和登录账号在这里一起维护' : '维护成员基础资料'}</p>
        </div>
        <button type="button" class="people-icon-button" data-action="people-close" aria-label="关闭">${icon('close')}</button>
      </div>
      ${deleting ? `<div class="people-modal-body">确定删除「${esc(person.name)}」？</div>
        <div class="people-modal-footer"><button type="button" id="peopleCancelDelete" class="people-secondary" data-action="people-close">取消</button><button type="button" class="people-primary people-confirm-delete" data-action="people-confirm-delete">确认删除</button></div>`
      : `<form id="peopleForm">
        <div class="people-modal-body">
          <label class="field">姓名<input id="peopleName" type="text" required maxlength="80" placeholder="请输入姓名" value="${esc(person?.name || '')}"></label>
          <label class="field">职位（中文）<input id="peopleTitle" type="text" required maxlength="200" placeholder="例如：视频剪辑师" value="${esc(title)}"></label>
          <label class="field">职位（英文，可选）<input id="peopleEnglish" type="text" maxlength="160" placeholder="例如：Video Editor" value="${esc(english)}"></label>
          <label class="field">所属部门<input id="peopleGroup" type="text" maxlength="100" list="peopleGroups" placeholder="选择或输入部门" value="${esc(person?.department || '')}"></label>
          <label class="field">企业微信 UserID（选填）<input id="peopleWecom" maxlength="64" placeholder="用于群内 @ 提醒，请填写成员账号" value="${esc(person?.wecomId || '')}"></label>
          <datalist id="peopleGroups">${groups().filter(group => group !== '未分组').map(group => option(group, group)).join('')}</datalist>
          ${accountFields(person)}
        </div>
        <div class="people-modal-footer"><button type="button" class="people-secondary" data-action="people-close">取消</button><button type="submit" class="people-primary">保存人员</button></div>
      </form>`}
    </section></div>`
  }

  function updatePage(focus) {
    const scrollLeft = $('.people-tabs')?.scrollLeft || 0
    refresh(page())
    nextTick(() => {
      const tabs = $('.people-tabs')
      if (tabs) tabs.scrollLeft = scrollLeft
      focus?.(tabs)
    })
  }

  function closeEditor(restoreFocus = true) {
    editor = null
    renderOverlay()
    if (restoreFocus) nextTick(() => trigger?.focus())
  }

  function readAccountForm(existingAccount, name) {
    if (!managesAccounts()) return null
    let username = $('#peopleUsername')?.value.trim() || ''
    let password = $('#peoplePassword')?.value || ''
    const role = $('#peopleRole')?.value === 'admin' ? 'admin' : 'member'
    const active = $('#peopleActive')?.checked !== false
    if (!existingAccount) {
      if (!username) username = suggestedUsername(name)
      if (!password) password = defaultPassword
    }
    if (!usernamePattern.test(username)) return { error: '账号需为 2 到 32 位字母、数字、下划线或中文' }
    if ((!existingAccount && password.length < 6) || (password && password.length < 6)) return { error: '密码至少 6 位' }
    if (password.length > 72) return { error: '密码不能超过 72 位' }
    return { username, password, role, active }
  }

  async function saveAccount(person, form, existingAccount) {
    if (!form || form.skip) return
    if (existingAccount) {
      const changes = { displayName: person.name, role: form.role, active: form.active }
      if (form.password) changes.password = form.password
      const data = await updateAccount(existingAccount.id, changes)
      accounts = accounts.map(item => item.id === existingAccount.id ? data.account : item)
      return
    }
    const data = await createAccount({
      username: form.username,
      password: form.password,
      displayName: person.name,
      personId: person.id,
      role: form.role,
    })
    if (!form.active) {
      const updated = await updateAccount(data.account.id, { active: false })
      accounts = [...accounts, updated.account]
      return
    }
    accounts = [...accounts, data.account]
  }

  function action(name, element) {
    if (name === 'people-reset-code') {
      element.disabled = true
      const output = element.nextElementSibling
      output.textContent = ''
      issueReset(element.dataset.id).then(({code}) => {
        output.textContent = code + '（15 分钟内有效，核实身份后请私发本人）'
      }).catch(err => toast(err.message)).finally(() => { element.disabled = false })
    } else if (name === 'people-filter') {
      department = element.dataset.group || ''
      updatePage(tabs => tabs?.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true}))
    } else if (name === 'people-open' || name === 'people-delete') {
      const id = element.dataset.id || ''
      if (id && !get(id)) return
      const deleting = name === 'people-delete'
      if (deleting && managesAccounts() && accountOf(id)?.id === session()?.id) {
        toast('不能删除当前登录的成员')
        return
      }
      trigger = element
      editor = { id, mode: deleting ? 'delete' : 'edit' }
      renderOverlay()
      nextTick(() => $(deleting ? '#peopleCancelDelete' : '#peopleName')?.focus())
    } else if (name === 'people-close') {
      closeEditor()
    } else if (name === 'people-confirm-delete') {
      confirmDelete()
    }
  }

  async function confirmDelete() {
    const person = get(editor?.id)
    if (!person) return
    const account = accountOf(person.id)
    if (managesAccounts() && account?.id === session()?.id) {
      toast('不能删除当前登录的成员')
      return
    }
    unassign(person)
    records = records.filter(item => item.id !== person.id)
    if (department && !groups().includes(department)) department = ''
    closeEditor(false)
    saveState()
    try {
      await flush()
      if (account) {
        await deleteAccount(account.id)
        accounts = accounts.filter(item => item.id !== account.id)
      }
      render()
      nextTick(() => $('.people-header button')?.focus())
      toast('人员已删除')
    } catch (error) {
      render()
      toast(error.message || '人员已删除，但登录账号处理失败')
    }
  }

  async function submit(event) {
    if (event.target.id !== 'peopleForm' || !editor) return
    event.preventDefault()
    const person = {
      id: editor.id || uid(),
      name: $('#peopleName').value.trim(),
      title: $('#peopleTitle').value.trim(),
      titleEnglish: $('#peopleEnglish').value.trim(),
      department: $('#peopleGroup').value.trim(),
      wecomId: $('#peopleWecom').value.trim(),
    }
    if (!person.name || !person.title) {
      toast('请填写姓名和职位')
      return
    }
    if (person.wecomId && !/^[a-zA-Z0-9_.@-]{1,64}$/.test(person.wecomId) || person.wecomId.toLowerCase() === '@all') {
      toast('请填写有效的企业微信成员账号')
      return
    }
    if (person.wecomId && records.some(p => p.id !== person.id && p.wecomId?.toLowerCase() === person.wecomId.toLowerCase())) {
      toast('这个企业微信账号已绑定其他成员')
      return
    }
    const existing = get(person.id)
    const existingAccount = accountOf(person.id)
    const accountForm = readAccountForm(existingAccount, person.name)
    if (accountForm?.error) {
      toast(accountForm.error)
      return
    }
    if (existing) {
      const [title, english] = titleParts(existing)
      if (existing.titleEnglish === undefined && person.title === title && person.titleEnglish === english) {
        person.title = existing.title
        delete person.titleEnglish
      }
      Object.assign(existing, person)
    } else records.push(person)
    if (department && !groups().includes(department)) department = ''
    saveState()
    try {
      await flush()
      await saveAccount(person, accountForm, existingAccount)
      if (existingAccount && existingAccount.id === session()?.id) await refreshSession?.()
      closeEditor(false)
      render()
      nextTick(() => {
        const buttons = [...document.querySelectorAll('.people-table [data-action="people-open"]')]
        const target = existing && buttons.find(button => button.dataset.id === person.id)
        const focusTarget = target || $('.people-header button')
        focusTarget?.focus({ preventScroll: true })
      })
      toast('人员资料已更新')
    } catch (error) {
      renderOverlay()
      toast(error.message || '登录账号保存失败')
    }
  }

  function input(event) {
    if (event.target.id === 'peopleName') {
      const username = $('#peopleUsername')
      if (!username || username.readOnly) return
      const current = username.value.trim()
      const previous = username.dataset.default || ''
      if (current && current !== previous) return
      const name = event.target.value.trim()
      const next = name ? suggestedUsername(name) : ''
      username.value = next
      username.dataset.default = next
      return
    }
    if (event.target.id !== 'peopleSearch' || event.isComposing) return
    search = event.target.value
    const { selectionStart, selectionEnd } = event.target
    updatePage(() => {
      const field = $('#peopleSearch')
      field?.focus({preventScroll:true})
      field?.setSelectionRange(selectionStart, selectionEnd)
    })
  }

  function keydown(event) {
    if (!editor) return
    if (event.key === 'Escape') {
      event.preventDefault()
      closeEditor()
    } else if (event.key === 'Tab') {
      const controls = [...$('.people-dialog').querySelectorAll('button, input, select')]
      const first = controls[0], last = controls.at(-1)
      if (event.shiftKey && event.target === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && event.target === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  return {
    page, modal, action, input, submit, keydown, get, ownerOptions, refreshAccounts,
    all:()=>records,
    add:person=>{ if(!get(person.id)) records.push(person) },
    load:items=>{records=items||[]},
    accounts:()=>accounts,
  }
}
