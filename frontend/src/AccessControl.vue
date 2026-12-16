<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  configuration: Object,
  defaults: Object,
  modules: { type: Array, required: true },
  actions: { type: Array, required: true },
  saving: Boolean,
})
const emit = defineEmits(['save'])
const clone = value => JSON.parse(JSON.stringify(value))
const draft = ref(null)
watch(() => props.configuration, configuration => {
  if (configuration && !draft.value) draft.value = clone(configuration)
}, { immediate: true })
const activeId = ref('admin')
const query = ref('')
const filter = ref('')
const dialog = ref(null)
const memberForm = ref(null)
const member = ref({ name: '', department: '', roleId: '' })

const roles = computed(() => draft.value?.roles ?? [])
const users = computed(() => draft.value?.users ?? [])
const active = computed(() => roles.value.find(role => role.id === activeId.value) ?? roles.value[0])
const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== JSON.stringify(props.configuration))
const counts = computed(() => {
  const totals = new Map()
  for (const user of users.value) totals.set(user.roleId, (totals.get(user.roleId) ?? 0) + 1)
  return totals
})
const metrics = computed(() => [
  ['系统角色', roles.value.length, '♧'], ['成员账号', users.value.length, '♙'],
  ['功能模块', props.modules.length, '▦'], ['权限操作', props.actions.length, '◇'],
])
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return users.value.filter(user => (!filter.value || user.roleId === filter.value) &&
    [user.name, user.id, user.department].some(value => value.toLowerCase().includes(needle)))
})
const allowed = (moduleId, actionId) => active.value?.permissions[moduleId]?.includes(actionId) ?? false
const columns = computed(() => Object.fromEntries(props.actions.map(action => [
  action.id, props.modules.reduce((count, module) => count + Number(allowed(module.id, action.id)), 0),
])))
const total = computed(() => props.modules.length * props.actions.length)
const enabled = computed(() => Object.values(columns.value).reduce((sum, count) => sum + count, 0))
const coverage = computed(() => total.value ? Math.round(enabled.value / total.value * 100) : 0)
const roleTone = id => ['admin', 'project_manager', 'member', 'viewer'].includes(id) ? id : 'custom'
const roleIcon = id => ({ admin: '◇', project_manager: '▱', member: '♙', viewer: '◉' })[id] || '◇'

function setPermission(moduleId, actionId, checked) {
  if (!active.value) return
  const current = active.value.permissions[moduleId] || []
  if (checked === current.includes(actionId)) return
  active.value.permissions[moduleId] = checked ? [...current, actionId] : current.filter(action => action !== actionId)
}
function toggleColumn(actionId, checked) {
  for (const module of props.modules) setPermission(module.id, actionId, checked)
}
function toggleRole() {
  const grant = enabled.value !== total.value
  for (const action of props.actions) toggleColumn(action.id, grant)
}
function restoreDefaults() {
  if (!window.confirm('恢复系统角色的默认权限？已分配的成员角色会保留。')) return
  for (const role of roles.value) {
    const standard = props.defaults.roles.find(entry => entry.id === role.id)
    if (!standard) continue
    for (const module of props.modules) {
      const other = (role.permissions[module.id] ?? []).filter(id => !props.actions.some(action => action.id === id))
      role.permissions[module.id] = [...(standard.permissions[module.id] ?? []), ...other]
    }
  }
}
function openMember() {
  member.value = { name: '', department: '', roleId: roles.value.find(role => role.id === 'member')?.id ?? roles.value[0]?.id }
  memberForm.value?.elements.memberName.setCustomValidity('')
  dialog.value.showModal()
}
function addMember() {
  const name = member.value.name.trim()
  if (!name) {
    const input = memberForm.value.elements.memberName
    input.setCustomValidity('请输入成员名称')
    input.reportValidity()
    return
  }
  let number = 1
  const ids = new Set(users.value.map(user => user.id))
  const memberId = () => 'U-' + String(number).padStart(3, '0')
  while (ids.has(memberId())) number++
  users.value.push({
    id: memberId(), name, department: member.value.department.trim(),
    roleId: member.value.roleId, status: '启用',
  })
  query.value = ''
  filter.value = ''
  dialog.value.close()
}
</script>

<template>
  <div v-if="draft" class="access-page">
    <header class="access-heading">
      <div>
        <div class="eyebrow">ACCESS CONTROL</div>
        <h1>权限管理</h1>
        <p>集中管理系统角色、功能权限和成员角色分配。</p>
      </div>
      <div class="access-actions">
        <span class="access-save-note" :class="{ dirty }" role="status">{{ saving ? '正在保存…' : dirty ? '有未保存修改' : '已保存' }}</span>
        <button class="btn-line" type="button" :disabled="saving" @click="restoreDefaults">↻ 恢复默认</button>
        <button class="btn" type="button" :disabled="saving || !dirty" @click="emit('save', clone(draft))">保存权限设置</button>
      </div>
    </header>

    <div class="access-metrics" aria-label="权限概况">
      <div v-for="[label, number, symbol] in metrics" :key="label" class="access-metric">
        <span class="access-icon" aria-hidden="true">{{ symbol }}</span>
        <div><strong>{{ number }}</strong><small>{{ label }}</small></div>
      </div>
    </div>

    <section class="access-panel" aria-labelledby="access-roles-title">
      <header class="access-panel-head">
        <div class="access-section-title">
          <span class="access-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM9 12l2 2 4-4"/></svg></span>
          <div><h2 id="access-roles-title">角色权限配置</h2><p>选择角色，配置模块和操作权限。</p></div>
        </div>
        <button v-if="active" class="btn-line" type="button" :disabled="saving" @click="toggleRole">{{ enabled === total ? '取消全选' : '全选当前角色' }}</button>
      </header>
      <template v-if="active">
        <div class="access-roles" role="group" aria-label="系统角色">
          <button v-for="role in roles" :key="role.id" type="button" :aria-pressed="active.id === role.id" @click="activeId = role.id">
            <span aria-hidden="true">{{ roleIcon(role.id) }}</span>{{ role.name }}<small>{{ counts.get(role.id) || 0 }}</small>
          </button>
        </div>
        <div class="access-role-detail">
          <div class="access-section-title">
            <span class="access-icon" :data-tone="roleTone(active.id)" aria-hidden="true">{{ roleIcon(active.id) }}</span>
            <div><strong>{{ active.name }}</strong><p>{{ active.description }}</p></div>
          </div>
          <div class="access-coverage">
            <div><span>权限覆盖率</span><strong>{{ coverage }}%</strong></div>
            <progress :max="total || 1" :value="enabled" :aria-label="active.name + '权限覆盖率'"></progress>
          </div>
        </div>
        <div class="access-table-wrap">
          <table class="access-matrix">
            <thead><tr><th scope="col">功能模块</th>
              <th v-for="action in actions" :key="action.id" scope="col">
                <label class="access-column">
                  <input type="checkbox" class="access-check" :aria-label="'批量' + action.name + '权限'"
                    :checked="columns[action.id] === modules.length" :indeterminate.prop="columns[action.id] > 0 && columns[action.id] < modules.length"
                    :disabled="saving" @change="toggleColumn(action.id, $event.target.checked)">
                  {{ action.name }}
                </label>
              </th>
            </tr></thead>
            <tbody>
              <tr v-for="(module, index) in modules" :key="module.id">
                <th scope="row"><div class="access-section-title">
                  <span class="access-icon" aria-hidden="true">{{ ['▦', '▱', '☷', '⚙', '◇'][index] || '▤' }}</span>
                  <div><strong>{{ module.name }}</strong><small>{{ module.desc }}</small></div>
                </div></th>
                <td v-for="action in actions" :key="action.id">
                  <input type="checkbox" class="access-check" :aria-label="module.name + ' · ' + action.name"
                    :checked="allowed(module.id, action.id)" :disabled="saving" @change="setPermission(module.id, action.id, $event.target.checked)">
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="access-foot"><span>可通过表头复选框批量配置当前角色</span><span>已勾选 {{ enabled }} / {{ total }} 项权限</span></footer>
      </template>
      <p v-else class="access-empty">暂无可配置的系统角色。</p>
    </section>

    <section class="access-panel" aria-labelledby="access-members-title">
      <header class="access-panel-head">
        <div class="access-section-title">
          <span class="access-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></svg></span>
          <div><h2 id="access-members-title">成员与角色分配</h2><p>查看成员、所属部门和当前分配的角色。</p></div>
        </div>
        <div class="access-tools">
          <label class="access-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
            <input v-model="query" type="search" placeholder="搜索成员或部门" aria-label="搜索成员或部门">
          </label>
          <select v-model="filter" aria-label="筛选角色">
            <option value="">全部角色</option>
            <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
          </select>
          <button class="btn" type="button" :disabled="saving || !roles.length" @click="openMember">＋ 添加成员</button>
        </div>
      </header>
      <div class="access-table-wrap">
        <table class="access-members">
          <thead><tr><th scope="col">成员 / 账号</th><th scope="col">所属部门</th><th scope="col">分配角色</th><th scope="col">状态</th></tr></thead>
          <tbody>
            <tr v-for="user in filtered" :key="user.id">
              <th scope="row"><div class="access-section-title">
                <span class="access-icon" :data-tone="roleTone(user.roleId)" aria-hidden="true">{{ [...user.name][0] || '?' }}</span>
                <div><strong>{{ user.name }}</strong><small>{{ user.id }}</small></div>
              </div></th>
              <td>{{ user.department || '未设置' }}</td>
              <td><select v-model="user.roleId" class="access-member-role" :data-tone="roleTone(user.roleId)" :aria-label="user.name + '的角色'" :disabled="saving">
                <option v-if="!roles.some(role => role.id === user.roleId)" :value="user.roleId">角色未配置</option>
                <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
              </select></td>
              <td><span class="access-status" :class="{ off: user.status !== '启用' }">{{ user.status }}</span></td>
            </tr>
            <tr v-if="!filtered.length"><td colspan="4" class="access-empty">暂无符合条件的成员</td></tr>
          </tbody>
        </table>
      </div>
      <footer class="access-foot"><span>显示 {{ filtered.length }} 位成员，共 {{ users.length }} 位</span><span>成员与角色调整一同保存</span></footer>
    </section>

    <p class="access-note">配置保存在工作区数据库。当前工作区使用共享访问。</p>

    <dialog ref="dialog" class="access-dialog" aria-labelledby="access-dialog-title" @click.self="dialog.close()">
      <form ref="memberForm" @submit.prevent="addMember">
        <header class="access-panel-head">
          <div><div class="eyebrow">MEMBER ACCESS</div><h2 id="access-dialog-title">添加成员</h2><p>录入成员信息并分配系统角色。</p></div>
          <button class="btn-line" type="button" aria-label="关闭" @click="dialog.close()">×</button>
        </header>
        <div class="access-form">
          <label class="field">成员名称<input v-model="member.name" name="memberName" type="text" maxlength="80" required autofocus placeholder="输入姓名或账号" @input="$event.target.setCustomValidity('')"></label>
          <label class="field">所属部门<input v-model="member.department" type="text" maxlength="80" placeholder="输入部门名称"></label>
          <label class="field">分配角色<select v-model="member.roleId" required>
            <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
          </select></label>
        </div>
        <footer class="access-actions"><button class="btn-line" type="button" @click="dialog.close()">取消</button><button class="btn" type="submit">确认添加</button></footer>
      </form>
    </dialog>
  </div>
</template>
