<script setup>
import { reactive } from 'vue'
const { project, canEdit } = defineProps({ canEdit: Boolean, canDelete: Boolean, project: { type: Object, required: true } })
const emit = defineEmits(['close', 'save', 'remove'])
const { name, client, type, startDate, deadline } = project
const form = reactive({ name, client, type, startDate, deadline })
function save() {
  if(canEdit) emit('save', project.id, { ...form })
}
function remove() {
  if (window.confirm('确定删除「' + project.name + '」及其中的全部任务吗？此操作无法撤销。')) emit('remove', project.id)
}
</script>

<template>
  <div class="dialog-back editor-back" @click.self="emit('close')" @keydown.esc="emit('close')">
    <form class="dialog project-editor" role="dialog" aria-modal="true" aria-label="编辑项目" @submit.prevent="save">
      <header>
        <span class="folder"><svg viewBox="0 0 24 24"><path d="M3 7V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7Zm0 3h18"/></svg></span>
        <h2>编辑项目</h2>
        <button class="icon" type="button" aria-label="关闭" @click="emit('close')"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
      </header>
      <section :inert="!canEdit">
      <label class="field">项目名称<input type="text" v-model.trim="form.name" required maxlength="200"></label>
      <div class="grid-2">
        <label class="field">客户 / 品牌<input type="text" v-model.trim="form.client" maxlength="200"></label>
        <label class="field">项目类型<input type="text" v-model.trim="form.type" required maxlength="200"></label>
        <label class="field">启动日期<input v-model="form.startDate" type="date" min="1900-01-01" max="2200-12-31" required></label>
        <label class="field">计划交付<input v-model="form.deadline" type="date" :min="form.startDate" max="2200-12-31" required></label>
      </div>
      </section>
      <footer>
        <button v-if="canDelete" class="delete" type="button" @click="remove"><svg viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>删除项目</button>
        <button class="btn-line" type="button" @click="emit('close')">取消</button>
        <button v-if="canEdit" class="btn" :disabled="!form.name || !form.type">保存修改</button>
      </footer>
    </form>
  </div>
</template>

<style scoped>
.editor-back{backdrop-filter:blur(4px);background:#12233066;grid-template-columns:minmax(0,1fr)}
.project-editor{width:min(600px,100%);padding:0;display:flex;flex-direction:column;max-height:calc(100dvh - 32px);overflow:hidden;border:0;border-radius:18px;box-shadow:0 22px 75px #10273438;--pad:26px}
header,footer,.delete,.icon,.folder{display:flex;align-items:center;gap:10px}
header,footer{flex:none;padding:18px var(--pad)}
header{border-bottom:1px solid #e7eeef;gap:13px}
h2{margin:0;font-size:20px;color:#192c37}
svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.folder,.icon{justify-content:center;border-radius:10px}
.folder{background:#e4f5f1;color:#087e77;width:40px;height:40px}
.folder svg{width:21px;height:21px}
.icon,.delete{background:none;border:0;cursor:pointer}
.icon{margin-left:auto;width:34px;height:34px;color:#61737b}
.icon:hover{background:#edf4f4}
section{overflow:auto;padding:22px var(--pad);display:grid;gap:19px;grid-auto-rows:max-content;overscroll-behavior:contain}
.grid-2{gap:18px 16px}
.field{gap:7px;color:#465963;font-weight:600;font-size:13px}
.project-editor input{box-sizing:border-box;min-width:0;width:100%;height:42px;padding:0 12px;background:white;border:1px solid #d6e1e6;border-radius:9px;font-family:inherit;font-size:14px;font-weight:400;color:#1c303a;transition:border-color .15s,box-shadow .15s}
.project-editor input:hover{border-color:#9bb8bc}
.project-editor input:focus{outline:none;border-color:#09877e;box-shadow:0 0 0 3px #09877e17}
footer{background:#fbfcfd;border-top:1px solid #e7eeef}
footer button{min-height:40px;border-radius:9px}
.delete{margin-right:auto;padding:0 6px;color:#bb423c;font-size:13px;gap:6px}
.delete:hover{background:#fff0ef}
@media(max-width:540px){
 .project-editor{--pad:16px}
 .grid-2{grid-template-columns:1fr;gap:14px}
 section{gap:14px;padding-block:16px}
 footer{gap:6px;padding-block:12px}
 footer button{padding-inline:9px;font-size:13px}
 .delete svg{display:none}
}
</style>
