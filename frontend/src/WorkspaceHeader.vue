<script setup>
import { matches } from './timeline-search.js'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
const props=defineProps({
  title: { type: String, required: true },
  picker: Object,
  showActions: Boolean,
  allowExport: Boolean,
  allowHistory: Boolean,
  showPrint: Boolean,
  systemPermissions: Boolean,
  mineOnly: Boolean,
  showMine: Boolean,
})
const emit = defineEmits(['history', 'settings-change', 'excel', 'pdf', 'print', 'toggle-mine'])
const projectMenu=ref(null), projectInput=ref(null), search=ref('')
const searchable=computed(()=>['projectScope','totalTimelineProjectSelect'].includes(props.picker?.id))
const options=computed(()=>props.picker?.options.filter(p=>matches(search.value,[p.name,p.brand,p.client]))||[])
function closeProjects(){
  if(projectMenu.value)projectMenu.value.open=false
}
function openProjects(){
  search.value=''
  if(projectMenu.value?.open)nextTick(()=>projectInput.value?.focus())
}
function choose(project){
  if(!project)return
  closeProjects()
  const select=document.getElementById(props.picker.id)
  select.value=project.id
  select.dispatchEvent(new Event('change',{bubbles:true}))
}
const root = ref(null)
function closeOnOutside(event) {
  if(!projectMenu.value?.contains(event.target))closeProjects()
  if (root.value && !root.value.contains(event.target)) {
    document.querySelectorAll('.toolbar-popover[open]').forEach(popover => popover.removeAttribute('open'))
  }
}
function closeOnEscape(event) {
  if(event.key==='Escape')closeProjects()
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
        <details v-if="searchable" :key="picker.id" ref="projectMenu" class="tt-picker" @toggle="openProjects" @focusout="!$event.currentTarget.contains($event.relatedTarget) && closeProjects()">
          <summary :aria-label="picker.label"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#768b99" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M9 5V3m6 2V3"/></svg><span>{{picker.options.find(p=>p.id===picker.value)?.name}}</span><svg class="picker-arrow" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>
          <div class="tt-options">
            <label class="picker-search">
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
              <input ref="projectInput" type="search" v-model="search" placeholder="搜索项目名称或品牌" aria-label="搜索项目名称或品牌" @keydown.enter.prevent="!$event.isComposing && choose(options[0])">
            </label>
            <div class="picker-list">
              <button v-for="p in options" :key="p.id" :aria-pressed="p.id===picker.value" @click="choose(p)" :class="{aggregate:p.id==='all'}">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path v-if="p.id==='all'" d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
                  <path v-else d="M2 7V5a1 1 0 0 1 1-1h6l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 3h20"/>
                </svg>
                <span>{{p.name}}</span>
                <svg v-if="p.id===picker.value" class="picker-check" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
              </button>
              <p v-if="!options.length">没有匹配的项目</p>
            </div>
          </div>
        </details>
        <div class="toolbar-select-wrap" v-show="!searchable">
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
        <div v-if="allowExport" class="toolbar-popover">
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
        <div v-if="showPrint && allowExport" class="toolbar-popover">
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
        <button v-if="allowHistory" type="button" class="btn-line toolbar-action toolbar-action-labeled" aria-label="历史版本" title="历史版本" @click="emit('history')">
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

<style scoped>
.tt-picker{position:relative;width:min(270px,58vw);min-width:0}
.tt-picker summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;height:40px;padding:0 14px;border:1px solid #d6e1e6;border-radius:9px;background:white;font-size:14px}
.tt-picker summary span{flex:1;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.tt-picker svg{flex:none;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;color:#788b9b}
.tt-picker[open] summary{border-color:#71b5ad;box-shadow:0 0 0 3px #087e7710}
.tt-picker[open] .picker-arrow{transform:rotate(180deg)}
.tt-options{
  position:absolute;top:calc(100% + 8px);left:0;z-index:100;
  width:max(100%,min(336px,80vw));padding:7px;background:white;
  border:1px solid #dfe7ec;border-radius:15px;
  box-shadow:0 16px 42px #132c411a,0 3px 8px #132c4109;
}
.picker-search{display:flex;align-items:center;gap:10px;padding:0 12px;margin:4px 4px 9px;background:#f4f7f9;border-radius:9px}
.picker-search:focus-within{background:#f1f8f7;box-shadow:inset 0 0 0 1px #c2e4df}
.picker-search:focus-within svg{color:#087e77}
.tt-picker .picker-search input[type=search]{
  appearance:none;min-width:0;width:100%;height:38px;margin:0;padding:0;
  background:transparent;border:0;outline:none;box-shadow:none;font:inherit;font-size:13px;color:#23394b;caret-color:#087e77;
}
.picker-list{max-height:min(44vh,370px);overflow:auto;scrollbar-width:thin}
.picker-list button{
  display:flex;align-items:center;gap:11px;text-align:left;background:white;color:#314457;
  padding:10px 12px;border:0;border-radius:8px;width:100%;cursor:pointer;
  font-size:13px;line-height:1.55;overflow-wrap:anywhere;
}
.picker-list button.aggregate{position:relative;margin-bottom:9px}
.aggregate::after{content:'';position:absolute;left:10px;right:10px;bottom:-5px;border-bottom:1px solid #ebeff2}
.picker-list button:hover{background:#f4f6f8}
.picker-list button[aria-pressed=true]{background:#e7f6f2;color:#07756d;font-weight:600}
.picker-list button[aria-pressed=true] svg{color:inherit}
.picker-check{margin-left:auto;stroke-width:2.3!important}
.picker-list p{text-align:center;padding:10px;color:#647484;font-size:13px}
@media(max-width:680px){.tt-options{left:auto;right:0;width:max(100%,min(300px,82vw))}}
</style>
