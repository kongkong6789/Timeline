<script setup>
defineProps({
  title: { type: String, required: true },
  picker: Object,
  showActions: Boolean,
  showPrint: Boolean,
  systemPermissions: Boolean,
})
const emit = defineEmits(['settings-change', 'excel', 'pdf', 'print'])
</script>

<template>
  <header class="topbar">
    <nav class="workspace-breadcrumb" aria-label="当前位置">
      <span>工作台</span><span aria-hidden="true">/</span><strong aria-current="page">{{ title }}</strong>
    </nav>

    <div v-if="picker || showActions" class="top-controls" role="group" aria-label="项目操作工具栏">
      <div v-if="picker" class="toolbar-project-filter">
        <label class="toolbar-scope-label" :for="picker.id">{{ picker.label }}</label>
        <div v-if="picker.filters" class="toolbar-select-wrap toolbar-confirmation">
          <select id="projectFilter" aria-label="按项目确认状态筛选" :value="picker.filter">
            <option v-for="filter in picker.filters" :key="filter.id" :value="filter.id">
              {{ filter.id === 'all' ? '全部分类' : filter.name }}
            </option>
          </select>
          <svg class="toolbar-select-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </div>
        <div class="toolbar-select-wrap">
          <svg class="toolbar-select-icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M9 5V3m6 2V3"/></svg>
          <select :id="picker.id" :key="picker.id" :value="picker.value" @change="picker.id === 'settingsProjectSelect' && emit('settings-change', $event)">
            <option v-for="project in picker.options" :key="project.id" :value="project.id">{{ project.name }}</option>
          </select>
          <svg class="toolbar-select-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </div>
      </div>

      <span v-if="picker && showActions" class="toolbar-divider" aria-hidden="true"></span>
      <div v-if="showActions" class="toolbar-actions">
        <button type="button" class="btn-line toolbar-action" id="exportBtn" @click="emit('excel')">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>导出 Excel
        </button>
        <button type="button" class="btn-line toolbar-action" id="pdfBtn" @click="emit('pdf')">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M18 12h.01"/></svg>下载 PDF
        </button>
        <button v-if="showPrint" type="button" class="btn-line toolbar-action" id="printBtn" @click="emit('print')">打印</button>
      </div>
    </div>

    <span v-else-if="systemPermissions" class="toolbar-context">
      <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4m-4 4v2"/></svg>系统级权限配置
    </span>
  </header>
</template>
