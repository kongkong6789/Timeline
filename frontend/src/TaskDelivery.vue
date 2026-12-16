<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  projects: { type: Array, required: true },
  scope: { type: String, required: true },
})
const query = ref('')
const role = ref('')
const stage = ref('')
watch(() => props.scope, () => { stage.value = '' })

const project = computed(() => props.scope === 'all' ? null : props.projects[0])
const phases = computed(() => {
  const result = new Map()
  for (const { tasks } of props.projects) {
    for (const task of tasks) {
      const phase = task.phase
      const previous = result.get(phase.key)
      result.set(phase.key, { ...phase, count: (previous?.count || 0) + 1 })
    }
  }
  return [...result.values()]
})
watch(phases, phases => {
  if (stage.value && !phases.some(phase => phase.key === stage.value)) stage.value = ''
})
const roles = computed(() => [...new Map(props.projects.flatMap(
  project => project.tasks.map(task => [task.role.id, task.role.name]),
)).entries()])
watch(roles, roles => {
  if (role.value && !roles.some(([id]) => id === role.value)) role.value = ''
})
const allTasks = computed(() => props.projects.flatMap(project => project.tasks))
const stats = computed(() => [
  ['任务总数', allTasks.value.length, '项'],
  ['计划投入', allTasks.value.reduce((sum, task) => sum + task.personDays, 0).toFixed(1), '人天'],
  ['交付物', allTasks.value.reduce((sum, task) => sum + task.deliverables.length, 0), '项'],
])
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return props.projects.map(project => ({
    ...project,
    tasks: project.tasks.filter(task =>
      (!stage.value || stage.value === task.phase.key) &&
      (!role.value || role.value === task.role.id) &&
      (!needle || [project.name, task.name, task.role.name, ...task.deliverables].some(value => value.toLowerCase().includes(needle))),
    ),
  })).filter(project => project.tasks.length)
})
const count = computed(() => filtered.value.reduce((sum, project) => sum + project.tasks.length, 0))

function reset() {
  query.value = ''
  role.value = ''
  stage.value = ''
}
const shortDate = date => date ? date.slice(5).replace('-', '/') : '—'
function years(task) {
  const start = task.start?.slice(0, 4)
  const end = task.end?.slice(0, 4)
  return start === end ? start : [start, end].filter(Boolean).join(' / ')
}

defineExpose({ exportRows: () => filtered.value.flatMap(project => project.tasks.map(task => [
  project.name, task.name, task.phase.name, task.role.name, task.start, task.end,
  task.duration, task.headcount, task.personDays, task.dependencies.join('；'), task.deliverables.join('\n'),
])) })
</script>

<template>
  <div class="delivery-page">
    <header class="delivery-heading">
      <div>
        <div class="eyebrow">PROJECT DELIVERY / 项目执行</div>
        <h1>任务与交付物</h1>
        <p>制作排期、交付节点与任务依赖</p>
      </div>
      <button class="btn delivery-add no-print" type="button" data-action="add-delivery-task" :disabled="!projects.length">＋ 添加任务</button>
    </header>

    <section class="delivery-summary" aria-label="项目概况">
      <div class="delivery-project">
        <span class="delivery-project-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7V5h6l2 2h10v12H3z"/></svg></span>
        <div>
          <div class="delivery-kicker">{{ project ? '当前项目' : '项目范围' }}</div>
          <h2>{{ project?.name || '全部项目' }}</h2>
          <p>{{ project ? [project.client, project.type, project.id].filter(Boolean).join(' · ') : projects.length + ' 个项目 · 跨项目任务清单' }}</p>
        </div>
      </div>
      <div class="delivery-metrics">
        <div v-for="[label, value, unit] in stats" :key="label" class="delivery-metric">
          <span>{{ label }}</span><strong>{{ value }}</strong><small>{{ unit }}</small>
        </div>
      </div>
    </section>

    <section class="delivery-panel" aria-labelledby="delivery-list-title">
      <header class="delivery-list-head">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>
        <h2 id="delivery-list-title">任务清单</h2><span>{{ allTasks.length }}</span>
      </header>
      <div class="delivery-controls no-print">
        <label class="delivery-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
          <input v-model="query" type="text" role="searchbox" placeholder="搜索任务、交付物或职能" aria-label="搜索任务、交付物或职能">
        </label>
        <select v-model="role" aria-label="筛选责任职能">
          <option value="">全部职能</option><option v-for="[id, name] in roles" :key="id" :value="id">{{ name }}</option>
        </select>
        <button class="btn-line" type="button" @click="reset">重置</button>
        <span class="delivery-matches" role="status">{{ count }} 项匹配结果</span>
      </div>
      <nav class="delivery-tabs no-print" aria-label="按制作阶段筛选">
        <button type="button" :aria-pressed="stage === ''" @click="stage = ''">全部任务 <small>{{ allTasks.length }}</small></button>
        <button v-for="phase in phases" :key="phase.key" type="button" :aria-pressed="stage === phase.key" @click="stage = phase.key">
          <i class="delivery-dot" :style="{ '--delivery-dot': phase.color }" aria-hidden="true"></i>{{ phase.name }} <small>{{ phase.count }}</small>
        </button>
      </nav>

      <div class="delivery-table-wrap">
        <table class="delivery-table">
          <colgroup><col class="delivery-task-col"><col class="delivery-stage-col"><col class="delivery-role-col"><col class="delivery-date-col"><col class="delivery-number-col"><col class="delivery-number-col"><col class="delivery-number-col"><col class="delivery-deps-col"><col class="delivery-edit-col"></colgroup>
          <thead><tr>
            <th scope="col">任务名称 / 交付物</th><th scope="col">制作阶段</th><th scope="col">责任职能</th><th scope="col">计划日期</th>
            <th scope="col" class="delivery-num">工期</th><th scope="col" class="delivery-num">人数</th><th scope="col" class="delivery-num">人天</th>
            <th scope="col">前置任务</th><th scope="col" class="delivery-edit-col">操作</th>
          </tr></thead>
          <tbody v-for="group in filtered" :key="group.id">
            <tr v-if="scope === 'all'" class="delivery-group"><th scope="rowgroup" colspan="9">
              <i class="delivery-dot" :style="{ '--delivery-dot': group.color }" aria-hidden="true"></i>{{ group.name }} <small>{{ group.tasks.length }} 项</small>
            </th></tr>
            <tr v-for="task in group.tasks" :key="task.id" class="delivery-task-row">
              <td>
                <div class="delivery-task">
                  <span class="delivery-seq">{{ String(task.order).padStart(2, '0') }}</span>
                  <div class="delivery-task-copy">
                    <div class="delivery-task-heading">
                      <button class="delivery-task-title" type="button" data-action="open-task" :data-project="group.id" :data-id="task.id">{{ task.name }}</button>
                      <span class="delivery-task-state" :class="{ complete: task.status === '已完成' }">{{ task.status }}</span>
                    </div>
                    <div v-if="task.deliverables.length" class="delivery-items">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></svg><span>{{ task.deliverables.join(' · ') }}</span>
                    </div>
                  </div>
                </div>
              </td>
              <td><span class="delivery-phase" :style="{ color: task.phase.textColor, backgroundColor: task.phase.color + '18' }">
                <i class="delivery-dot" :style="{ '--delivery-dot': task.phase.color }" aria-hidden="true"></i>{{ task.phase.name }}
              </span></td>
              <td>{{ task.role.name }} <span v-if="task.role.external" class="delivery-external">外部</span></td>
              <td><div class="delivery-dates">{{ shortDate(task.start) }} <span>–</span> {{ shortDate(task.end) }}</div><small class="delivery-year">{{ years(task) }}</small></td>
              <td class="delivery-num">{{ task.duration }} 天</td><td class="delivery-num">{{ task.headcount }}</td>
              <td class="delivery-num delivery-effort">{{ task.personDays.toFixed(1) }}</td>
              <td class="delivery-deps">{{ task.dependencies.join('；') || '—' }}</td>
              <td class="delivery-edit-col"><button class="delivery-edit" type="button" data-action="open-task" :data-project="group.id" :data-id="task.id" :aria-label="'编辑 ' + task.name" title="编辑任务">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5H5v14h14v-7m-9 2 1-4 7-7 3 3-7 7z"/></svg>
              </button></td>
            </tr>
          </tbody>
          <tbody v-if="!count"><tr><td colspan="9" class="delivery-empty">没有符合条件的任务</td></tr></tbody>
        </table>
      </div>
      <footer class="delivery-foot">
        <span>显示 {{ count }} / {{ allTasks.length }} 项任务</span><span>工期按工作日计算 · 外部审核不计内部人天</span>
      </footer>
    </section>
  </div>
</template>
