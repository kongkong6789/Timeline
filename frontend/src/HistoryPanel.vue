<script setup>
import { computed, ref, watch } from 'vue'
import { listHistory, getHistory, restoreHistory } from './history.js'

const props = defineProps({
  projects: { type: Array, default: () => [] },          // [{id,name, kind:'project'}]
  totals: { type: Array, default: () => [] },            // [{id,name, kind:'total'}]
  activeKind: { type: String, default: 'project' },
  activeId: { type: String, default: '' },
  people: { type: Array, default: () => [] },            // 人员名单（负责人的 id → 姓名）
})
const emit = defineEmits(['select', 'restored'])
const loading = ref(false)
const error = ref('')
const entries = ref([])
const total = ref(0)
const detail = ref(null)        // 当前展开的版本详情
const detailLoading = ref(false)
const restoring = ref(false)
const showSnapshot = ref(false) // 详情里切换「差异 / 当时的快照」

const options = computed(() => [
  ...props.projects.map(p => ({ value: `project:${p.id}`, label: `项目 · ${p.name}` })),
  ...props.totals.map(t => ({ value: `total:${t.id}`, label: `总TIMELINE · ${t.name}` })),
])
const currentValue = computed(() => `${props.activeKind}:${props.activeId}`)

async function load() {
  if (!props.activeId) { entries.value = []; total.value = 0; return }
  loading.value = true
  error.value = ''
  detail.value = null
  try {
    const data = await listHistory({ type: props.activeKind, id: props.activeId })
    entries.value = data.entries || []
    total.value = data.total || 0
  } catch (e) {
    error.value = e.message
    entries.value = []
  } finally {
    loading.value = false
  }
}
watch(() => [props.activeKind, props.activeId], load, { immediate: true })

function fmtTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
function actionLabel(action) {
  return { 新增: '新增', 删除: '删除', 还原: '还原', 编辑: '编辑' }[action] || action
}
function onSelect(event) {
  const [kind, ...rest] = String(event.target.value || '').split(':')
  emit('select', { kind, id: rest.join(':') })
}
async function openDetail(entry) {
  if (detail.value?.id === entry.id) { detail.value = null; return }
  showSnapshot.value = false
  detailLoading.value = true
  error.value = ''
  try {
    detail.value = await getHistory(entry.id)
  } catch (e) {
    error.value = e.message
  } finally {
    detailLoading.value = false
  }
}
async function restore(entry) {
  if (!window.confirm('确定把「' + (entry.name || '该项目') + '」还原到 ' + fmtTime(entry.createdAt) + ' 的版本吗？\n当前内容会被覆盖，还原本身也会记一条历史，可再还原回来。')) return
  restoring.value = true
  error.value = ''
  try {
    await restoreHistory(entry.id)
    emit('restored')
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    restoring.value = false
  }
}
function summarizeSnapshot(snapshot) {
  if (!snapshot) return []
  const tasks = snapshot.tasks || []
  return [
    ['项目', snapshot.name || '—'],
    ['客户 / 品牌', snapshot.client || snapshot.brand || '—'],
    ['起止', (snapshot.startDate || snapshot.start_date || '—') + ' → ' + (snapshot.deadline || snapshot.endDate || snapshot.end_date || '—')],
    ['任务 / 事项', `${tasks.length} 条`],
  ]
}
// 还原到「这一条」= 回到这次修改之前的版本；对比当前看差异
function changedTasks(snapshot, current) {
  if (!snapshot || !current) return []
  const before = new Map((snapshot.tasks || []).map(t => [t.id, t]))
  const after = new Map((current.tasks || []).map(t => [t.id, t]))
  const lines = []
  for (const [id, t] of after) {
    const old = before.get(id)
    if (!old) { lines.push(`新增：${t.name || t.subcategory || id}`); continue }
    if (JSON.stringify(old) === JSON.stringify(t)) continue
    const diffs = []
    for (const [key, label] of [['name', '名称'], ['start', '开始'], ['end', '结束'], ['duration', '工期'], ['ownerIds', '负责人'], ['status', '状态'], ['note', '说明']]) {
      if (JSON.stringify(old[key] ?? null) !== JSON.stringify(t[key] ?? null)) {
        const fmt = v => Array.isArray(v) ? v.map(id => peopleName(id)).join('、') : (v ?? '—')
        diffs.push(`${label} ${fmt(old[key])} → ${fmt(t[key])}`)
      }
    }
    if (diffs.length) lines.push(`${t.name || t.subcategory || id}：${diffs.join('；')}`)
  }
  for (const [id, t] of before) if (!after.has(id)) lines.push(`删除：${t.name || t.subcategory || id}`)
  return lines
}
function peopleName(id) {
  const person = (props.people || []).find(p => p.id === id)
  return person?.name || id
}
function taskPreview(snapshot) {
  if (!snapshot?.tasks?.length) return []
  return snapshot.tasks.slice(0, 12).map(t => {
    const name = t.name || t.subcategory || t.id
    const range = t.start || t.end ? `${t.start || ''} → ${t.end || ''}` : (t.publish || t.deadline || '')
    const owner = t.owner || (props.people || []).find(p => p.id === t.ownerId)?.name || ''
    const status = t.status || ''
    return [name, range, status, owner].filter(Boolean).join(' · ')
  })
}
</script>

<template>
  <div class="history-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">HISTORY</div>
        <h1>历史版本</h1>
        <p class="lede">每一次保存都会留下一条记录，可查看当时的项目快照，也可以还原到任意版本。</p>
      </div>
    </div>

    <section class="panel history-toolbar">
      <label class="history-select">
        <span>查看对象</span>
        <select :value="currentValue" aria-label="选择项目或总TIMELINE" @change="onSelect">
          <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
      <div class="history-count" v-if="!loading">{{ total }} 个版本</div>
    </section>

    <p v-if="error" class="history-error" role="alert">{{ error }}</p>
    <p v-if="loading" class="history-empty">正在加载历史…</p>
    <p v-else-if="!entries.length" class="history-empty">还没有历史记录。项目第一次被保存后，这里会出现版本。</p>

    <ol v-else class="history-list">
      <li v-for="entry in entries" :key="entry.id" class="history-item" :class="{ open: detail?.id === entry.id }">
        <div class="history-row">
          <button type="button" class="history-main" @click="openDetail(entry)">
            <span class="history-time">{{ fmtTime(entry.createdAt) }}</span>
            <span class="history-action" :class="'act-' + entry.action">{{ actionLabel(entry.action) }}</span>
            <span class="history-summary">{{ entry.summary || '更新' }}</span>
            <span v-if="entry.changes > 1" class="history-badge">合并 {{ entry.changes }} 次</span>
            <span class="history-actor">{{ entry.actor || '—' }}</span>
          </button>
          <div class="history-ops">
            <button type="button" class="btn-line" @click="openDetail(entry)">{{ detail?.id === entry.id ? '收起' : '看差异' }}</button>
            <button type="button" class="btn" :disabled="restoring || entry.deleted" @click="restore(entry)">还原</button>
          </div>
        </div>
        <div v-if="detail?.id === entry.id" class="history-detail">
          <p v-if="detailLoading" class="history-empty">读取快照…</p>
          <template v-else>
            <div class="history-detail-tabs">
              <button type="button" :class="{ active: !showSnapshot }" @click="showSnapshot = false">与当前版本的差异</button>
              <button type="button" :class="{ active: showSnapshot }" @click="showSnapshot = true">该版本快照</button>
            </div>
            <p class="history-hint">还原 = 回到这次修改之前的版本（{{ detail.action === '还原' ? '即取消这次还原' : '修改前的内容' }}）。</p>
            <template v-if="!showSnapshot">
              <ul class="history-tasks history-diff">
                <li v-for="line in changedTasks(detail.snapshot, detail.currentSnapshot)" :key="line">{{ line }}</li>
                <li v-if="!changedTasks(detail.snapshot, detail.currentSnapshot).length" class="history-more">该版本与当前内容一致。</li>
              </ul>
            </template>
            <template v-else>
              <div class="history-meta">
                <span v-for="[label, value] in summarizeSnapshot(detail.snapshot)" :key="label"><b>{{ label }}</b>{{ value }}</span>
              </div>
              <ul class="history-tasks">
                <li v-for="line in taskPreview(detail.snapshot)" :key="line">{{ line }}</li>
                <li v-if="(detail.snapshot?.tasks || []).length > 12" class="history-more">… 其余 {{ detail.snapshot.tasks.length - 12 }} 条</li>
              </ul>
            </template>
          </template>
        </div>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.history-page { padding: 19px 22px 34px; }
.history-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.history-select { display: flex; align-items: center; gap: 10px; font-size: 12px; color: #4a5b6b; }
.history-select select { min-width: 320px; height: 38px; border: 1px solid var(--line, #dce4e9); border-radius: 9px; padding: 0 10px; font-size: 13px; background: #fff; }
.history-count { font-size: 12px; color: #7b8b99; }
.history-error { color: #b42318; font-size: 12px; }
.history-empty { color: #7b8b99; font-size: 12px; padding: 14px 2px; }
.history-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.history-item { background: #fff; border: 1px solid #e2eaef; border-radius: 12px; overflow: hidden; }
.history-item.open { border-color: #9fc4c1; }
.history-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; }
.history-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; border: 0; background: transparent; text-align: left; cursor: pointer; padding: 4px 0; }
.history-time { font-size: 12px; color: #66788a; font-variant-numeric: tabular-nums; white-space: nowrap; }
.history-action { font-size: 11px; padding: 2px 7px; border-radius: 6px; background: #eef3f7; color: #48606f; white-space: nowrap; }
.history-action.act-新增 { background: #e6f6ee; color: #0a7a4b; }
.history-action.act-删除 { background: #fdeeee; color: #b42318; }
.history-action.act-还原 { background: #fff4e0; color: #9a5b00; }
.history-summary { flex: 1; min-width: 0; font-size: 13px; color: #223143; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-badge { font-size: 11px; color: #0a7a72; background: #e8f5f3; border-radius: 6px; padding: 2px 6px; white-space: nowrap; }
.history-actor { font-size: 12px; color: #7b8b99; white-space: nowrap; }
.history-ops { display: flex; gap: 6px; }
.history-ops .btn, .history-ops .btn-line { min-height: 30px; padding: 4px 10px; font-size: 12px; }
.history-detail { border-top: 1px solid #edf2f5; padding: 10px 14px 14px; background: #fafcfd; }
.history-meta { display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 12px; color: #33465a; margin-bottom: 8px; }
.history-meta b { color: #7b8b99; font-weight: 500; margin-right: 6px; }
.history-tasks { margin: 0; padding-left: 18px; font-size: 12px; color: #46586a; line-height: 1.9; }
.history-more { color: #8b9aa7; list-style: none; margin-left: -18px; }
.history-detail-tabs { display: flex; gap: 6px; margin-bottom: 6px; }
.history-detail-tabs button { border: 1px solid #dbe4ea; background: #fff; border-radius: 7px; font-size: 12px; padding: 4px 10px; color: #4a5b6b; cursor: pointer; }
.history-detail-tabs button.active { background: #e8f5f3; border-color: #9fc4c1; color: #0a7a72; font-weight: 600; }
.history-hint { margin: 0 0 6px; font-size: 11px; color: #8b9aa7; }
.history-diff li { color: #33465a; }
</style>
