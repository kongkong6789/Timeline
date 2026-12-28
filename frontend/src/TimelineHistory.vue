<script setup>
import AttachmentPreview from './AttachmentPreview.vue'
const selectedFile=ref(null)
import {computed, ref, watch, onMounted} from 'vue'
import {historyRequest} from './workspace.js'
const props = defineProps({calendar:Function,projects:Array, selected:String, total:Boolean})
defineEmits(['close'])
const kind = props.total ? 'total_timeline' : 'projects'
const key = ref(props.projects.some(p=>p.id===props.selected) ? props.selected : props.projects[0]?.id)
const dialog=ref(), versions=ref([]), active=ref(), preview=ref(), names=ref({})
const busy=ref(false), error=ref(''), restoring=ref(false)
const time = v => new Date(v.created).toLocaleString('zh-CN',{hour12:false})
const owners = t => (t.ownerIds||[]).map(id=>names.value[id]||'已移除成员').join('、') || names.value[t.ownerId] || t.owner || '—'
onMounted(()=>dialog.value.showModal())
const calendarHtml=computed(()=>preview.value && !props.total ? props.calendar(preview.value) : '')
const details=ref(), items=ref([]), heading=ref('')
function inspect(event){
  const target=event.target.closest('[data-history-task],[data-history-day]')
  if(!target)return
  const {id,date}=target.dataset
  heading.value=date || '节点详情'
  items.value=preview.value.tasks.filter(t=>date ? t.start<=date && t.end>=date : t.id===id)
  details.value.showModal()
}
let seq=0
async function load(version){
  const token=++seq
  error.value=''
  busy.value=true
  preview.value=null
  try{
    if(!version){
      versions.value=[]
      if(!key.value)return
      const result=await historyRequest(kind,key.value)
      if(token!==seq)return
      versions.value=result.versions
      version=versions.value[0]
      if(!version)return
    }
    active.value=version
    const result=await historyRequest(kind,key.value,version.id)
    if(token===seq){preview.value=result.project;names.value=result.names}
  }catch(e){if(token===seq)error.value=e.message}
  finally{if(token===seq)busy.value=false}
}
watch(key,()=>load(),{immediate:true})
async function restore(){
  if(!confirm('将「'+preview.value.name+'」恢复到 '+time(active.value)+'？当前版本会保留，其他项目不受影响。'))return
  restoring.value=true
  try{
    await historyRequest(kind,key.value,active.value.id,true)
    window.location.reload()
  }catch(e){error.value=e.message;restoring.value=false}
}
</script>
<template>
<dialog ref="dialog" aria-label="历史版本" @cancel.prevent="!restoring && $emit('close')">
 <header><h2>历史版本</h2><select v-model="key" aria-label="选择项目" :disabled="restoring"><option v-for="p in projects" :key="p.id" :value="p.id">{{p.name}}</option></select>
 <button class="btn-line" aria-label="关闭" :disabled="restoring" @click="$emit('close')">✕</button></header>
 <div class="layout">
  <aside><button v-for="(v,i) in versions" :key="v.id" :aria-pressed="active?.id===v.id" :disabled="restoring" @click="load(v)">
    <b>{{ i===0?'当前版本':'历史版本' }} · V{{v.revision}}</b><small>{{time(v)}}</small>
  </button></aside>
  <section :key="active?.id">
   <p v-if="error" role="alert">{{error}}</p>
   <p v-if="busy">正在加载…</p>
   <template v-else-if="preview">
    <h3>{{preview.name}}</h3>
    <p>{{[preview.client||preview.brand,preview.status,total?'':preview.confirmed?'确认项目':'未确认项目',preview.startDate+' — '+(preview.deadline||preview.endDate)].filter(Boolean).join(' · ')}}</p>
    <div v-if="!total" class="history-grid" @click.stop="inspect">
     <div class="calendar-grid calendar-reference-grid single-project-calendar" v-html="calendarHtml"></div>
    </div>
    <template v-else>
    <h4>任务排期 · {{preview.tasks.length}}</h4>
    <table><thead><tr><th>节点</th><th>{{total?'上线 / 截止':'计划日期'}}</th><th>负责人</th><th>{{total?'细化节点':'交付物'}}</th></tr></thead>
    <tbody><tr v-for="t in preview.tasks" :key="t.id"><td>{{t.name||[t.category,t.subcategory].join(' · ')}}<small>{{t.status}}</small></td>
    <td>{{t.start||t.publish||'—'}}<br>{{t.end||t.deadline||'—'}}</td><td>{{owners(t)}}</td>
    <td>{{total?t.detail:t.deliverables?.join('、')}}<small v-for="f in t.deliveryAttachments" :key="f.id">{{f.name}}</small></td></tr></tbody></table>
    <template v-if="preview.propagation">
     <h4>传播规划</h4><p>{{preview.propagation.strategy.map(s=>s.text).join(' · ')}}</p>
     <table class="plan"><thead><tr><th>渠道</th><th v-for="d in preview.propagation.dates">{{d}}</th></tr></thead>
     <tbody><tr v-for="r in preview.propagation.rows"><td>{{r.channel}}</td><td v-for="c in r.cells" :colspan="c.span">{{c.text}}</td></tr></tbody></table>
    </template>
    </template>
   </template>
   <p v-else-if="!error">暂无版本</p>
  </section>
 </div>
 <footer><small>{{versions.length===1?'当前为首个版本，保存修改后可恢复。':'恢复仅影响所选项目，当前版本会保留。'}}</small>
 <button class="btn" :disabled="restoring||!preview||active?.id===versions[0]?.id" @click="restore">{{restoring?'正在恢复…':'恢复此版本'}}</button></footer>
 <AttachmentPreview v-if="selectedFile" :file="selectedFile" @close="selectedFile=null" />
 <dialog ref="details" class="history-detail" aria-label="历史节点详情" @cancel.stop>
   <header><h2>{{heading}} · 只读</h2><button class="btn-line" aria-label="关闭详情" @click="details.close()">✕</button></header>
   <section>
    <p v-if="!items.length">当天没有排期节点</p>
    <article v-for="item in items" :key="item.id">
     <h3>{{item.name}}</h3>
     <p>{{item.start}} — {{item.end}} · {{item.duration}} 天</p>
     <p>负责人　{{owners(item)}}</p>
     <p v-if="item.status">任务状态　{{item.status}}</p>
     <h4>交付物</h4>
     <div v-for="d in item.deliverables" :key="d" class="output">
      {{d}}
      <template v-for="file in (item.deliveryAttachments||[]).filter(f=>f.item===d)" :key="file.id">
       <button class="btn-line" @click="selectedFile=file">预览</button>
       <a :href="'/api/workspace/attachments/'+encodeURIComponent(file.id)+'/'" download>下载</a>
      </template>
      <small v-if="!item.deliveryAttachments?.some(f=>f.item===d)">未上传</small>
     </div>
     <p v-if="!item.deliverables.length">暂无交付物</p>
    </article>
   </section>
 </dialog>
</dialog>
</template>
<style scoped>
dialog{margin:auto;padding:0;border:0;border-radius:16px;width:min(1480px,96vw);max-height:90dvh;color:#203244;box-shadow:0 18px 70px #10283833}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:#12233366;backdrop-filter:blur(3px)}
header,footer{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;gap:12px;border-bottom:1px solid #e2ebee}
footer{border-top:1px solid #e2ebee;border-bottom:0}
h2,h3{margin:0;font-size:18px}h2,footer button{white-space:nowrap}
select{min-width:0;max-width:55%;margin-right:auto}
.layout{display:grid;grid-template-columns:190px minmax(0,1fr);height:72vh;min-height:0}
aside,section{overflow:auto;padding:18px}
aside{display:block;background:#f5f8fa;padding:10px;position:static;width:auto}
aside button{background:transparent;color:#415562;text-align:left;padding:12px;border:0;border-radius:9px;width:100%;cursor:pointer}
aside button:hover{background:white}
aside button[aria-pressed=true]{background:#ddf3ee;color:#086e66}
small,p{color:#627787;font-size:12px}small{display:block;margin-top:4px}
table{width:100%;font-size:13px;border-collapse:collapse}
th,td{padding:10px;text-align:left;border-bottom:1px solid #e4ebef;white-space:normal;overflow-wrap:anywhere}
th{background:#f3f7f8}td:nth-child(2){white-space:nowrap}
.plan td{min-width:90px}
[role=alert]{color:#be3728}
@media(max-width:680px){.layout{grid-template-columns:100%;grid-template-rows:auto 1fr}aside{display:flex}aside button{min-width:155px}section{padding:10px}table{min-width:500px}}
dialog.history-detail{width:min(490px,92vw);overflow-wrap:anywhere}
article+article{border-top:1px solid #dae5e7;padding-top:18px}
.output{display:flex;justify-content:space-between;gap:10px;background:#f3f8f7;padding:10px;border-radius:8px;margin-bottom:6px}
.output a{color:#087e77}
.history-grid{overflow:auto}
.history-grid .calendar-grid{min-width:880px}
.history-grid :deep(.calendar-event){cursor:pointer}
</style>
