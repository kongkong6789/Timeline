<script setup>
import { computed, onMounted, ref } from "vue"
import ProjectOwners from "./ProjectOwners.vue"
import ProjectSettings from "./ProjectSettings.vue"
import TaskDelivery from "./TaskDelivery.vue"
import AccessControl from "./AccessControl.vue"
import WorkspaceHeader from "./WorkspaceHeader.vue"
import { useTimeline } from "./timeline.js"

const { view, start, calendarPointerDown, saveOwners, click, change, input, submit, dblclick, keydown, focusout, exportDeliveryXlsx, exportXlsx, exportPdf, print,
  permissionModules, permissionActions, defaultPermissions, savePermissions,
  selectSettingsProject, saveProjectSettings, removeSettingsProject,
  createSettingsProject, openProjectTimeline } = useTimeline()
const projectSettings = ref(null)
const taskDelivery = ref(null)
const navigation = [
  { title: "项目工作台", items: [
    { id: "calendar", title: "项目 TIMELINE", icon: "▦" },
    { id: "production", title: "总TIMELINE", icon: "▤" },
    { id: "projects", title: "项目列表", icon: "▣" },
    { id: "tasks", title: "任务与交付物", icon: "☷" },
  ] },
  { title: "配置", items: [
    { id: "settings", title: "项目设置", icon: "⚙" },
    { id: "people", title: "人员管理", icon: "♧" },
    { id: "permissions", title: "权限管理", icon: "♙" },
  ] },
]
const pageTitle = computed(() => navigation.flatMap(group => group.items).find(item => item.id === view.page)?.title ?? "项目 TIMELINE")
const projectPicker = computed(() => {
  if (["projects", "people", "permissions"].includes(view.page)) return null
  if (view.page === "settings") {
    if (!view.settingsProject) return null
    return { id: "settingsProjectSelect", label: "当前项目", value: view.settingsProject.id, options: view.projects }
  }
  if (view.page === "production") {
    if (!view.productionProjectId) return null
    return { id: "totalTimelineProjectSelect", label: "总TIMELINE项目", value: view.productionProjectId, options: view.productionProjects }
  }
  return { id: "projectScope", label: "项目范围", value: view.scope, options: view.scopeOptions, filter: view.projectFilter, filters: view.projectFilters }
})
function downloadExcel() {
  if (view.page === "tasks") return exportDeliveryXlsx(taskDelivery.value.exportRows())
  return exportXlsx()
}
function changeSettingsProject(event) {
  if (projectSettings.value?.hasChanges() && !window.confirm("当前项目有未保存的修改。仍要切换项目吗？")) {
    event.target.value = view.settingsProject.id
    return
  }
  selectSettingsProject(event.target.value)
}
onMounted(start)
</script>

<template>
<div @click="click" @change="change" @input="input" @submit="submit" @dblclick="dblclick" @keydown="keydown" @focusout="focusout">
<div v-if="view.ready" class="shell" :inert="view.movingTask" @pointerdown="calendarPointerDown">
 <aside class="sidebar">
  <div class="brand"><span class="brand-mark">TL</span><span><strong>TIMELINE STUDIO</strong><small>多项目智能排期工作台</small></span></div>
  <template v-for="group in navigation" :key="group.title">
   <div class="nav-label">{{ group.title }}</div>
   <button v-for="item in group.items" :key="item.id" class="nav-btn" :data-page="item.id" :aria-current="view.page === item.id ? 'page' : undefined"><span class="nav-icon">{{ item.icon }}</span>{{ item.title }}</button>
  </template>
  <div class="sidebar-foot">
   <span class="demo-tag"><i></i>Timeline 工作区</span>
   <small><span role="status">{{ view.sync }}</span></small>
  </div>
 </aside>
 <main class="main">
  <WorkspaceHeader :title="pageTitle" :picker="projectPicker" :show-actions="!!projectPicker || view.page === 'projects'" :show-print="view.page !== 'settings'"
   :system-permissions="view.page === 'permissions'" @settings-change="changeSettingsProject"
   @excel="downloadExcel" @pdf="exportPdf" @print="print" />
  <div v-if="view.page === 'settings'" class="content" id="appContent">
   <ProjectSettings ref="projectSettings" :project="view.settingsProject" :sync="view.sync"
    @preview="openProjectTimeline" @create="createSettingsProject" @save="saveProjectSettings"
    @remove="removeSettingsProject" />
  </div>
  <div v-else-if="view.page === 'tasks'" class="content" id="appContent">
   <TaskDelivery ref="taskDelivery" :projects="view.deliveryProjects" :scope="view.scope" :scope-name="view.scopeName" />
  </div>
  <div v-else-if="view.page !== 'permissions'" class="content" id="appContent" v-html="view.content"></div>
  <div v-show="view.page === 'permissions'" class="content" :id="view.page === 'permissions' ? 'appContent' : undefined">
   <AccessControl :configuration="view.permissionsConfiguration" :defaults="defaultPermissions"
    :modules="permissionModules" :actions="permissionActions" :saving="view.permissionsSaving" @save="savePermissions" />
  </div>
 </main>
</div>
<p v-else class="content" role="status">{{ view.sync }}</p>
<ProjectOwners v-if="view.ownerEditor" :editor="view.ownerEditor" :save="saveOwners" @close="view.ownerEditor=null" />
<div id="overlayRoot" v-html="view.overlay"></div>
<div class="toast" id="toast" :class="{show: view.message}" role="status">{{ view.message }}</div>
</div>
</template>
