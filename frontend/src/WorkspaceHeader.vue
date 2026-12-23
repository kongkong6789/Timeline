<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
defineProps({
  title: { type: String, required: true },
  picker: Object,
  showActions: Boolean,
  showPrint: Boolean,
  systemPermissions: Boolean,
  mineOnly: Boolean,
  showMine: Boolean,
})
const emit = defineEmits(['history', 'settings-change', 'excel', 'pdf', 'print', 'toggle-mine'])
const root = ref(null)
function closeOnOutside(event) {
  if (root.value && !root.value.contains(event.target)) {
    document.querySelectorAll('.toolbar-popover[open]').forEach(popover => popover.removeAttribute('open'))
  }
}
function closeOnEscape(event) {
  if (event.key === 'Escape') document.querySelectorAll('.toolbar-popover[open]').forEach(popover => popover.removeAttribute('open'))
}
function togglePopover(event) {
  const popover = event.currentTarget.closest('.toolbar-popover')
  if (!popover) return
  const isOpen = popover.hasAttribute('open')
  document.querySelectorAll('.toolbar-popover[open]').forEach(other => other.removeAttribute('open'))
  if (!isOpen) {
    popover.setAttribute('open', '')
    popover.querySelector('.toolbar-popover-item')?.focus()
  }
}
function closePopover(event) {
  event?.currentTarget?.closest?.('.toolbar-popover')?.removeAttribute('open')
}
onMounted(() => {
  document.addEventListener('pointerdown', closeOnOutside)
  document.addEventListener('keydown', closeOnEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeOnOutside)
  document.removeEventListener('keydown', closeOnEscape)
})
</script>

<template>
  <header class="topbar">
    <nav class="workspace-breadcrumb" aria-label="当前位置">
      <span>工作台</span><span aria-hidden="true">/</span><strong aria-current="page">{{ title }}</strong>
    </nav>

    <div v-if="picker || showActions" class="top-controls" role="group" aria-label="项目操作工具栏">
      <div v-if="picker" class="toolbar-project-filter">
        <div v-if="picker.filters" class="toolbar-select-wrap toolbar-confirmation">
          <select id="projectFilter" aria-label="按项目确认状态筛选" :value="picker.filter" title="全部分类">
            <option v-for="filter in picker.filters" :key="filter.id" :value="filter.id">
              {{ filter.id === 'all' ? '全部分类' : filter.name }}
            </option>
          </select>
          <svg class="toolbar-select-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </div>
        <div class="toolbar-select-wrap">
          <svg class="toolbar-select-icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M9 5V3m6 2V3"/></svg>
          <select :id="picker.id" :key="picker.id" :value="picker.value" :aria-label="picker.label" :title="picker.label" @change="picker.id === 'settingsProjectSelect' && emit('settings-change', $event)">
            <option v-for="project in picker.options" :key="project.id" :value="project.id">{{ project.name }}</option>
          </select>
          <svg class="toolbar-select-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </div>
      </div>

      <button v-if="showMine" type="button" class="toolbar-mine" :class="{ active: mineOnly }" :aria-pressed="mineOnly" aria-label="只看我负责的" :title="mineOnly ? '正在只看我负责的节点，点击查看全部' : '只看我负责的'" @click="emit('toggle-mine')">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/>
          <circle cx="12" cy="12" r="3"/>
        </svg>
      </button>
      <span v-if="picker && showActions" class="toolbar-divider" aria-hidden="true"></span>
      <div v-if="showActions" class="toolbar-actions">
        <div class="toolbar-popover">
          <button type="button" class="btn-line toolbar-action toolbar-action-labeled" id="downloadBtn" title="下载" aria-label="下载" aria-haspopup="dialog" @click="togglePopover">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
            <span>下载</span>
            <svg class="toolbar-action-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="toolbar-popover-panel" role="dialog" aria-label="下载选项">
            <button type="button" class="toolbar-popover-item" id="exportBtn" @click="closePopover($event); emit('excel')">
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zm0 0v5h5M9 13h6m-6 4h6"/></svg>
              <span><strong>导出 Excel</strong><small>导出当前视图为 .xlsx 文件</small></span>
            </button>
            <button type="button" class="toolbar-popover-item" id="pdfBtn" @click="closePopover($event); emit('pdf')">
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zm0 0v5h5M9 13h6m-6 4h6"/></svg>
              <span><strong>下载 PDF</strong><small>直接生成 PDF 文件到电脑</small></span>
            </button>
          </div>
        </div>
        <div v-if="showPrint" class="toolbar-popover">
          <button type="button" class="btn-line toolbar-action toolbar-action-labeled" id="printBtn" title="打印" aria-label="打印" aria-haspopup="dialog" @click="togglePopover">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M6 13h12"/></svg>
            <span>打印</span>
            <svg class="toolbar-action-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="toolbar-popover-panel" role="dialog" aria-label="打印选项">
            <button type="button" class="toolbar-popover-item" @click="closePopover($event); emit('print')">
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M6 13h12"/></svg>
              <span><strong>打印当前视图</strong><small>调用系统打印，可选打印机或另存为 PDF</small></span>
            </button>
          </div>
        </div>
        <button type="button" class="btn-line toolbar-action toolbar-action-labeled" aria-label="历史版本" title="历史版本" @click="emit('history')">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/></svg>
          <span>历史版本</span>
        </button>
      </div>
    </div>

    <span v-else-if="systemPermissions" class="toolbar-context">
      <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4m-4 4v2"/></svg>系统级权限配置
    </span>

    <div v-if="showMine && !(picker || showActions)" class="toolbar-user">
      <button type="button" class="toolbar-mine" :class="{ active: mineOnly }" :aria-pressed="mineOnly" aria-label="只看我负责的" :title="mineOnly ? '正在只看我负责的节点，点击查看全部' : '只看我负责的'" @click="emit('toggle-mine')">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/>
          <circle cx="12" cy="12" r="3"/>
        </svg>
      </button>
    </div>
  </header>
</template>
