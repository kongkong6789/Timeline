<script setup>
import {ref, computed, onMounted, onUnmounted, nextTick} from 'vue'
import {titleParts} from './people.js'
import {matches} from './timeline-search.js'
const props=defineProps({picker:Object,people:Array})
const emit=defineEmits(['close','pick'])
const panel=ref(),search=ref(),query=ref(''),active=ref(-1)
const people=props.people.map(p=>({...p,job:titleParts(p)[0]}))
const rows=computed(()=>{
 const result=people.filter(p=>matches(query.value,[p.name,p.department,p.title,p.titleEnglish]))
 result.sort((a,b)=>Number(b.id===props.picker.id)-Number(a.id===props.picker.id))
 if(matches(query.value,['未分配']))result.push({id:'',name:'未分配'})
 return result
})
function move(step){
 const n=rows.value.length
 if(!n)return
 active.value=active.value<0?(step>0?0:n-1):(active.value+step+n)%n
 nextTick(()=>panel.value?.querySelector('.active')?.scrollIntoView({block:'nearest'}))
}
function pick(e){
 if(e.isComposing)return
 const row=rows.value[Math.max(0,active.value)]
 if(row)emit('pick',row.id)
}
function position(){
 const r=props.picker.rect, el=panel.value
 const below=innerHeight-r.bottom-18,above=r.top-18
 const height=Math.min(420,Math.max(240,above,below),innerHeight-24)
 el.style.height=height+'px'
 el.style.left=Math.max(12,Math.min(r.left,innerWidth-el.offsetWidth-12))+'px'
 el.style.top=Math.max(12,Math.min(innerHeight-height-12,below>=height||below>=above?r.bottom+6:r.top-height-6))+'px'
}
onMounted(()=>{
 panel.value.showModal()
 position()
 search.value.focus()
 window.addEventListener('resize',position)
})
onUnmounted(()=>window.removeEventListener('resize',position))
</script>
<template>
 <dialog ref="panel" aria-label="选择负责人" @cancel.prevent="emit('close')" @click.self="emit('close')" @keydown.stop>
  <section>
   <header>
    <svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input ref="search" v-model="query" type="search" aria-label="搜索负责人" placeholder="搜索姓名、部门或职位" @input="active=-1" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter="pick">
   </header>
   <main>
    <button v-for="(p,i) in rows" :key="p.id" :class="{active:i===active}" :aria-pressed="p.id===picker.id" @click="emit('pick',p.id)">
     <i aria-hidden="true">{{p.id?p.name.slice(0,1):'−'}}</i>
     <span><strong>{{p.name}}</strong><small v-if="p.job" :title="p.job">{{p.job}}</small></span>
     <em v-if="p.department">{{p.department}}</em>
     <svg v-if="p.id===picker.id" viewBox="0 0 24 24"><path d="m5 12 5 5 10-11"/></svg>
    </button>
    <p v-if="!rows.length">没有匹配的人员</p>
   </main>
   <footer><span>{{people.length}} 位人员</span><button :disabled="!picker.name" @click="emit('pick','')">清除负责人</button></footer>
  </section>
 </dialog>
</template>
<style scoped>
dialog{position:fixed;inset:auto;width:min(344px,calc(100vw - 24px));max-width:none;max-height:none;margin:0;padding:0;overflow:hidden;color:#203446;border:1px solid #dce6eb;border-radius:16px;box-shadow:0 16px 54px #132f4826,0 3px 10px #132f480d}
dialog::backdrop{background:transparent}
section{display:flex;flex-direction:column;height:100%}
header,footer,main button{display:flex;align-items:center;gap:10px}
header{margin:12px 12px 8px;padding:0 11px;border-radius:10px;background:#f6f9fa;border:1px solid #e3ebee;color:#758996}
header:focus-within{border-color:#7bbfb6;background:#fff;box-shadow:0 0 0 3px #0085770c}
header input[type=search]{border:none;background:none;outline:none;box-shadow:none;height:38px;min-width:0;flex:1;padding:0;font-size:13px}
svg{width:17px;height:17px;flex:none;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
main{overflow:auto;flex:1;scrollbar-width:thin;scrollbar-color:#d6e0e5 transparent;padding:0 7px;overscroll-behavior:contain}
button{border:0;background:none;color:inherit}
main button{width:100%;text-align:left;border-radius:10px;padding:8px 10px;min-height:54px}
main button:hover,.active{background:#f3f6f9}
button[aria-pressed=true]{background:#eaf8f5;color:#00766d}
i{display:grid;place-items:center;width:33px;height:33px;flex:none;border-radius:50%;background:#e9eff9;color:#49679a;font-weight:600;font-size:13px;font-style:normal}
button:nth-child(3n+2) i{background:#f1edfc;color:#795ca5}
button:nth-child(3n) i,button[aria-pressed=true] i{background:#d6f1eb;color:#08776b}
main span{min-width:0;flex:1}
small,strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
strong{font-size:14px;font-weight:600}
small,em,footer,p{font-size:12px;color:#6c8091}
small{margin-top:2px}
em{font-style:normal;background:#f1f5f7;padding:3px 7px;border-radius:6px;max-width:36%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
footer{justify-content:space-between;padding:10px 16px;border-top:1px solid #eaf0f3}
footer button{color:#08776b;font-size:12px}
footer button:disabled{opacity:.45}
p{text-align:center;margin-top:40px}
</style>
