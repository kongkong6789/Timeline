<script setup>
import { computed, onMounted, ref, watch } from "vue"
import OwnerPicker from "./OwnerPicker.vue"
import ProjectMembers from "./ProjectMembers.vue"
import ProjectOwners from "./ProjectOwners.vue"
import AttachmentPreview from "./AttachmentPreview.vue"
import TimelineHistory from "./TimelineHistory.vue"
import ProjectEditor from "./ProjectEditor.vue"
import TaskDelivery from "./TaskDelivery.vue"
import AccessControl from "./AccessControl.vue"
import HistoryPanel from "./HistoryPanel.vue"
import { flush } from "./workspace.js"
import CategoryExport from "./CategoryExport.vue"
import WorkspaceHeader from "./WorkspaceHeader.vue"
import LoginScreen from "./LoginScreen.vue"
import SidebarAccount from "./SidebarAccount.vue"
import { authStatus, changePassword, logout } from "./auth.js"
import { useTimeline } from "./timeline.js"

const { can, saveMembers, historyTotal, historyCalendar, view, start, reloadWorkspace, setSession, toggleMineOnly, calendarPointerDown, saveOwners, click, change, input, submit, dblclick, keydown, focusout, exportDeliveryXlsx, exportXlsx, exportPdf, print,
  permissionModules, permissionActions, defaultPermissions, savePermissions, saveProjectSettings, removeSettingsProject } = useTimeline()
const historyOpen = ref(false)
const taskDelivery = ref(null)
const historyRef = ref(null)
const historyKind = ref("project")
const historyId = ref("")
const historyProjects = ref([])
const historyTotals = ref([])
const historyPeople = ref([])
const authReady = ref(false)
const setupRequired = ref(false)
const user = ref(null)
const passwordOpen = ref(false)
const passwordError = ref("")
const currentPassword = ref("")
const nextPassword = ref("")
const showMine = computed(() => ["calendar", "tasks", "production"].includes(view.page))
const navigation = [
  { title: "项目工作台", items: [
    { id: "calendar", title: "项目 TIMELINE", icon: "▦" },
    { id: "production", title: "总TIMELINE", icon: "▤" },
    { id: "projects", title: "项目列表", icon: "▣" },
    { id: "tasks", title: "任务与交付物", icon: "☷" },
  ] },
  { title: "配置", items: [

    { id: "people", title: "人员管理", icon: "♧" },
    { id: "permissions", title: "权限管理", icon: "♙" },
  ] },
]
const pageTitle = computed(() => navigation.flatMap(group => group.items).find(item => item.id === view.page)?.title ?? "项目 TIMELINE")
const projectPicker = computed(() => {
  if (["projects", "people", "permissions", "history","empty"].includes(view.page)) return null
  if (view.page === "production") {
    if (!view.productionProjectId) return null
    return { id: "totalTimelineProjectSelect", label: "总TIMELINE项目", value: view.productionProjectId, options: view.productionProjects }
  }
  return { id: "projectScope", label: "项目范围", value: view.scope, options: view.scopeOptions, filter: view.projectFilter, filters: view.projectFilters }
})
const categoryExport = ref(null)
function download(format) {
  if (view.page === "production") {
    categoryExport.value = {format, options:historyTotal.exportOptions()}
    return
  }
  if (format === "PDF") return exportPdf()
  if (view.page === "tasks") return exportDeliveryXlsx(taskDelivery.value.exportRows())
  return exportXlsx()
}
async function enter(nextUser) {
  user.value = nextUser
  setupRequired.value = false
  setSession(nextUser)
  view.ready = false
  await start()
}
async function refreshSession() {
  const status = await authStatus()
  setupRequired.value = status.setupRequired
  if (status.user) {
    user.value = status.user
    setSession(status.user)
  }
}
async function onSubmit(event) {
  await submit(event)
  if (view.page === "people") await refreshSession()
}
async function signOut() {
  await logout()
  historyOpen.value=false
  categoryExport.value=null
  user.value = null
  view.ready = false
  setSession(null)
}
async function savePassword() {
  passwordError.value = ""
  try {
    const data = await changePassword({ currentPassword: currentPassword.value, password: nextPassword.value })
    user.value = data.user
    setSession(data.user)
    passwordOpen.value = false
    currentPassword.value = ""
    nextPassword.value = ""
  } catch (error) {
    passwordError.value = error.message
  }
}
async function loadHistoryIndex() {
  try {
    await flush()
    const data = await fetch("/api/workspace/").then(response => response.json())
    historyProjects.value = (data.projects || []).map(p => ({ id: p.id, name: p.name }))
    historyTotals.value = (data.totalTimeline || []).map(t => ({ id: t.id, name: t.name }))
    historyPeople.value = data.people || []
    if (!historyProjects.value.some(p => p.id === historyId.value) && !historyTotals.value.some(t => t.id === historyId.value)) {
      historyKind.value = "project"
      historyId.value = historyProjects.value[0]?.id || ""
    }
  } catch (error) {
    view.message = "历史版本加载失败：" + error.message
  }
}
function onHistorySelect(payload) {
  historyKind.value = payload.kind
  historyId.value = payload.id
}
async function onHistoryRestored() {
  view.message = "已还原到选中的历史版本"
  await reloadWorkspace()
  await loadHistoryIndex()
}
watch(() => view.page, page => {
  if (page === "history") loadHistoryIndex()
})
onMounted(async () => {
  try {
    const status = await authStatus()
    setupRequired.value = status.setupRequired
    authReady.value = true
    if (status.user) await enter(status.user)
  } catch (error) {
    authReady.value = true
    view.sync = "无法连接登录服务：" + error.message
  }
})
</script>

<template>
<LoginScreen v-if="authReady && !user" :setup-required="setupRequired" @authenticated="enter" />
<p v-else-if="!authReady || !user" class="content" role="status">{{ view.sync }}</p>
<div v-else @click="click" @change="change" @input="input" @submit="onSubmit" @dblclick="dblclick" @keydown="keydown" @focusout="focusout">
<div v-if="view.ready" class="shell" :inert="view.movingTask" @pointerdown="calendarPointerDown">
 <aside class="sidebar">
  <div class="brand"><span class="brand-mark">TL</span><span><strong>TIMELINE STUDIO</strong><small>多项目智能排期工作台</small></span></div>
  <template v-for="group in (view.admin ? navigation : navigation.slice(0,1))" :key="group.title">
   <div class="nav-label">{{ group.title }}</div>
   <button v-for="item in group.items.filter(item=>view.pages[item.id])" :key="item.id" class="nav-btn" :data-page="item.id" :aria-current="view.page === item.id ? 'page' : undefined"><span class="nav-icon">{{ item.icon }}</span>{{ item.title }}</button>
  </template>
  <div class="sidebar-foot">
   <SidebarAccount :user-name="user?.displayName || user?.username || ''" :username="user?.username || ''" :role="user?.role || ''"
    @password="passwordOpen = true" @logout="signOut" />
  </div>
 </aside>
 <main class="main">
  <WorkspaceHeader  :allow-export="view.exportable" :allow-history="view.page==='production'?!!view.productionProjectId:!!view.projects.length" :title="pageTitle" :picker="projectPicker" :show-actions="!!projectPicker || view.page === 'projects'" show-print
   :system-permissions="view.page === 'permissions'" :mine-only="!!view.mineOnly" :show-mine="showMine"
   @history="historyOpen=true" @excel="download('Excel')" @pdf="download('PDF')" @print="print"
   @toggle-mine="toggleMineOnly" />
  <div v-if="view.page === 'tasks'" class="content" id="appContent">
   <TaskDelivery ref="taskDelivery" :projects="view.deliveryProjects" :scope="view.scope" :scope-name="view.scopeName" />
  </div>
  <div v-else-if="view.page === 'history'" class="content" id="appContent">
   <HistoryPanel ref="historyRef" :projects="historyProjects" :totals="historyTotals" :people="historyPeople"
    :active-kind="historyKind" :active-id="historyId" @select="onHistorySelect" @restored="onHistoryRestored" />
  </div>
  <div v-else-if="view.page !== 'permissions'" class="content" id="appContent" v-html="view.content"></div>
  <div v-show="view.page === 'permissions'" class="content" :id="view.page === 'permissions' ? 'appContent' : undefined">
   <AccessControl v-if="view.admin" :accounts="view.accounts" :configuration="view.permissionsConfiguration" :defaults="defaultPermissions"
    :modules="permissionModules" :actions="permissionActions" :saving="view.permissionsSaving" @save="savePermissions" />
  </div>
 </main>
</div>
<p v-else class="content" role="status">{{ view.sync }}</p>
<AttachmentPreview v-if="view.previewFile" :file="view.previewFile" @close="view.previewFile=null" />
<CategoryExport v-if="categoryExport" v-bind="categoryExport" :save="categoryExport.format==='PDF'?exportPdf:exportXlsx" @close="categoryExport=null" />
<TimelineHistory :sheet="historyTotal.historySheet" :calendar="historyCalendar" v-if="historyOpen" :total="view.page==='production'"
 :projects="view.page==='production' ? view.productionProjects : view.projects"
 :selected="view.page==='production' ? view.productionProjectId : view.scope" @close="historyOpen=false" />
<OwnerPicker v-if="view.ownerPicker" :picker="view.ownerPicker" :people="view.people" @close="view.ownerPicker=null" @pick="historyTotal.pickOwner(view.ownerPicker,$event);view.ownerPicker=null" />
<ProjectMembers v-if="view.memberEditor" :editor="view.memberEditor" :save="saveMembers" @close="view.memberEditor=null" />
<ProjectEditor v-if="view.editingProject" :can-edit="can('projects','edit',view.editingProject.id)" :can-delete="can('projects','delete',view.editingProject.id)" :project="view.editingProject" @close="view.editingProject=null" @save="saveProjectSettings" @remove="removeSettingsProject" />
<ProjectOwners v-if="view.ownerEditor" :editor="view.ownerEditor" :save="saveOwners" @close="view.ownerEditor=null" />
<div id="overlayRoot" v-html="view.overlay"></div>
<div class="toast" id="toast" :class="{show: view.message}" role="status">{{ view.message }}</div>
<div v-if="passwordOpen" class="dialog-back" @click.self="passwordOpen = false">
 <form class="dialog password-dialog" @submit.prevent="savePassword">
  <h2>修改密码</h2>
  <label class="field">当前密码<input v-model="currentPassword" type="password" autocomplete="current-password" required></label>
  <label class="field">新密码<input v-model="nextPassword" type="password" autocomplete="new-password" minlength="6" required></label>
  <p v-if="passwordError" class="login-error" role="alert">{{ passwordError }}</p>
  <div class="toolbar" style="justify-content:flex-end;margin-top:15px">
   <button type="button" class="btn-line" @click="passwordOpen = false">取消</button>
   <button class="btn" type="submit">保存密码</button>
  </div>
 </form>
</div>
</div>
</template>
