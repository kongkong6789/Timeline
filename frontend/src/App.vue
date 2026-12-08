<script setup>
import { onMounted } from "vue"
import { useTimeline } from "./timeline.js"

const { view, start, click, change, input, exportXlsx, exportPdf, print } = useTimeline()
onMounted(start)
</script>

<template>
<div @click="click" @change="change" @input="input">
<div v-if="view.ready" class="shell">
 <aside class="sidebar">
  <div class="brand"><span class="brand-mark">TL</span><span><strong>TIMELINE STUDIO</strong><small>多项目智能排期工作台</small></span></div>
  <div class="nav-label">项目工作台</div>
  <button class="nav-btn" data-page="calendar" :aria-current="view.page === 'calendar' ? 'page' : undefined"><span class="nav-icon">▦</span>项目 TIMELINE</button>
  <button class="nav-btn" data-page="projects" :aria-current="view.page === 'projects' ? 'page' : undefined"><span class="nav-icon">▣</span>项目列表</button>
  <button class="nav-btn" data-page="tasks" :aria-current="view.page === 'tasks' ? 'page' : undefined"><span class="nav-icon">☷</span>任务与交付物</button>
  <div class="nav-label">配置</div>
  <button class="nav-btn" data-page="settings" :aria-current="view.page === 'settings' ? 'page' : undefined"><span class="nav-icon">⚙</span>项目设置</button>
  <button class="nav-btn" data-page="permissions" :aria-current="view.page === 'permissions' ? 'page' : undefined"><span class="nav-icon">♙</span>权限管理</button>
  <div class="sidebar-foot">
   <span class="demo-tag"><i></i>Timeline 工作区</span>
   <small><span role="status">{{ view.sync }}</span></small>
  </div>
 </aside>
 <main class="main">
  <header class="topbar">
   <div class="project-ident">
    <div class="eyebrow">TIMELINE WORKSPACE</div>
    <strong id="topTitle">{{ view.title }}</strong>
    <small id="topSubtitle">{{ view.subtitle }}</small>
   </div>
   <div class="top-controls" role="group" aria-label="项目操作工具栏">
    <div class="toolbar-project-filter">
     <label class="toolbar-scope-label" for="projectScope">项目范围</label>
     <div class="toolbar-select-wrap">
      <span class="toolbar-select-icon"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M9 5V3m6 2V3"/></svg></span>
      <select id="projectScope" aria-label="项目范围" :value="view.scope"><option value="all">全部项目</option><option v-for="project in view.projects" :key="project.id" :value="project.id">{{ project.name }}</option></select>
      <span class="toolbar-select-chevron"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
     </div>
    </div>
    <div class="toolbar-divider" aria-hidden="true"></div>
    <div class="toolbar-actions">
     <button class="btn-line toolbar-action" id="exportBtn" @click="exportXlsx"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg><span>导出 Excel</span></button>
     <button class="btn-line toolbar-action" id="pdfBtn" @click="exportPdf"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M18 12h.01"/></svg><span>下载 PDF</span></button>
     <button class="btn-line toolbar-action" id="printBtn" @click="print">打印</button>
    </div>
   </div>
  </header>
  <div class="content" id="appContent" v-html="view.content"></div>
 </main>
</div>
<p v-else class="content" role="status">{{ view.sync }}</p>
<div id="overlayRoot" v-html="view.overlay"></div>
<div class="toast" id="toast" :class="{show: view.message}" role="status">{{ view.message }}</div>
</div>
</template>
