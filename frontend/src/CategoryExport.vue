<script setup>
import {computed, onMounted, ref} from 'vue'
const props=defineProps({format:String, options:Array, save:Function})
const emit=defineEmits(['close'])
const dialog=ref(null)
const busy=ref(false)
const selected=ref(props.options.filter(o=>o.checked).map(o=>o.id))
const count=computed(()=>props.options.reduce((n,o)=>n+(selected.value.includes(o.id)?o.count:0),0))
onMounted(()=>dialog.value.showModal())
async function submit(){
  if(!count.value||busy.value)return
  busy.value=true
  try {await props.save([...selected.value])}
  finally {busy.value=false;emit('close')}
}
</script>
<template>
 <dialog ref="dialog" aria-labelledby="export-title" @cancel.prevent="!busy && emit('close')" @keydown.stop>
  <form @submit.prevent="submit">
   <h2 id="export-title">导出 {{format}}</h2>
   <p>选择业务类别，保留当前搜索和负责人筛选。</p>
   <div class="tools">
    <strong>业务类别 · {{selected.length}} / {{options.length}}</strong>
    <button type="button" :disabled="busy" @click="selected=options.map(o=>o.id)">全选</button>
    <button type="button" :disabled="busy" @click="selected=[]">清空</button>
   </div>
   <div class="options">
    <label v-for="o in options" :key="o.id">
     <input type="checkbox" v-model="selected" :value="o.id" :disabled="busy">
     {{o.label}}<small>{{o.count}} 项</small>
    </label>
   </div>
   <p v-if="!options.length">没有匹配的事项，请调整筛选条件。</p>
   <footer>
    <span aria-live="polite">共 {{count}} 项</span>
    <button type="button" class="btn-line" :disabled="busy" @click="emit('close')">取消</button>
    <button class="btn" :disabled="!count||busy">{{busy?'生成中…':'确认导出'}}</button>
   </footer>
  </form>
 </dialog>
</template>
<style scoped>
dialog{margin:auto;border:0;border-radius:18px;padding:24px;width:min(460px,92vw);max-height:90dvh;color:#203547;box-shadow:0 24px 80px #162f4333}
dialog::backdrop{background:#13263466;backdrop-filter:blur(3px)}
h2{font-size:19px;margin:0}
p,small,footer span{font-size:13px;color:#637789}
.tools,footer,label{display:flex;align-items:center;gap:10px;font-size:14px}
.tools{margin:22px 0 12px}
strong,footer span{margin-right:auto}
.tools button{border:none;background:none;color:#087e77;cursor:pointer}
.options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr));gap:9px}
label{padding:12px;border:1px solid #dce5ea;border-radius:10px;cursor:pointer;overflow-wrap:anywhere}
label:has(:checked){background:#eff9f6;border-color:#9ccfc6;color:#08736b}
label input[type=checkbox]{width:16px;height:16px;accent-color:#087e77;margin:0;flex:none}
small{margin-left:auto;white-space:nowrap}
footer{border-top:1px solid #e6edef;margin-top:22px;padding-top:18px}
button:disabled{opacity:.5;cursor:default}
</style>
