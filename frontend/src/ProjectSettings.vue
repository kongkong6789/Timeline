<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { addDays, diff, isWorkday } from './schedule-dates.js'

const props = defineProps({ project: Object, sync: String })
const emit = defineEmits(['save', 'preview', 'create', 'remove'])
const draft = ref(null)
const dialog = ref(null)
const form = ref(null)
const statuses = ['待启动', '进行中', '已完成']
const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const sections = [
  ['settings-general', '基本信息', '维护项目的名称、品牌及执行状态。', '▤'],
  ['settings-schedule', '项目周期', '确定项目起止时间及预计可用工作日。', '▦'],
  ['settings-holidays', '非工作日', '设置项目排期需跳过的日期。', '◷'],
]
const editable = project => ({
  name: project.name,
  client: project.client,
  type: project.type,
  status: project.status,
  confirmed: project.confirmed === true,
  startDate: project.startDate,
  deadline: project.deadline,
  holidays: [...project.holidays],
})
function resetDraft() {
  draft.value = props.project ? editable(props.project) : null
}
watch(() => props.project, resetDraft, { immediate: true })
const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== JSON.stringify(editable(props.project)))
const canSave = computed(() => dirty.value || props.sync.startsWith('保存失败'))
const reversed = computed(() => !!draft.value.startDate && !!draft.value.deadline && draft.value.deadline < draft.value.startDate)
const period = computed(() => {
  const { startDate, deadline, holidays } = draft.value
  if (reversed.value || !startDate || !deadline || ![startDate, deadline].every(inSupportedRange)) return null
  const days = diff(startDate, deadline) + 1
  const weeks = Math.floor(days / 7)
  let workdays = weeks * 5
  for (let offset = weeks * 7; offset < days; offset++) {
    if (isWorkday(addDays(startDate, offset))) workdays++
  }
  const extraDays = new Set(holidays.filter(day => day >= startDate && day <= deadline && isWorkday(day)))
  return { days, workdays: workdays - extraDays.size }
})
function inSupportedRange(day) {
  return day >= '1900-01-01' && day <= '2200-12-31'
}
async function addHoliday() {
  draft.value.holidays.push('')
  await nextTick()
  form.value.querySelector('.settings-holiday:last-child input')?.focus()
}
function save() {
  if (!canSave.value || reversed.value) return
  const name = draft.value.name.trim()
  const nameField = form.value.elements.projectName
  if (!name) {
    nameField.setCustomValidity('请输入项目名称')
    nameField.reportValidity()
    return
  }
  emit('save', props.project.id, {
    ...draft.value,
    name,
    client: draft.value.client.trim(),
    type: draft.value.type.trim(),
    holidays: [...new Set(draft.value.holidays)].sort(),
  })
}
function deleteProject() {
  dialog.value.close()
  emit('remove', props.project.id)
}
defineExpose({ hasChanges: () => dirty.value })
</script>

<template>
  <div class="settings-page">
    <header class="settings-heading">
      <div>
        <div class="eyebrow">PROJECT SETTINGS</div>
        <h1>项目设置</h1>
        <p>管理项目基本资料、交付周期与排期规则。</p>
      </div>
      <button v-if="project" type="button" class="settings-button" @click="emit('preview', project.id)">查看该项目 TIMELINE <span aria-hidden="true">↗</span></button>
      <button v-else type="button" class="settings-button primary" @click="emit('create')">新建项目</button>
    </header>

    <template v-if="draft">
      <section class="settings-panel" aria-labelledby="settings-project-title">
        <div class="settings-project">
          <span class="settings-icon project" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 7V5h6l2 2h10v12H3z"/></svg></span>
          <div class="settings-project-name">
            <h2 id="settings-project-title">{{ project.name }}</h2>
            <p>{{ [project.client, project.type, project.status].filter(Boolean).join(' · ') }}</p>
          </div>
          <p class="settings-scope">仅作用于当前项目</p>
        </div>
        <form ref="form" @submit.prevent="save">
          <section v-for="([id, label, description, symbol], index) in sections" :id="id" :key="id" class="settings-row">
            <div class="settings-section-head">
              <span class="settings-icon" aria-hidden="true">{{ symbol }}</span>
              <div><h2>{{ label }}</h2><p>{{ description }}</p></div>
            </div>
            <div v-if="index === 0" class="settings-grid">
              <label class="field wide">项目名称<input id="settingName" v-model="draft.name" name="projectName" required type="text" placeholder="输入项目名称" @input="$event.target.setCustomValidity('')"></label>
              <label class="field">客户 / 品牌<input id="settingClient" v-model="draft.client" type="text" placeholder="输入客户或品牌"></label>
              <label class="field">项目类型<input id="settingType" v-model="draft.type" type="text" placeholder="输入项目类型"></label>
              <label class="field">
                确认状态
                <select id="settingConfirmed" v-model="draft.confirmed">
                  <option :value="false">未确认项目</option>
                  <option :value="true">确认项目</option>
                </select>
              </label>
              <label class="field">
                <span class="settings-status-label"><i class="settings-status-dot" :class="{ pending: draft.status === '待启动', done: draft.status === '已完成' }" aria-hidden="true"></i>项目状态</span>
                <select id="settingStatus" v-model="draft.status">
                  <option v-if="!statuses.includes(project.status)" :value="project.status">{{ project.status }}</option>
                  <option v-for="status in statuses" :key="status">{{ status }}</option>
                </select>
              </label>
            </div>
            <div v-else-if="index === 1">
              <div class="settings-grid">
                <label class="field">项目启动日<input id="settingStart" v-model="draft.startDate" type="date" required min="1900-01-01" max="2200-12-31"></label>
                <label class="field">目标交付日<input id="settingDeadline" v-model="draft.deadline" type="date" required min="1900-01-01" max="2200-12-31" :aria-invalid="reversed || undefined" :aria-describedby="reversed ? 'settings-date-error' : undefined"></label>
              </div>
              <p v-if="reversed" id="settings-date-error" class="settings-error" role="alert">目标交付日不能早于项目启动日。</p>
              <div class="settings-duration" aria-live="polite">
                <div>计划周期 <strong>{{ period?.days ?? '—' }}</strong> 天</div>
                <div>可排期工作日 <strong>{{ period?.workdays ?? '—' }}</strong> 天</div>
              </div>
            </div>
            <div v-else>
              <div class="settings-label">每周工作安排 <small>周一至周五工作</small></div>
              <div class="settings-week">
                <span v-for="(day, dayIndex) in weekdays" :key="day" :class="{ off: dayIndex >= 5 }">{{ day }}</span>
              </div>
              <div class="settings-label">额外假期 <small>{{ draft.holidays.length }} 项</small></div>
              <div v-if="draft.holidays.length">
                <div v-for="(_, holidayIndex) in draft.holidays" :key="holidayIndex" class="settings-holiday">
                  <span aria-hidden="true">▦</span>
                  <input v-model="draft.holidays[holidayIndex]" type="date" required min="1900-01-01" max="2200-12-31" :aria-label="'假期日期 ' + (holidayIndex + 1)">
                  <button class="settings-remove" type="button" :aria-label="'移除假期 ' + (holidayIndex + 1)" @click="draft.holidays.splice(holidayIndex, 1)">×</button>
                </div>
              </div>
              <p v-else>暂未设置额外假期。</p>
              <button class="settings-add" type="button" @click="addHoliday">＋ 添加假期</button>
              <p class="settings-note">工作日统计包含首尾日期，并扣除周末及额外假期。</p>
            </div>
          </section>
          <div class="settings-footer">
            <span class="settings-save-state" :class="{ dirty }" role="status">{{ dirty ? '有未保存修改' : sync }}</span>
            <div class="settings-actions">
              <button class="settings-button" type="button" :disabled="!dirty" @click="resetDraft">取消修改</button>
              <button class="settings-button danger" type="button" @click="dialog.showModal()">删除项目</button>
              <button class="settings-button primary" type="submit" :disabled="!canSave || reversed || sync === '正在保存…'">保存项目设置</button>
            </div>
          </div>
        </form>
      </section>

      <p v-if="project.sourceFiles?.length" class="settings-source">排期资料 · {{ project.sourceFiles.join('、') }}</p>

      <dialog ref="dialog" class="settings-dialog" aria-labelledby="settings-dialog-title" @click.self="dialog.close()">
        <div class="settings-dialog-inner">
          <header><h2 id="settings-dialog-title">删除当前项目</h2></header>
          <p>确定删除「{{ project.name }}」及其全部任务？此操作无法撤销。</p>
          <footer class="settings-actions">
            <button class="settings-button" type="button" autofocus @click="dialog.close()">取消</button>
            <button class="settings-button danger" type="button" @click="deleteProject">确认删除</button>
          </footer>
        </div>
      </dialog>
    </template>
    <section v-else class="settings-panel settings-empty">暂无项目。</section>
  </div>
</template>
