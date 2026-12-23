<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ editor: Object, save: Function })
const emit = defineEmits(['close'])
const dialog = ref(null)
const query = ref('')
const ids = ref([...props.editor.ids])
const saving = ref(false)
const error = ref('')
const selected = computed(() => ids.value.map(id => props.editor.people.find(p => p.id === id)).filter(Boolean))
const matches = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return props.editor.people.filter(p =>
    [p.name, p.department, p.title, p.titleEnglish].join(' ').toLowerCase().includes(keyword))
})
onMounted(() => dialog.value.showModal())
async function submit() {
  if (saving.value) return
  saving.value = true
  try { await props.save(ids.value) }
  catch (e) { error.value = e.message }
  finally { saving.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="owners" aria-labelledby="ownersTitle" @cancel.prevent="!saving && emit('close')">
    <form @submit.prevent.stop="submit">
      <header><h2 id="ownersTitle">{{ editor.taskId ? "任务负责人" : "项目负责人" }}</h2><span>已选 {{ ids.length }} 人</span></header>
      <p>{{ editor.name }}</p>
      <div v-if="selected.length" class="selected">
        <button v-for="p in selected" :key="p.id" type="button" :disabled="saving"
          :aria-label="'移除' + p.name" @click="ids = ids.filter(id => id !== p.id)">{{ p.name }} ×</button>
      </div>
      <input v-model="query" type="search" autofocus aria-label="搜索人员" placeholder="搜索姓名、部门或职位" @keydown.enter.prevent>
      <div class="members">
        <label v-for="p in matches" :key="p.id">
          <input type="checkbox" v-model="ids" :value="p.id" :disabled="saving">
          <strong>{{ p.name }}</strong><small>{{ [p.department, p.title].filter(Boolean).join(' · ') }}</small>
        </label>
        <p v-if="!matches.length">{{ editor.people.length ? '没有匹配的人员' : '请先在人员管理中添加成员' }}</p>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <footer>
        <button type="button" class="btn-line" :disabled="saving" @click="emit('close')">取消</button>
        <button type="submit" class="btn" :disabled="saving">{{ saving ? '保存中…' : editor.taskId ? '确认选择' : '保存修改' }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.owners { margin:auto; width:min(480px,94vw); max-height:90dvh; border:1px solid #dee7ea; border-radius:16px; padding:22px; color:#223143; box-shadow:0 24px 80px #102d4030 }
.owners::backdrop { background:#16273366 }
header, footer, .selected, label { display:flex; align-items:center; gap:9px }
header { justify-content:space-between }
h2 { margin:0; font-size:19px }
p, small { color:#68798b; font-size:12px; overflow-wrap:anywhere }
p { margin:6px 0 15px }
span, .selected button { background:#e8f5f3; color:#087e77; border:none; padding:5px 9px; border-radius:7px; font-size:12px }
.selected { flex-wrap:wrap; max-height:14vh; overflow:auto; margin-bottom:12px }
.selected button { overflow-wrap:anywhere }
input[type=search] { width:100%; border:1px solid #dce4e9; padding:10px; border-radius:9px; font-size:13px }
.members { overflow:auto; max-height:40dvh; margin-top:10px }
label { cursor:pointer; padding:11px 9px; border-radius:8px; font-size:13px }
label:hover, label:has(:checked) { background:#f0f8f7 }
input[type=checkbox] { accent-color:#087e77; width:16px; height:16px; flex:none; margin:0 }
strong { min-width:60px; overflow-wrap:anywhere }
footer { justify-content:flex-end; margin-top:12px; padding-top:14px; border-top:1px solid #e5ebef }
[role=alert] { color:#b42318 }
</style>
