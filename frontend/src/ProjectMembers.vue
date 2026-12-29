<script setup>
import {computed, ref, onMounted} from 'vue'
const props=defineProps({editor:Object,save:Function})
const emit=defineEmits(['close'])
const dialog=ref(), query=ref(''), busy=ref(false), error=ref('')
const roles=props.editor.roles.filter(r=>r.id!=='admin')
const grants=ref({...props.editor.grants})
const choices=props.editor.users.filter(u=>u.roleId!=='admin')
const rows=computed(()=>choices.filter(u=>[u.name,u.username,u.department].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const assigned=computed(()=>choices.filter(u=>grants.value[u.id]).length)

function setRole(user,role){
 grants.value[user.id]=role===user.roleId?'inherit':role
}
function toggle(user,checked){
 if(checked)grants.value[user.id]??='inherit'
 else delete grants.value[user.id]
}
async function submit(){
 busy.value=true
 try{
  await props.save(Object.fromEntries(choices.filter(u=>grants.value[u.id]).map(u=>[u.id,grants.value[u.id]])))
 }catch(e){error.value=e.message}
 finally{busy.value=false}
}
onMounted(()=>dialog.value.showModal())
const editable=computed(()=>rows.value.filter(u=>u.id!==props.editor.self))
const checkedCount=computed(()=>editable.value.filter(u=>grants.value[u.id]).length)
const all=computed(()=>editable.value.length>0 && checkedCount.value===editable.value.length)
function toggleAll(checked){
 for(const user of editable.value)toggle(user,checked)
}
function subtitle(u){
 return [u.department,u.username!==u.name?u.username:'',u.status==='停用'?'已停用':''].filter(Boolean).join(' · ')
}
</script>
<template>
 <dialog ref="dialog" aria-label="成员管理" @cancel.prevent="!busy && emit('close')">
  <header>
   <i><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-2q0-5 7-5t7 5v2M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6"/></svg></i>
   <div><h2>成员管理</h2><small :title="editor.name">{{editor.name}}</small></div>
   <button class="close" aria-label="关闭" :disabled="busy" @click="emit('close')">×</button>
  </header>
  <div class="search">
   <svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
   <input v-model="query" type="search" placeholder="搜索姓名、账号或部门" aria-label="搜索人员">
  </div>
  <div class="list">
   <div class="row head">
    <label><input type="checkbox" :checked="all" :indeterminate.prop="checkedCount>0&&!all" :disabled="busy||!editable.length" @change="toggleAll($event.target.checked)">
     {{query.trim()?'全选搜索结果':'全选'}} <b>{{rows.length}}</b>
    </label>
    <span>项目角色</span>
   </div>
   <div class="row" v-for="user in rows" :key="user.id" :class="{selected:grants[user.id]}">
    <label>
     <input type="checkbox" :checked="!!grants[user.id]" :disabled="busy||user.id===editor.self" @change="toggle(user,$event.target.checked)">
     <i class="avatar" aria-hidden="true">{{user.name.slice(0,1)}}</i>
     <span class="identity" :title="[user.name,subtitle(user)].filter(Boolean).join(' · ')">
      <strong>{{user.name}}</strong><small v-if="subtitle(user)">{{subtitle(user)}}</small>
     </span>
    </label>
    <select v-if="grants[user.id]" :value="grants[user.id] === 'inherit' ? user.roleId : grants[user.id]" @change="setRole(user,$event.target.value)" :aria-label="user.name+'的项目角色'" :disabled="busy||user.id===editor.self">

     <option v-for="r in roles" :key="r.id" :value="r.id">{{r.name}}</option>
     <option v-if="grants[user.id]===user.roleId" value="inherit">恢复默认角色</option>
    </select>
    <span v-else class="absent">未加入</span>
   </div>
   <p v-if="!rows.length">暂无匹配的人员</p>
  </div>
  <p role="alert" v-if="error">{{error}}</p>
  <footer><span aria-live="polite">已选 <b>{{assigned}}</b> 人</span><button class="btn-line" :disabled="busy" @click="emit('close')">取消</button><button class="btn" :disabled="busy" @click="submit">{{busy?'保存中…':'保存成员'}}</button></footer>
 </dialog>
</template>
<style scoped>
dialog{width:min(620px,95vw);max-width:95vw;max-height:92dvh;border:1px solid #e0e8ec;border-radius:20px;padding:0;color:#193542;margin:auto;box-shadow:0 22px 80px #10273233;--pad:24px}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:#10273161;backdrop-filter:blur(3px)}
header,footer,label,.search{display:flex;align-items:center;gap:12px}
header{padding:22px var(--pad) 18px}
header div,.identity,label{min-width:0}
h2{font-size:18px;margin:0}
small,strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
small{color:#677d8e;margin-top:3px;font-size:12px;font-weight:400}
i,.close{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:12px;background:#e3f5ef;color:#05766e;font-style:normal;font-weight:600}
.close{margin-left:auto;background:#f4f7f8;color:#51677a;border:none;font-size:21px;width:32px;height:32px;border-radius:9px}
.close:hover{background:#e6eef0}
svg{width:21px;height:21px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round}
.search{margin:0 var(--pad) 16px;position:relative}
.search svg{position:absolute;left:13px;width:17px;color:#8195a4}
.search input{width:100%;height:42px;border:1px solid #dce5ea;background:#f8fafb;border-radius:10px;padding:0 12px 0 39px;font-size:13px}
.list{margin:0 var(--pad);max-height:54dvh;overflow:auto;scrollbar-width:thin;border:1px solid #e3ebee;border-radius:12px;overscroll-behavior:contain}
.row{display:grid;grid-template-columns:minmax(0,1fr) 176px;align-items:center;gap:10px;min-height:64px;border-bottom:1px solid #edf2f4;font-size:14px;padding:7px 14px}
.row:last-child{border:0}
.row:hover{background:#f9fbfc}
.row.selected{background:#f0faf7}
.row.head{position:sticky;top:0;z-index:1;background:#f4f7f9;color:#52697b;font-size:12px;font-weight:600;min-height:40px}
.head span,.absent{text-align:center}
.absent{color:#8495a2;font-size:12px}
label{cursor:pointer;white-space:nowrap}
.avatar{width:34px;height:34px;border-radius:50%;font-size:13px;color:#536a82;background:#edf2f8}
.selected .avatar,b{color:#08766e;background:#d9f2eb}
b{padding:2px 7px;border-radius:7px}
input[type=checkbox]{accent-color:#087e77;width:16px;height:16px;flex:none;margin:0}
.row select{width:100%;min-width:0;height:35px;padding:0 10px;font-size:12px;color:#155c56;background:white;border:1px solid #cbe5df;border-radius:8px}
footer{padding:17px var(--pad);font-size:13px;color:#496175;gap:9px}
footer span{margin-right:auto}
p{text-align:center;color:#61798a;font-size:13px}
p[role=alert]{color:#b33939}
@media(max-width:520px){
 dialog{--pad:12px}
 .row{grid-template-columns:minmax(0,1fr) 148px;padding:7px 8px;gap:6px}
 .row select{padding:0 5px;font-size:11px}
 .avatar{display:none}
 label{gap:6px}
}
</style>

