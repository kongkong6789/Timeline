import { matches } from './timeline-search.js'
import { taskStatuses } from './task-status.js'
export function useTotalTimeline({ can, people, $, esc, iso, addDays, diff, toast, render, renderOverlay, saveState, refresh, nextTick, state }) {
let totalTimelineProjects=[];
const inlineContents=new WeakMap();
const showFullPlan=new Set();
const propagationHeadings={
 kicker:"CAMPAIGN PLAN",title:"传播策略",subtitle:"阶段规划与关键节点",
 category:"传播类别",channel:"渠道 / 触点",
};
const maxPropagationDays=366;
const earliestPropagationDate="1900-01-01";
const latestPropagationDate="2200-12-31";
const productionUI={tab:"tasks",projectId:"",search:"",modal:null};
const channels=[["MKT Owned", "微信"], ["MKT Owned", "集团抖音\n集团视频号\n集团微博"], ["MKT Owned", "集团小红书"], ["MKT Owned", "UGC官方互动"], ["MKT Owned", "IHG/GM/酒店员工"], ["MKT Owned", "Mini Program"], ["MKT Owned", "APP"], ["合作方", "线上渠道"], ["合作方", "星河旅馆上海站"], ["Offline Activation", "EVEN酒店"], ["PR Amplification", "新闻稿"], ["PR Amplification", "Owned Channel"], ["PR Amplification", "PR朋友圈"], ["PR Amplification", "媒体合作"], ["Development MKT Amplification", "微信"], ["Development MKT Amplification", "媒体合作"], ["Social Amplification", "娱乐营销号"], ["Social Amplification", "文化发声、\n生活方式种草、\n圈层共鸣"]];
const totalTimelineCategories = {"商务":["报价","合同"],"方案":["方案","文案"],"视频":["TVC","Social video"],"设计":["KV","海报","微信公众号长图文"],"线下物料":["大展板","Popup"],"周边物料":["实体周边","包材"],"传播":["小红书","抖音","视频号"]};
const categoryAliases=new Map(Object.entries({"商务部分": "商务", "策划文案": "方案", "策划方案": "方案", "传播部分": "传播"}));
const categoryLabelOf=name=>categoryAliases.get(name)||name;
const categoryOrder=Object.keys(totalTimelineCategories);
function categoryRank(name){
 const rank=categoryOrder.indexOf(categoryLabelOf(name));
 return rank<0?categoryOrder.length:rank;
}
const taskStatusStyle={"待确认":"review","进行中":"active","已完成":"done"};
function ttCurrentProject(){return totalTimelineProjects.find(p=>p.id===productionUI.projectId)||totalTimelineProjects[0]||null;}
function saveSelection(){
 try{localStorage.setItem("total-timeline-selected",productionUI.projectId);}catch{}
}
function ttSaveProjects(){saveSelection();saveState();}
function ttDateLabels(start,end){
 const out=[];let d=new Date((start||iso(new Date()))+"T12:00:00");
 const last=new Date((end||start||iso(new Date()))+"T12:00:00");
 if(Number.isNaN(d.getTime())||Number.isNaN(last.getTime())||d>last)return out;
 while(d<=last&&out.length<maxPropagationDays){
  out.push(`${d.getMonth()+1}.${d.getDate()}`);
  d.setDate(d.getDate()+1);
 }
 return out;
}

function ttCreateCategoryRows(){
 const rows=[];
 Object.entries(totalTimelineCategories).forEach(([category,items],ci)=>{
  items.forEach((subcategory,si)=>{
   rows.push({
    id:`TT-ROW-${String(ci+1).padStart(2,"0")}-${String(si+1).padStart(2,"0")}`,
    category,subcategory,publish:"",deadline:"",owner:"",detail:"",status:"待更新",sourceItems:[]
   });
  });
 });
 return rows;
}
function ttNewPropagationPlan(start){
 return {startDate:start,dates:ttDateLabels(start,start),strategy:[],rows:[]};
}
function ttNewProjectObject(name,brand,startDate,endDate){
 const start=startDate||iso(new Date()),end=endDate||addDays(start,13);
 return {
  id:"TT-"+Date.now()+"-"+Math.floor(Math.random()*1000),
  name,brand:brand||"",description:"",
  startDate:start,endDate:end,
  tasks:ttCreateCategoryRows(),
  propagation:ttNewPropagationPlan(start,end),
  isImported:false
 };
}
function ttCategoryClass(name){
 const map={"商务":"cat-business","方案":"cat-copy","商务部分":"cat-business","视频":"cat-video","设计":"cat-design","策划方案":"cat-copy","策划文案":"cat-copy","周边物料":"cat-merch","线下物料":"cat-offline","传播部分":"cat-social","传播":"cat-social"};
 return Object.hasOwn(map,name)?map[name]:"cat-default";
}
function ttBusinessCategories(project=ttCurrentProject()){
 const tasks=project?.tasks||[];
 const renamed=new Set(tasks.filter(task=>task.categoryTemplate&&task.categoryTemplate!==task.category).map(task=>task.categoryTemplate));
 return [...new Set([
  ...(project?.businessCategories??categoryOrder.filter(category=>![...renamed,...tasks.map(t=>t.category)].some(n=>categoryLabelOf(n)===category))),
  ...tasks.map(task=>task.category),
 ])].sort((a,b)=>categoryRank(a)-categoryRank(b));
}
function ttBusinessContents(category,project=ttCurrentProject()){
 const tasks=(project?.tasks||[]).filter(task=>task.category===category);
 return [...new Set(tasks.map(task=>task.subcategory))].filter(Boolean);
}
function ttNewTaskContents(category){
 const existing=ttBusinessContents(category);
 const standard=categoryLabelOf(category);
 return existing.length||!categoryOrder.includes(standard)?existing:totalTimelineCategories[standard];
}
function ttSaveLabel(category){
 const count=ttNewTaskContents(category).length;
 return count>1?`保存全部 ${count} 项`:"保存事项";
}
function ttContentSuggestions(category){
 return ttBusinessContents(category).map(v=>`<option value="${esc(v)}"></option>`).join("");
}
function ttIcon(key){
 const paths={
  list:"M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1",
  calendar:"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2",
  search:"M17 17l4 4M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  members:"M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M2 20v-2q0-5 7-5t7 5v2M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6",
  plus:"M12 5v14M5 12h14", close:"M6 6l12 12M6 18L18 6",
  edit:"M14 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M17 3l4 4-10 10-5 1 1-5Z",
  trash:"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  folder:"M2 7V5a1 1 0 0 1 1-1h6l3 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20",
  layers:"M12 3 2 8l10 5 10-5ZM2 12l10 5 10-5M2 16l10 5 10-5"
 };
 return `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
function ttCategoryDialog(modal){
 const project=ttCurrentProject(),campaign=productionUI.tab==="propagation";
 const names=campaign?[...new Set(project.propagation.rows.map(r=>r.category))]:ttBusinessCategories(project);
 const categoryLabel=campaign?"传播类别":"业务类别";
 const itemLabel=campaign?"渠道 / 触点":"交付内容";
 const {name:current,draft}=modal;
 const editing=current!==undefined;
 const title=(draft?(editing?"编辑":"新增"):"管理")+categoryLabel;
 const icon=ttIcon;
 let body;
 if(draft){
  body=`<div class="tt-category-fields">
   <label class="field">类别名称<input type="text" id="ttCategoryName" ${editing?'placeholder="输入类别名称"':'autocomplete="off" placeholder="输入新类别或搜索已有类别"'} value="${esc(campaign?draft.name:categoryLabelOf(draft.name))}"></label>
   ${editing?"":`<div class="tt-category-options" role="group" aria-label="已有类别">
    ${names.map(n=>{
     const label=campaign?n:categoryLabelOf(n);
     return `<button type="button" data-action="tt-pick-category" data-name="${esc(label)}" aria-pressed="${label===draft.name}" ${matches(draft.name,[label])?"":"hidden"}>${esc(label)}</button>`;
    }).join("")}
   </div>`}
   <div class="tt-content-head"><strong>${itemLabel}</strong><span class="tt-category-count">${draft.rows.length}</span>
    <button data-action="tt-add-content">${icon("plus")}新增${campaign?"渠道":"内容"}</button></div>
   <div class="tt-content-list">${draft.rows.map((row,i)=>`
    <div class="tt-content-row">
     <small>${String(i+1).padStart(2,"0")}</small>
     ${campaign?`<textarea class="tt-channel-input" rows="1" data-content-index="${i}" aria-label="渠道或触点 ${i+1}" placeholder="输入渠道或触点">${esc(row.value)}</textarea>`:`
     <div class="tt-content-inputs"><input type="text" data-content-index="${i}" aria-label="交付内容 ${i+1}" value="${esc(row.value)}" placeholder="交付类型">
     <input type="text" data-batch-index="${i}" aria-label="具体名称 ${i+1}" value="${esc(row.batch)}" placeholder="具体名称及规格（选填）"></div>`}
     <button class="tt-icon-btn tt-remove" data-action="tt-remove-content" data-index="${i}" title="删除${itemLabel}" aria-label="删除${itemLabel} ${i+1}">${icon("trash")}</button>
    </div>`).join("")||'<div class="tt-category-empty">暂无内容</div>'}</div></div>
   <div class="tt-category-footer"><button class="btn-line" data-action="tt-categories">取消</button>
    <button class="btn" data-action="tt-save-category">${editing?"保存修改":ttCategorySaveLabel(draft.name)}</button></div>`;
 }else{
  body=`<div class="tt-category-list">${names.map(name=>{
   const contents=campaign?project.propagation.rows.filter(r=>r.category===name).map(r=>r.channel):ttBusinessContents(name);
   const template=campaign?name:project.tasks.find(t=>t.category===name)?.categoryTemplate||name;
   return `<div class="tt-category-row">
    <span class="tt-folder ${ttCategoryClass(template)}">${icon("folder")}</span>
    <div class="tt-category-info"><strong>${esc(campaign?name:categoryLabelOf(name))}</strong><span class="tt-category-count">${contents.length}</span>
     <small>${contents.map(esc).join("  ·  ")||"暂无内容"}</small></div>
    <button class="tt-icon-btn" data-action="tt-rename-category" data-name="${esc(name)}" aria-label="编辑${esc(name)}" title="编辑类别与${itemLabel}">${icon("edit")}</button>
    <button class="tt-icon-btn tt-remove" data-action="tt-remove-category" data-name="${esc(name)}" aria-label="删除${esc(name)}" title="删除类别及其全部${itemLabel}和排期">${icon("trash")}</button>
   </div>`;
  }).join("")||'<div class="tt-category-empty">暂无类别</div>'}</div>`;
 }
 return `<div class="dialog-back tt-dialog-back" data-action="tt-close-modal"><section role="dialog" aria-modal="true" aria-labelledby="ttCategoryTitle" class="dialog tt-dialog tt-category-dialog" data-action="stop">
  <div class="tt-category-header">
   <span class="tt-category-symbol">${icon(draft?"edit":"layers")}</span><h2 id="ttCategoryTitle">${title}</h2>
   ${!draft?`<button class="btn" data-action="tt-new-category">${icon("plus")}新增类别</button>`:""}
   <button class="tt-icon-btn" data-action="tt-close-modal" aria-label="关闭">${icon("close")}</button>
  </div>${body}</section></div>`;
}
function ttCategorySaveLabel(name){
 if(productionUI.tab==="propagation")return ttCurrentProject().propagation.rows.some(r=>r.category===name.trim())?"追加渠道":"保存类别";
 return ttBusinessCategories().some(n=>categoryLabelOf(n)===categoryLabelOf(name.trim()))?"追加交付内容":"保存并新增排期";
}
function ttSaveCategory(project,previous,name,rows){
 const names=ttBusinessCategories(project);
 name=names.find(n=>categoryLabelOf(n)===categoryLabelOf(name))||categoryLabelOf(name);
 if(!name||name==="all"){toast("请输入有效的类别名称");return false;}
 const creating=previous===undefined;
 if(!creating&&name!==previous&&names.includes(name)){toast("该业务类别已存在");return false;}
 if(previous!==undefined&&!names.includes(previous))return false;
 const existing=creating?[]:project.tasks.filter(task=>task.category===previous);
 if(rows){
  if(!rows.length&&previous===undefined){toast("请至少新增一项交付内容");return false;}
  const blank=rows.findIndex(row=>!row.value.trim());
  if(blank>=0){
   toast("请填写交付内容或移除空行");
   $(`[data-content-index="${blank}"]`)?.focus();
   return false;
  }
  const kept=new Map(rows.filter(row=>row.id).map(row=>[row.id,row]));
  const removed=existing.filter(task=>!kept.has(task.id));
  if(removed.length&&!confirm(`确定删除以下 ${removed.length} 项交付内容及对应排期？
${removed.map(task=>[task.subcategory,task.batch].filter(Boolean).join(" · ")).join("、")}`))return false;
  const template=project.tasks.find(task=>task.category===(previous??name))?.categoryTemplate||previous||name;
  const added=rows.filter(row=>!row.id).map((row,i)=>({
   id:`TT-TASK-${Date.now()}-${i}`,category:name,categoryTemplate:template,subcategory:row.value.trim(),batch:row.batch.trim(),
   publish:"",deadline:"",owner:"",detail:"",status:taskStatuses[0],sourceItems:[]
  }));
  project.tasks=project.tasks.filter(task=>!removed.includes(task));
  for(const task of existing){
   const row=kept.get(task.id);
   if(!row)continue;
   task.subcategory=row.value.trim();
   if(row.batch.trim()!==(task.batch||"")){
    task.detail=ttNodeText(task);
    task.batch=row.batch.trim();
   }
  }
  project.tasks.push(...added);
  if(added.length){
   productionUI.search="";
  }
 }
 if(creating){
  if(!names.includes(name))names.push(name);
 }else if(previous!==name){
  names[names.indexOf(previous)]=name;
  for(const task of existing){
   task.categoryTemplate??=previous;
   task.category=name;
  }
 }
 project.businessCategories=names;
 ttSaveProjects();
 return true;
}
function ttSaveChannels(plan,previous,name,draft){
 if(!name){toast("请输入传播类别名称");return false;}
 const editing=previous!==undefined;
 const source=editing?previous:name;
 const group=plan.rows.filter(row=>row.category===source);
 if(editing&&source!==name&&plan.rows.some(row=>row.category===name)){
  toast("该传播类别已存在");return false;
 }
 if(!draft.length&&!editing){toast("请至少添加一个渠道");return false;}
 const used=new Set(editing?[]:group.map(r=>r.channel.trim()));
 const next=editing?[]:group.slice();
 for(const entry of draft){
  const channel=entry.value.trim();
  if(!channel||used.has(channel)){toast(channel?"同一类别下渠道名称不能重复":"请填写渠道名称");return false;}
  used.add(channel);
  const old=entry.original;
  next.push({
   ...(old||{cells:plan.dates.map(()=>({text:"",span:1}))}),
   category:name,channel,categoryTemplate:old?.categoryTemplate||group[0]?.categoryTemplate||source
  });
 }
 const kept=new Set(draft.map(entry=>entry.original));
 const populated=editing?group.filter(row=>!kept.has(row)&&row.cells.some(cell=>cell.text.trim())):[];
 if(populated.length&&!confirm(`以下渠道已有排期，确定一起删除吗？
${populated.map(row=>row.channel).join("、")}`))return false;
 const index=plan.rows.indexOf(group[0]);
 const rest=plan.rows.filter(row=>row.category!==source);
 rest.splice(index<0?rest.length:index,0,...next);
 plan.rows=rest;
 return true;
}
function ttCategoryAction(action,el){
 const project=ttCurrentProject(),modal=productionUI.modal;
 if(!project)return;
 const name=el.dataset.name;
 const campaign=productionUI.tab==="propagation";
 if(action==="tt-categories"){ttOpenModal({type:"categories"});return;}
 if(action==="tt-new-category"||action==="tt-rename-category"){
  const rows=campaign?project.propagation.rows.filter(row=>row.category===name).map(row=>({original:row,value:row.channel})):
   project.tasks.filter(task=>task.category===name).map(task=>({id:task.id,value:task.subcategory,batch:task.batch||""}));
  if(!rows.length)rows.push({value:"",batch:""});
  ttOpenModal({type:"categories",name,draft:{name:name||"",rows}});
  nextTick(()=>$("#ttCategoryName")?.select());
  return;
 }
 if(modal?.type!=="categories")return;
 if(action==="tt-add-content"||action==="tt-remove-content"){
  const rows=modal.draft.rows;
  if(action==="tt-add-content")rows.push({value:"",batch:""});
  else rows.splice(Number(el.dataset.index),1);
  renderOverlay();
  if(action==="tt-add-content")nextTick(()=>$(`[data-content-index="${rows.length-1}"]`)?.focus());
  return;
 }
 if(campaign){
  const deleting=action==="tt-remove-category";
  if(!ttSaveChannels(project.propagation,deleting?name:modal.name,deleting?name:modal.draft.name.trim(),deleting?[]:modal.draft.rows))return;
  ttSaveProjects();
  render();
  ttOpenModal({type:"categories"});
  return;
 }
 if(action==="tt-save-category"){
  if(!ttSaveCategory(project,modal.name,modal.draft.name.trim(),modal.draft.rows))return;
 }else if(action==="tt-remove-category"){
  const names=ttBusinessCategories(project);
  if(!names.includes(name))return;
  project.businessCategories=names.filter(n=>n!==name);
  project.tasks=project.tasks.filter(task=>task.category!==name);
  ttSaveProjects();
 }
 ttRefreshTaskTable();
 ttOpenModal({type:"categories"});
}

function ttNodeText(task){
 const detail=task?.detail||"";
 // Older imports also stored the batch title on the first line.
 if(!task?.batch||detail.split(/\r?\n/,1)[0]!==task.batch)return detail;
 return detail.slice(task.batch.length).replace(/^\r?\n/,"");
}
function ttTaskMatches(task){
 const q=(productionUI.search||"").trim().toLowerCase();
 if(state.mineOnly&&(!state.personId||task.ownerId!==state.personId))return false;
 if(!q)return true;
 return matches(q,[categoryLabelOf(task.category),task.category,task.subcategory,task.batch,task.publish,task.deadline,people.get(task.ownerId)?.name||task.owner,task.detail,task.status,...Object.values(task.daily||{})]);
}


function propagationStart(project){
 return project.propagation.startDate||project.startDate;
}
function propagationRange(project){
 const start=propagationStart(project);
 const saved=project.propagation.displayRange;
 if(saved&&!showFullPlan.has(project.id))return saved;
 return {start,end:addDays(start,project.propagation.dates.length-1)};
}
function propagationDateLabel(start,offset){
 const [,month,day]=addDays(start,offset).split("-");
 return `${Number(month)}.${Number(day)}`;
}
function extendPropagation(project,firstOffset,lastOffset){
 const plan=project.propagation,start=propagationStart(project);
 const before=Math.max(0,-firstOffset),after=Math.max(0,lastOffset-plan.dates.length+1);
 if(!before&&!after)return 0;
 if(before+plan.dates.length+after>maxPropagationDays){
  toast(`保存后传播规划不能超过 ${maxPropagationDays} 天`);
  return null;
 }
 const labels=(length,offset)=>Array.from({length},(_,index)=>propagationDateLabel(start,offset+index));
 plan.dates=[...labels(before,-before),...plan.dates,...labels(after,plan.dates.length)];
 plan.startDate=addDays(start,-before);
 for(const phase of plan.strategy)phase.startOffset+=before;
 const blanks=length=>Array.from({length},()=>({span:1,text:""}));
 for(const row of plan.rows)row.cells=[...blanks(before),...row.cells,...blanks(after)];
 return before;
}

function pageProduction(){
 const project=ttCurrentProject();
 if(!project)return `<div class="empty">暂无总TIMELINE项目。 <button class="btn" data-action="tt-new-project">${ttIcon("plus")}新建项目</button></div>`;
 const tasks=project.tasks||[];
 const filtered=tasks.filter(t=>ttTaskMatches(t));
 const active=tasks.filter(t=>t.status==="进行中").length;
 const done=tasks.filter(t=>t.status==="已完成").length;
 const controls=`
  <div class="production-tools tt-task-tools">
   <div class="tt-sheet-title"><span>${ttIcon("list")}</span>任务排期<small aria-live="polite">${filtered.length===tasks.length?tasks.length:filtered.length+" / "+tasks.length}</small></div>
   <div class="production-search-wrap">${ttIcon("search")}<input aria-label="搜索任务排期" id="totalTimelineSearch" type="search" placeholder="搜索任务、负责人或时间" value="${esc(productionUI.search)}"></div>
   <div class="tt-task-actions">
    <button class="btn-line" data-action="tt-categories">${ttIcon("layers")}管理类别</button>
    <button class="btn tt-add-btn" data-action="tt-add-task">${ttIcon("plus")}新增事项</button>
   </div>
  </div>`;
 const stats=`
  <div class="production-stats">
   <div class="production-stat"><span>业务条目</span><strong>${tasks.length}</strong><small>按业务类别与二级内容配置</small></div>
   <div class="production-stat"><span>进行中</span><strong>${active}</strong><small>按事项状态统计</small></div>
   <div class="production-stat"><span>已完成</span><strong>${done}</strong><small>按事项状态统计</small></div>
  </div>`;
 const taskContent=renderTotalTimelineTaskTable(project,filtered);
 return `<div class="production-page total-timeline-page">
  <div class="production-page-head">
   <div><div class="eyebrow">TOTAL TIMELINE WORKSPACE</div><h1>总TIMELINE</h1></div>
   <div class="tt-project-tools">
    ${can("production","manage",project.id)?`<button class="btn-line" data-action="total-members">${ttIcon("members")}成员管理</button>`:""}
    <button class="btn tt-project-new" data-action="tt-new-project">${ttIcon("plus")}新建项目</button>
   </div>
  </div>
  ${stats}
  <section class="panel production-panel">
   <div class="production-panel-top">
    ${controls}
   </div>
   <div class="production-sheet-wrap timeline-sheet-wrap">${taskContent}</div>
  </section>
 </div>`;
}






function byWeek(project){
 const [year,month,day]=project.startDate.split("-").map(Number);
 const limit=new Date(year,month+1,1,12);
 limit.setDate(Math.min(day,new Date(year,month+2,0).getDate()));
 return project.endDate>iso(limit);
}
function renderTotalTimelineTaskTable(project,rows,includeDaily=true){
 const plans=new Map(project.tasks.map(t=>{
  const entries={...t.daily};
  if(!t.daily){
   for(const line of (t.detail||"").split(/\r?\n/)){
    const m=line.match(/^\s*(预计)?\s*(\d{4}-\d{2}-\d{2})\s+(.+)/);
    if(m)entries[m[2]]=[entries[m[2]],(m[1]||"")+m[3]].filter(Boolean).join("、");
   }
  }
  if(t.deadline)entries[t.deadline]||="制作截止";
  if(t.publish)entries[t.publish]||="上线";
  return [t,entries];
 }));
 const occupied=new Set([...plans.values()].flatMap(Object.keys));
 const weekly=byWeek(project);
 const days=[];
 const length=includeDaily?diff(project.startDate,project.endDate)+1:0;
 for(let i=0;i<length;){
  const day=addDays(project.startDate,i);
  const count=weekly?Math.min(7-new Date(day+"T12:00:00").getDay(),length-i):1;
  const dates=Array.from({length:count},(_,j)=>addDays(day,j));
  const end=dates.at(-1);
  const empty=!dates.some(d=>occupied.has(d));
  if(empty&&days.at(-1)?.empty)days.at(-1).end=end;
  else days.push({day,end,empty,dates:empty?[]:dates});
  i+=count;
 }
 const label=day=>day.slice(5).replace("-",".");
 const headers=days.map(({day,end})=>`<th class="tt-day" title="${esc(day)} – ${esc(end)}">${label(day)}${day===end?"":"–"+label(end)}</th>`).join("");
 if(!rows.length)return `<div class="tt-empty-state"><div class="tt-empty-icon">▤</div><strong>没有符合筛选条件的事项</strong><p>试试调整搜索词或类别筛选。</p></div>`;
 const categories=ttBusinessCategories(project);
 const ordered=rows.slice().sort((a,b)=>{
  const ci=categories.indexOf(a.category)-categories.indexOf(b.category);
  if(ci!==0)return ci;
  const contents=ttBusinessContents(a.category,project);
  return contents.indexOf(a.subcategory)-contents.indexOf(b.subcategory);
 });
 const ownerMarkup=value=>{
  const text=String(value||"").trim();
  if(!text)return `<span class="tt-muted-dash">—</span>`;
  return `<div class="tt-owner-note">${esc(text).replace(/\r?\n/g,"<br>")}</div>`;
 };
 const editAttrs=(t,field)=>`data-tt-edit-id="${esc(t.id)}" data-tt-edit-field="${field}" title="双击编辑"`;
 let body="";
 ordered.forEach((t,i)=>{
  const prev=ordered[i-1];
  const first=!prev||prev.category!==t.category;
  let span=1;
  if(first){for(let j=i+1;j<ordered.length&&ordered[j].category===t.category;j++)span++;}
  body+="<tr>";
  if(first)body+=`<td class="tt-cat-cell tt-editable-cell ${ttCategoryClass(t.categoryTemplate||t.category)}" data-tt-label="business" data-tt-label-id="${esc(t.id)}" title="双击编辑业务类别" rowspan="${span}"><span>${esc(categoryLabelOf(t.category))}</span></td>`;
  const nodes=ttNodeText(t);
  body+=`<td class="tt-subcat-cell tt-editable-cell" ${editAttrs(t,"subcategory")}><strong>${esc(t.subcategory||"待选择")}</strong>${t.batch?`<span class="tt-batch-name" title="双击编辑名称">${esc(t.batch)}</span>`:""}</td>`;
  body+=`<td class="tt-date-cell tt-editable-cell" ${editAttrs(t,"publish")}>${t.publish?`<span class="tt-date-value">${esc(t.publish).replace(/\r?\n/g,"<br>")}</span>`:`<span class="tt-muted-dash">—</span>`}</td>`;
  body+=`<td class="tt-deadline-cell tt-editable-cell" ${editAttrs(t,"deadline")}>${t.deadline?`<span class="tt-deadline-value">${esc(t.deadline).replace(/\r?\n/g,"<br>")}</span>`:`<span class="tt-muted-dash">—</span>`}</td>`;
  body+=`<td class="tt-owner-cell tt-editable-cell" ${editAttrs(t,"owner")}>${ownerMarkup(people.get(t.ownerId)?.name||t.owner)}</td>`;
  body+=`<td class="tt-detail-cell tt-editable-cell" ${editAttrs(t,"detail")}>${nodes?`<div class="detail-lines">${esc(nodes).replace(/\r?\n/g,"<br>")}</div>`:`<span class="tt-muted-dash">—</span>`}</td>`;
  body+=`<td class="tt-status-cell tt-editable-cell" ${editAttrs(t,"status")}><span class="tt-status tt-status-${taskStatusStyle[t.status]||"pending"}">${esc(t.status||"待更新")}</span></td>`;
  for(const {dates} of days){
   const entries=plans.get(t);
   const action=dates.filter(d=>entries[d]).map(d=>esc((weekly?label(d)+" ":"")+entries[d])).join("<br>");
   body+=`<td class="tt-day${action?" scheduled":""}">${action}</td>`;
  }
  body+="</tr>";
 });
 return `<div class="production-table-scroll tt-task-scroll"><table class="production-table tt-task-table${weekly&&days.length?" tt-weekly":""}" style="min-width:${1220+days.length*(weekly?210:108)}px"><thead><tr>
  <th class="tt-cat-head">业务类别</th><th class="tt-subcat-head">交付内容</th><th class="tt-publish-head">上线时间</th><th class="tt-deadline-head">制作 Deadline</th><th class="tt-owner-head">负责人</th><th class="tt-detail-head">细化时间 / 节点</th><th class="tt-status-head">状态</th>${headers}
 </tr></thead><tbody>${body}</tbody></table></div>`;
}

function ttPropagationCategoryClass(name){
 const map={
  "MKT Owned":"cat-owned","合作方":"cat-partner","Offline Activation":"cat-offline",
  "PR Amplification":"cat-pr","Development MKT Amplification":"cat-dev",
  "Social Amplification":"cat-social"
 };
 return map[name]||"cat-default";
}
function renderTotalTimelinePropagation(project,range=propagationRange(project),channels){
 const data=project.propagation||{dates:[],strategy:[],rows:[]};
 const totalDateCols=data.dates.length;
 const startDate=propagationStart(project);
 const visibleStart=diff(startDate,range.start);
 const visibleEnd=diff(startDate,range.end)+1;
 const dateLabels=Array.from({length:visibleEnd-visibleStart},(_,index)=>{
  const offset=visibleStart+index;
  return data.dates[offset]??propagationDateLabel(startDate,offset);
 });
 const clippedSpan=(start,end)=>Math.max(0,Math.min(end,visibleEnd)-Math.max(start,visibleStart));
 const rows=channels?channels.map(c=>c.row):data.rows||[];
 const leftCols=`<colgroup><col class="pm-cat-col"><col class="pm-channel-col">${dateLabels.map(()=>'<col class="pm-date-col">').join("")}</colgroup>`;
 const phases=data.strategy||[];
 const heading=(key,tag,css,attributes="")=>`<${tag} class="${css}" data-tt-heading="${key}" title="双击编辑" ${attributes}>${esc(data.headings?.[key]??propagationHeadings[key])}</${tag}>`;
 let strategyCells=`<th class="pm-strategy-label" colspan="2">${heading("kicker","span","pm-strategy-kicker")}${heading("title","strong","")}${heading("subtitle","small","")}</th>`;
 function strategyGap(start,end){
  const span=clippedSpan(start,end);
  return Array.from({length:span},(_,i)=>{
   const offset=Math.max(start,visibleStart)+i;
   return `<th class="pm-strategy-empty tt-strategy-editable" data-tt-strategy-index="-1" data-tt-strategy-offset="${offset}" title="${addDays(startDate,offset)} · 双击新增策略"></th>`;
  }).join("");
 }
 let cursor=Math.min(visibleStart,0);
 phases.forEach((phase,index)=>{
  strategyCells+=strategyGap(cursor,phase.startOffset);
  const end=phase.startOffset+phase.span;
  const span=clippedSpan(phase.startOffset,end);
  if(span)strategyCells+=`<th class="pm-strategy-phase phase-${(index%5)+1} tt-strategy-editable" data-tt-strategy-index="${index}" data-tt-strategy-offset="${phase.startOffset}" title="双击编辑策略内容" colspan="${span}"><span>${esc(phase.text).replace(/\r?\n/g,"<br>")}</span></th>`;
  cursor=end;
 });
 strategyCells+=strategyGap(cursor,visibleEnd);
 const strategyRow=`<tr class="pm-strategy-row">${strategyCells}</tr>`;
 const dateRow=`<tr class="pm-date-row">${heading("category","th","pm-cat-head",'scope="col"')}${heading("channel","th","pm-channel-head",'scope="col"')}${dateLabels.map(d=>`<th class="${d==="后续"?"pm-after-head":""} pm-readonly" aria-readonly="true" data-readonly="true" title="日期表头为只读">${esc(d)}</th>`).join("")}</tr>`;
 function extraCells(rowIndex,first,last){
  let cells="";
  for(let offset=first;offset<last;offset++){
   cells+=`<td class="pm-content tt-prop-editable" data-tt-prop-row="${rowIndex}" data-tt-prop-offset="${offset}" title="双击编辑"><span class="pm-empty-cell">·</span></td>`;
  }
  return cells;
 }
 let body="";
 rows.forEach((r,i)=>{
  const rowIndex=channels?channels[i].index:i;
  const isCatStart=i===0||rows[i-1].category!==r.category;
  let catSpan=1;
  if(isCatStart){for(let j=i+1;j<rows.length&&rows[j].category===r.category;j++)catSpan++;}
  body+="<tr>";
  if(isCatStart)body+=`<td class="pm-category ${ttPropagationCategoryClass(r.categoryTemplate||r.category)}" data-tt-label="propagation-category" data-tt-label-id="${rowIndex}" title="双击编辑传播类别" rowspan="${catSpan}"><span>${esc(r.category)}</span></td>`;
  body+=`<td class="pm-channel" data-tt-label="channel" data-tt-label-id="${rowIndex}" title="双击编辑渠道 / 触点"><span class="pm-channel-mark"></span><strong>${esc(r.channel)}</strong></td>`;
  body+=extraCells(rowIndex,visibleStart,Math.min(0,visibleEnd));
  let dateOffset=0;
  (r.cells||[]).forEach((c,cellIndex)=>{
   const start=dateOffset;
   dateOffset+=c.span;
   const span=clippedSpan(start,dateOffset);
   if(!span)return;
   const after=c.text&&data.dates[dateOffset-1]==="后续"?"pm-after-cell":"";
   body+=`<td colspan="${span}" class="pm-content tt-prop-editable ${after} ${c.text?"has-content":""}" data-tt-prop-row="${rowIndex}" data-tt-prop-cell="${cellIndex}" title="双击编辑">${c.text?`<span>${esc(c.text).replace(/\r?\n/g,"<br>")}</span>`:`<span class="pm-empty-cell">·</span>`}</td>`;
  });
  body+=extraCells(rowIndex,Math.max(totalDateCols,visibleStart),visibleEnd);
  body+="</tr>";
 });
 return `<div class="production-table-scroll propagation-scroll"><table class="production-table propagation-table">${leftCols}<thead>${strategyRow}${dateRow}</thead><tbody>${body}</tbody></table></div>`;
}

function ttFormHeader(title,icon){
 return `<header class="tt-form-header">
  <span>${ttIcon(icon)}</span><h2 id="ttFormTitle">${title}</h2>
  <button type="button" aria-label="关闭" data-action="tt-close-modal">${ttIcon("close")}</button>
 </header>`;
}
function ttModalMarkup(){
 const modal=productionUI.modal;
 if(!modal)return "";
 if(modal.type==="strategy"){
  const editing=modal.index>=0;
  return `<div class="dialog-back tt-dialog-back" data-action="tt-close-modal">
   <section class="dialog tt-dialog" role="dialog" aria-modal="true" aria-labelledby="ttStrategyTitle" data-action="stop">
    <div class="panel-head"><h2 id="ttStrategyTitle">${editing?"编辑":"新增"}传播策略</h2></div>
    <label class="field">策略内容<textarea id="ttStrategyText" rows="3">${esc(modal.text)}</textarea></label>
    <div class="grid-2">
     <label class="field">开始日期<input type="date" id="ttStrategyStart" value="${modal.start}" min="${earliestPropagationDate}" max="${latestPropagationDate}" required></label>
     <label class="field">结束日期<input type="date" id="ttStrategyEnd" value="${modal.end}" min="${earliestPropagationDate}" max="${latestPropagationDate}" required></label>
    </div>
    <p role="alert" id="ttStrategyError" style="color:#b42318"></p>
    <div class="tt-modal-actions">
     ${editing?'<button class="btn-danger" data-action="tt-delete-strategy">删除策略</button>':"<span></span>"}
     <div class="toolbar"><button class="btn-line" data-action="tt-close-modal">取消</button><button class="btn" data-action="tt-save-strategy">保存</button></div>
    </div>
   </section></div>`;
 }
 if(modal.type==="categories")return ttCategoryDialog(modal);
 if(modal.type==="project"){
  const project=modal.mode==="edit"?ttCurrentProject():null;
  return `<div class="dialog-back tt-dialog-back" data-action="tt-close-modal"><section class="dialog tt-dialog tt-form" role="dialog" aria-modal="true" aria-labelledby="ttFormTitle" data-action="stop">
   ${ttFormHeader(project?"编辑项目":"新建总 TIMELINE 项目","folder")}
   <div class="tt-form-body">
    <label class="field">项目名称<input type="text" id="ttProjectName" value="${esc(project?.name||"")}" placeholder="输入项目名称"></label>
    <label class="field">品牌 / 客户<input type="text" id="ttProjectBrand" value="${esc(project?.brand||"")}" placeholder="输入品牌或客户名称"></label>
    <label class="field">开始日期<input id="ttProjectStart" type="date" value="${esc(project?.startDate||iso(new Date()))}"></label>
    <label class="field">结束日期<input id="ttProjectEnd" type="date" value="${esc(project?.endDate||addDays(iso(new Date()),13))}"></label>
   <label class="field tt-form-wide">项目说明<textarea id="ttProjectDescription" placeholder="填写项目背景或说明">${esc(project?.description||"")}</textarea></label>
   </div>
   <div class="tt-modal-actions">${project?`<button class="btn-danger" data-action="tt-delete-project">删除项目</button>`:""}<div class="toolbar"><button class="btn-line" data-action="tt-close-modal">取消</button><button class="btn" data-action="tt-save-project">${project?"保存设置":"创建项目"}</button></div></div>
  </section></div>`;
 }
 if(modal.type==="task"){
  const p=ttCurrentProject();
  const task=modal.id?(p?.tasks||[]).find(t=>t.id===modal.id):null;
  const choices=ttBusinessCategories(p);
  if(!task){
   for(const standard of categoryOrder){
    if(!choices.some(c=>categoryLabelOf(c)===standard))choices.push(standard);
   }
   choices.sort((a,b)=>categoryRank(a)-categoryRank(b));
  }
  const cat=task?.category||choices[0];
  return `<div class="dialog-back tt-dialog-back" data-action="tt-close-modal"><section class="dialog tt-dialog tt-form" role="dialog" aria-modal="true" aria-labelledby="ttFormTitle" data-action="stop">
   ${ttFormHeader(task?"编辑排期条目":"新增排期条目","calendar")}
   <div class="tt-form-body">
    <label class="field">业务类别<select id="ttTaskCategory">${choices.map(c=>`<option value="${esc(c)}" ${cat===c?"selected":""}>${esc(categoryLabelOf(c))}</option>`).join("")}</select></label>
    <label class="field">上线时间<input type="text" id="ttTaskPublish" value="${esc(task?.publish||"")}" placeholder="例如：2026-12-20"></label>
    <label class="field">负责人<select id="ttTaskOwner">${people.ownerOptions(task)}</select></label>
    <label class="field">状态<select id="ttTaskStatus">${taskStatuses.map(v=>`<option value="${v}" ${(task?.status||"待更新")===v?"selected":""}>${v}</option>`).join("")}</select></label>
   <label class="field tt-form-wide">细化时间 / 节点<textarea id="ttTaskDetail" rows="5" placeholder="每行填写一个时间节点">${esc(ttNodeText(task))}</textarea></label>
   </div>
   <div class="tt-modal-actions">${task?`<button class="btn-danger" data-action="tt-delete-task" data-id="${esc(task.id)}">删除事项</button>`:""}<div class="toolbar"><button class="btn-line" data-action="tt-close-modal">取消</button><button class="btn" data-action="tt-save-task" data-id="${esc(task?.id||"")}">${task?"保存事项":ttSaveLabel(cat)}</button></div></div>
  </section></div>`;
 }

 return "";
}
function ttOpenModal(modal){productionUI.modal=modal;renderOverlay();}
function ttCloseModal(){productionUI.modal=null;renderOverlay();}
function ttCreateProject(name,brand,start,end,description){
 const p=ttNewProjectObject(name,brand,start,end);
 p.description=description||"";
 totalTimelineProjects.push(p);
 productionUI.projectId=p.id;
 productionUI.tab="tasks";
 productionUI.search="";
 ttSaveProjects();
 return p;
}
function ttFinishPropagationCellEdit(editor,save=true){
 editor.dataset.finished="1";
 if(!save)return;
 const project=ttCurrentProject();
 const row=project?.propagation.rows[Number(editor.dataset.rowIndex)];
 if(!row)return;
 const cellIndex=Number(editor.dataset.cellIndex);
 const original=row.cells[cellIndex];
 const start=original
  ?row.cells.slice(0,cellIndex).reduce((sum,cell)=>sum+cell.span,0)
  :Number(editor.dataset.dateOffset);
 const value=editor.value.trim();
 const duration=editor.parentElement.querySelector(".tt-prop-duration");
 const span=duration.valueAsNumber;
 if(!original&&!value)return;
 if(!Number.isInteger(span)||span<1||span>maxPropagationDays){
  toast(`请输入 1 至 ${maxPropagationDays} 天的持续天数`);return;
 }
 if(value===(original?.text||"")&&span===original?.span)return;
 const end=start+span;
 const originalEnd=start+(original?.span||0);
 let offset=0;
 for(const cell of row.cells){
  const next=offset+cell.span;
  if(cell!==original&&offset<end&&next>start&&cell.text.trim()&&cell.text.trim()!==value){
   toast("合并范围内已有不同内容，请缩短持续天数或先调整相邻内容");
   return;
  }
  offset=next;
 }
 const shift=extendPropagation(project,start,end-1);
 if(shift===null)return;
 const first=start+shift,last=Math.max(end,originalEnd)+shift;
 const before=[],after=[];
 offset=0;
 for(const cell of row.cells){
  const next=offset+cell.span;
  if(offset<first)before.push({...cell,span:Math.min(next,first)-offset});
  if(next>last)after.push({...cell,span:next-Math.max(offset,last)});
  offset=next;
 }
 const released=Array.from({length:Math.max(0,originalEnd-end)},()=>({span:1,text:""}));
 row.cells=[...before,{span,text:value},...released,...after];
 ttSaveProjects();
 ttRefreshPropagationTable();
 toast("传播规划内容已保存");
}
function ttBeginPropagationCellEdit(e){
 const cell=e.target.closest("td.pm-content[data-tt-prop-row]");
 if(!cell||cell.querySelector(".tt-inline-editor"))return;
 if(state.page!=="production"||productionUI.tab!=="propagation")return;
 const rowIndex=Number(cell.dataset.ttPropRow);
 const cellIndex=Number(cell.dataset.ttPropCell);
 const project=ttCurrentProject();
 const modelCell=project?.propagation?.rows?.[rowIndex]?.cells?.[cellIndex];
 if(!modelCell&&cell.dataset.ttPropOffset===undefined)return;
 e.preventDefault();
 const current=String(modelCell?.text||"");
 ttOpenInlineCell(cell);
 const editor=document.createElement("textarea");
 editor.className="tt-inline-editor tt-prop-inline-editor";
 editor.value=current;
 editor.rows=Math.max(2,Math.min(6,current.split("\n").length+1));
 editor.dataset.mode="propagation";
 editor.dataset.rowIndex=String(rowIndex);
 editor.dataset.cellIndex=String(cellIndex);
 if(cell.dataset.ttPropOffset!==undefined)editor.dataset.dateOffset=cell.dataset.ttPropOffset;
 const fields=document.createElement("div");
 fields.className="tt-prop-fields";
 const label=document.createElement("label");
 label.textContent="连续天数";
 const duration=document.createElement("input");
 duration.type="number";
 duration.min="1";
 duration.max=String(maxPropagationDays);
 duration.value=String(modelCell?.span||1);
 duration.className="tt-prop-duration";
 label.append(duration);
 fields.append(editor,label);
 cell.append(fields);
 editor.focus();
 editor.setSelectionRange(editor.value.length,editor.value.length);
}


function ttRefreshPropagationTable(){
 const sc=document.querySelector(".propagation-scroll");
 const top=sc?.scrollTop||0,left=sc?.scrollLeft||0;
 const root=$("#appContent");
 if(root&&state.page==="production"){
  refresh(pageProduction());
  nextTick(()=>{const next=document.querySelector(".propagation-scroll");
  if(next){next.scrollTop=top;next.scrollLeft=left;}});
 }
}
function ttBeginStrategyEdit(e){
 const cell=e.target.closest("th.tt-strategy-editable");
 if(!cell||state.page!=="production"||productionUI.tab!=="propagation")return;
 e.preventDefault();
 const project=ttCurrentProject();
 const index=Number(cell.dataset.ttStrategyIndex);
 const phase=project.propagation.strategy[index];
 const start=addDays(propagationStart(project),Number(cell.dataset.ttStrategyOffset));
 ttOpenModal({type:"strategy",index,start,end:addDays(start,(phase?.span||1)-1),text:phase?.text||""});
 nextTick(()=>$("#ttStrategyText")?.focus());
}
function ttSaveStrategy(remove){
 const modal=productionUI.modal;
 if(modal?.type!=="strategy")return;
 const project=ttCurrentProject();
 const phases=project.propagation.strategy;
 const index=modal.index;
 if(remove){
  if(index<0)return;
  phases.splice(index,1);
 }else{
  const error=$("#ttStrategyError");
  const text=$("#ttStrategyText").value.trim();
  const start=$("#ttStrategyStart"),end=$("#ttStrategyEnd");
  if(!text){error.textContent="请输入策略内容";return;}
  if(!start.reportValidity()||!end.reportValidity())return;
  if(start.value>end.value){error.textContent="结束日期不能早于开始日期";return;}
  const offset=diff(propagationStart(project),start.value);
  const span=diff(start.value,end.value)+1;
  if(phases.some((p,i)=>i!==index&&offset<p.startOffset+p.span&&offset+span>p.startOffset)){
   error.textContent="所选日期与其他策略重叠，请调整日期";return;
  }
  const shift=extendPropagation(project,offset,offset+span-1);
  if(shift===null){error.textContent=`传播规划总跨度不能超过 ${maxPropagationDays} 天`;return;}
  const phase={...phases[index],startOffset:offset+shift,span,text};
  if(index<0)phases.push(phase);
  else phases[index]=phase;
  phases.sort((a,b)=>a.startOffset-b.startOffset);
 }
 ttSaveProjects();
 ttCloseModal();
 ttRefreshPropagationTable();
 toast(remove?"传播策略已删除":"传播策略已保存");
}

function ttRefreshTaskTable(){
 const sc=document.querySelector(".tt-task-scroll");
 const top=sc?.scrollTop||0,left=sc?.scrollLeft||0;
 const root=$("#appContent");
 if(root&&state.page==="production"){
  refresh(pageProduction());
  nextTick(()=>{const next=document.querySelector(".tt-task-scroll");
  if(next){next.scrollTop=top;next.scrollLeft=left;}});
 }
}
function ttOpenInlineCell(cell){
 inlineContents.set(cell,[...cell.childNodes]);
 cell.classList.add("tt-cell-editing");
 cell.replaceChildren();
}

function ttFinishInlineEdit(editor,save=true){
 if(!editor||editor.dataset.finished==="1")return;
 const cell=editor.closest("[data-tt-heading],td,th");
 try{
  ttCommitInlineEdit(editor,save);
 }finally{
  const original=inlineContents.get(cell);
  // Vue can skip an identical v-html update (for example, on Esc or unchanged blur).
  // Restore the original nodes explicitly before any scheduled render.
  if(original&&cell.contains(editor)){
   cell.replaceChildren(...original);
   cell.classList.remove("tt-cell-editing");
  }
  inlineContents.delete(cell);
 }
}

function ttCommitInlineEdit(editor,save){
 if(editor?.dataset?.mode==="label"){ttFinishLabelEdit(editor,save);return;}
 if(editor?.dataset?.mode==="heading"){
  editor.dataset.finished="1";
  if(!save)return;
  const value=editor.value.trim();
  if(!value){toast("表头文字不能为空");return;}
  const plan=ttCurrentProject()?.propagation;
  const key=editor.dataset.key;
  if(!plan||!Object.hasOwn(propagationHeadings,key)||value===(plan.headings?.[key]??propagationHeadings[key]))return;
  plan.headings={...plan.headings,[key]:value};
  ttSaveProjects();
  ttRefreshPropagationTable();
  return;
 }
 if(editor?.dataset?.mode==="propagation"){ttFinishPropagationCellEdit(editor,save);return;}
 if(!editor||editor.dataset.finished==="1")return;
 editor.dataset.finished="1";
 const id=editor.dataset.taskId,field=editor.dataset.field;
 const p=ttCurrentProject();
 const task=(p?.tasks||[]).find(t=>t.id===id);
 if(save&&task){
  const value=String(editor.value??"").trim();
  if((field==="subcategory"||field==="batch")&&!value){
   toast("请输入交付内容");
   ttRefreshTaskTable();
   return;
  }
  if(field==="owner")Object.assign(task,ownerSelection(value,task));
  else {
   if(field==="batch")task.detail=ttNodeText(task);
   task[field]=value;
  }
  ttSaveProjects();
  ttRefreshTaskTable();
  toast("单元格已保存");
 }else{
  ttRefreshTaskTable();
 }
}
function ownerSelection(value,task){
 if(value==="legacy")return {ownerId:"",owner:task?.owner||""};
 const person=people.get(value);
 return {ownerId:person?.id||"",owner:person?.name||""};
}
function unassignPerson(person){
 for(const project of totalTimelineProjects){
  for(const task of project.tasks){
   if(task.ownerId===person.id)Object.assign(task,{ownerId:"",owner:person.name});
  }
 }
}
function ttBeginInlineEdit(e){
 const cell=e.target.closest("td[data-tt-edit-field]");
 if(!cell||cell.querySelector(".tt-inline-editor"))return;
 if(state.page!=="production"||productionUI.tab!=="tasks")return;
 const id=cell.dataset.ttEditId,field=e.target.closest(".tt-batch-name")?"batch":cell.dataset.ttEditField;
 const p=ttCurrentProject();
 const task=(p?.tasks||[]).find(t=>t.id===id);
 if(!task||!["batch","subcategory","publish","deadline","detail","status"].includes(field))return;
 e.preventDefault();
 const current=field==="detail"?ttNodeText(task):String(task[field]??"");
 ttOpenInlineCell(cell);
 let editor;
 if(field==="subcategory"){
  editor=document.createElement("input");
  editor.className="tt-inline-editor";
  editor.value=current;
  const list=document.createElement("datalist");
  list.id="ttInlineSuggestions";
  list.innerHTML=ttContentSuggestions(task.category);
  cell.append(list);
  editor.setAttribute("list",list.id);
 }else if(field==="status"){
  editor=document.createElement("select");
  editor.className="tt-inline-editor";
  const options=taskStatuses;
  options.forEach(value=>{
   const option=document.createElement("option");
   option.value=value;option.textContent=value;editor.appendChild(option);
  });
  editor.value=current;
 }else if(field==="detail"||current.includes("\n")){
  editor=document.createElement("textarea");
  editor.className="tt-inline-editor";
  editor.value=current;
  editor.rows=Math.max(2,Math.min(7,current.split("\n").length+1));
 }else{
  editor=document.createElement("input");
  editor.type="text";
  editor.className="tt-inline-editor";
  editor.value=current;
 }
 editor.dataset.taskId=id;
 editor.dataset.field=field;
 cell.appendChild(editor);
 if(field==="detail"){
  const hint=document.createElement("span");
  hint.className="tt-inline-hint";
  hint.textContent="Ctrl + Enter 保存 · Esc 取消";
  cell.appendChild(hint);
 }
 editor.focus();
 if(editor.tagName==="INPUT")editor.select();
 if(editor.tagName==="SELECT"){
  editor.addEventListener("change",()=>ttFinishInlineEdit(editor,true),{once:true});

 }
}
function ttBeginLabelEdit(e){
 const cell=e.target.closest("td[data-tt-label]");
 if(!cell||cell.querySelector(".tt-inline-editor"))return;
 const project=ttCurrentProject();
 if(!project)return;
 const {ttLabel:kind,ttLabelId:id}=cell.dataset;
 const row=kind==="business"?project.tasks.find(task=>task.id===id):project.propagation.rows[Number(id)];
 if(!row)return;
 e.preventDefault();
 const editor=document.createElement("input");
 editor.type="text";
 editor.maxLength=100;
 editor.className="tt-inline-editor";
 editor.setAttribute("aria-label",cell.title.replace("双击编辑",""));
 editor.dataset.mode="label";
 editor.dataset.kind=kind;
 editor.dataset.key=id;
 editor.value=kind==="channel"?row.channel:row.category;
 ttOpenInlineCell(cell);
 cell.append(editor);
 editor.focus();
 editor.select();
}
function ttFinishLabelEdit(editor,save){
 if(editor.dataset.finished==="1")return;
 editor.dataset.finished="1";
 const {kind,key}=editor.dataset,project=ttCurrentProject();
 const value=editor.value.trim();
 const rows=kind==="business"?project.tasks:project.propagation.rows;
 const row=kind==="business"?rows.find(task=>task.id===key):rows[Number(key)];
 if(save&&row&&value){
  if(kind==="business"){
   ttSaveCategory(project,row.category,value);
  }else{
   if(kind==="channel")row.channel=value;
   else for(const item of rows.slice(Number(key),Number(key)+editor.closest("td").rowSpan)){
    item.categoryTemplate??=item.category;
    item.category=value;
   }
   ttSaveProjects();
  }
 }else if(save&&!value){
  toast("名称不能为空");
 }
 if(kind==="business")ttRefreshTaskTable();
 else ttRefreshPropagationTable();
}
function ttInlineEditorKeydown(e){
 if(productionUI.modal?.draft&&e.key==="Enter"&&!e.isComposing&&e.target.matches("#ttCategoryName,[data-content-index]")){
  e.preventDefault();
  const index=e.target.id==="ttCategoryName"?0:Number(e.target.dataset.contentIndex)+1;
  const next=$(`[data-content-index="${index}"]`);
  if(next)next.focus();
  else if(can("production","create",ttCurrentProject()?.id))ttCategoryAction("tt-add-content",e.target);
  return;
 }
 if(productionUI.modal?.type==="strategy"){
  if(e.key==="Escape")ttCloseModal();
  if(e.key==="Enter"&&e.ctrlKey&&!e.isComposing){e.preventDefault();ttSaveStrategy(false);}
  return;
 }
 const editor=e.target.closest(".tt-inline-editor")||e.target.closest(".tt-prop-fields")?.querySelector(".tt-inline-editor");
 if(!editor)return;
 if(editor.tagName==="SELECT" && (editor.matches(":open")||editor.contains(e.target)&&e.target!==editor))return;
 if(e.key==="Escape"){
  e.preventDefault();e.stopPropagation();ttFinishInlineEdit(editor,false);return;
 }
 if(e.key==="Enter"&&(e.target.matches(".tt-prop-duration")||editor.tagName==="INPUT"||editor.tagName==="SELECT"||(editor.tagName==="TEXTAREA"&&e.ctrlKey))){
  e.preventDefault();e.stopPropagation();ttFinishInlineEdit(editor,true);
 }
}
function ttInlineEditorFocusout(e){
 const editor=e.target.closest(".tt-inline-editor")||e.target.closest(".tt-prop-fields")?.querySelector(".tt-inline-editor");
 if(!editor)return;
 setTimeout(()=>{
  if(editor.tagName==="SELECT" && (editor.contains(document.activeElement)||editor.matches(":open")))return;
  if(editor.isConnected&&editor.dataset.finished!=="1"&&!editor.closest(".tt-prop-fields")?.contains(document.activeElement))ttFinishInlineEdit(editor,true);
 },0);
}
function action(a,el){
 if(a==="tt-pick-category"){
  const field=$("#ttCategoryName");
  field.value=el.dataset.name;
  field.dispatchEvent(new Event("input",{bubbles:true}));
  field.focus();
  field.select();
  return;
 }
 if(["tt-categories","tt-new-category","tt-add-content","tt-remove-content","tt-rename-category","tt-remove-category","tt-save-category"].includes(a))return ttCategoryAction(a,el);
 if(a==="tt-save-strategy"||a==="tt-delete-strategy"){ttSaveStrategy(a==="tt-delete-strategy");return;}
 if(a==="tt-apply-range"||a==="tt-reset-range"){
  const project=ttCurrentProject();
  if(!project)return;
  if(a==="tt-reset-range"){
   showFullPlan.add(project.id);
  }else{
   const startField=$("#ttRangeStart"),endField=$("#ttRangeEnd");
   const start=startField.value,end=endField.value;
   if(!start||!end||!startField.checkValidity()||!endField.checkValidity()||start>end){
    toast("请选择有效的开始和结束日期，结束日期不能早于开始日期");return;
   }
   if(diff(start,end)+1>maxPropagationDays){
    toast(`一次最多显示 ${maxPropagationDays} 天，请缩小日期范围`);return;
   }
   showFullPlan.delete(project.id);
   project.propagation.displayRange={start,end};
   ttSaveProjects();
  }
  render();
  return;
 }

 if(a==="tt-new-project"){ttOpenModal({type:"project",mode:"new"});return;}
 if(a==="tt-edit-project"){ttOpenModal({type:"project",mode:"edit"});return;}
 if(a==="tt-close-modal"){ttCloseModal();return;}
 if(a==="tt-save-project"){
  const name=$("#ttProjectName")?.value.trim(),brand=$("#ttProjectBrand")?.value.trim()||"";
  const start=$("#ttProjectStart")?.value||iso(new Date()),end=$("#ttProjectEnd")?.value||addDays(start,13);
  const description=$("#ttProjectDescription")?.value.trim()||"";
  if(!name){toast("请填写项目名称");return;}
  if(start>end){toast("结束日期不能早于开始日期");return;}
  const modal=productionUI.modal;
  if(modal?.mode==="edit"){
   const p=ttCurrentProject();if(!p)return;
   p.name=name;p.brand=brand;p.startDate=start;p.endDate=end;p.description=description;
  }else{ttCreateProject(name,brand,start,end,description);}
  ttSaveProjects();productionUI.modal=null;render();toast(modal?.mode==="edit"?"总TIMELINE项目设置已保存":"总TIMELINE项目已创建");return;
 }
 if(a==="tt-delete-project"){
  const p=ttCurrentProject();if(!p)return;
  if(!confirm(`确定删除总TIMELINE项目「${p.name}」及其全部事项和传播规划吗？`))return;
  totalTimelineProjects=totalTimelineProjects.filter(x=>x.id!==p.id);
  productionUI.projectId=totalTimelineProjects[0]?.id||"";productionUI.modal=null;ttSaveProjects();render();toast("总TIMELINE项目已删除");return;
 }
 if(a==="tt-add-task"){ttOpenModal({type:"task",id:null});return;}
 if(a==="tt-edit-task"){ttOpenModal({type:"task",id:el.dataset.id});return;}
 if(a==="tt-save-task"){
  const p=ttCurrentProject();if(!p)return;
  const category=$("#ttTaskCategory").value;
  const task=p.tasks.find(t=>t.id===el.dataset.id);
  if(el.dataset.id&&!task)return;
  const fields={
   category,
   publish:$("#ttTaskPublish").value.trim(),
   ...ownerSelection($("#ttTaskOwner").value,task),
   detail:$("#ttTaskDetail").value.trim(),
   status:$("#ttTaskStatus").value
  };
  if(task){
   if(task.category!==category)task.categoryTemplate=category;
   Object.assign(task,fields);
  }else{
   const contents=ttNewTaskContents(category);
   if(!contents.length){toast("请先在管理类别中添加交付内容");return;}
   const group=p.tasks.filter(t=>t.category===category);
   if(p.businessCategories&&!p.businessCategories.includes(category))p.businessCategories.push(category);
   const stamp=Date.now();
   contents.forEach((subcategory,index)=>{
    const blank=group.find(t=>t.subcategory===subcategory&&!t.batch&&!t.publish&&!t.deadline&&!t.owner&&!t.ownerId&&
     !t.detail&&!t.sourceItems?.length&&(!t.status||t.status===taskStatuses[0]));
    if(blank)Object.assign(blank,fields);
    else p.tasks.push({...fields,id:`TT-TASK-${stamp}-${index}`,subcategory,deadline:"",
     categoryTemplate:group[0]?.categoryTemplate||category,sourceItems:[]});
   });
  }
  ttSaveProjects();productionUI.modal=null;render();toast(task?"排期条目已更新":"排期已保存");return;
 }
  if(a==="tt-delete-task"){
  const p=ttCurrentProject();if(!p)return;
  if(!confirm("确定删除这条总TIMELINE事项吗？"))return;
  p.tasks=p.tasks.filter(t=>t.id!==el.dataset.id);ttSaveProjects();productionUI.modal=null;render();toast("事项已删除");return;
 }
}
function change(e){
 if(e.target.id==="totalTimelineProjectSelect"){
  productionUI.projectId=e.target.value;productionUI.search="";saveSelection();render();return;
 }

 if(e.target.id==="ttTaskCategory"){
  if(!productionUI.modal?.id)$('[data-action="tt-save-task"]').textContent=ttSaveLabel(e.target.value);
 }
}
function input(e){
 const draft=productionUI.modal?.draft;
 if(draft&&e.target.id==="ttCategoryName"){
  draft.name=e.target.value;
  document.querySelectorAll(".tt-category-options button").forEach(button=>{
   const selected=button.dataset.name===draft.name.trim();
   button.setAttribute("aria-pressed",String(selected));
   button.hidden=!matches(draft.name,[button.dataset.name]);
  });
  if(productionUI.modal.name===undefined)$('[data-action="tt-save-category"]').textContent=ttCategorySaveLabel(draft.name);
  return;
 }
 if(draft&&e.target.hasAttribute("data-batch-index")){
  draft.rows[Number(e.target.dataset.batchIndex)].batch=e.target.value;
  return;
 }
 if(draft&&e.target.hasAttribute("data-content-index")){
  draft.rows[Number(e.target.dataset.contentIndex)].value=e.target.value;
  return;
 }
 if(e.target.id!=="totalTimelineSearch")return;
 if(e.isComposing){
  e.target.oncompositionend=()=>{e.target.oncompositionend=null;input({target:e.target})};
  return;
 }
 // Search inputs support text selection, so keep the caret through the render.
 const pos=e.target.selectionStart;
 productionUI.search=e.target.value;
 refresh(pageProduction());
 nextTick(()=>{const input=$("#totalTimelineSearch");input?.focus();input?.setSelectionRange(pos,pos);});
}
function dblclick(e){
 const heading=e.target.closest("[data-tt-heading]")||e.target.closest(".pm-strategy-label")?.querySelector('[data-tt-heading="title"]');
 if(heading&&state.page==="production"&&productionUI.tab==="propagation"){
  if(heading.querySelector(".tt-inline-editor"))return;
  e.preventDefault();
  const editor=document.createElement("input");
  editor.type="text";
  editor.maxLength=100;
  editor.className="tt-inline-editor";
  editor.dataset.mode="heading";
  editor.dataset.key=heading.dataset.ttHeading;
  editor.value=heading.textContent;
  editor.setAttribute("aria-label",`编辑表头：${heading.textContent}`);
  ttOpenInlineCell(heading);
  heading.append(editor);
  editor.focus();
  editor.select();
  return;
 }
 ttBeginLabelEdit(e);ttBeginInlineEdit(e);ttBeginPropagationCellEdit(e);ttBeginStrategyEdit(e);
}
function exportDetails(){
 const project=ttCurrentProject();
 if(!project)return null;
 const tabLabel="任务排期";
 const filename=project.name.replace(/[<>:"/\\|?*]/g,"_")+"_总TIMELINE_"+tabLabel;
 return {project,tabLabel,filename};
}
function exportOptions(){
 const project=ttCurrentProject();
 if(!project)return [];
 const counts=new Map();
 for(const t of project.tasks){
  if(ttTaskMatches(t))counts.set(t.category,(counts.get(t.category)||0)+1);
 }
 return ttBusinessCategories(project).filter(id=>counts.has(id)).map(id=>({
  id,label:categoryLabelOf(id),count:counts.get(id),
  checked:true
 }));
}
function printTables(categories,includeDaily=false){
 const details=exportDetails();
 if(!details)return [];
 const {project,tabLabel}=details;
 const tasks=project.tasks.filter(t=>categories?categories.includes(t.category)&&ttTaskMatches(t):ttTaskMatches(t));
 if(!tasks.length)return [];
 return [{title:project.name+" · "+tabLabel,html:renderTotalTimelineTaskTable({...project,tasks},tasks,includeDaily)}];
}
function historySheet(project){
 const sheet=document.createElement("template");
 sheet.innerHTML=renderTotalTimelineTaskTable(project,project.tasks);
 for(const cell of sheet.content.querySelectorAll("td,th,[data-tt-heading],.tt-batch-name")){
  if(cell.dataset.ttEditId)cell.dataset.historyTask=cell.dataset.ttEditId;
  for(const attr of cell.getAttributeNames())if(attr.startsWith("data-tt-")||attr==="title")cell.removeAttribute(attr);
  cell.classList.remove("tt-editable-cell","tt-strategy-editable","tt-prop-editable");
 }
 return sheet.innerHTML;
}
function pickOwner(picker,id){
 const project=ttCurrentProject();
 if(project?.id!==picker.project||!can("production","edit",project.id))return;
 const task=project.tasks.find(t=>t.id===picker.task);
 if(!task)return;
 Object.assign(task,ownerSelection(id,task));
 ttSaveProjects();
 ttRefreshTaskTable();
}
return {pickOwner,historySheet,page:pageProduction,modal:ttModalMarkup,action,change,input,dblclick,
 keydown:ttInlineEditorKeydown,focusout:ttInlineEditorFocusout,
 getProjects:()=>totalTimelineProjects,load:(projects,selection)=>{
  productionUI.modal=null;
  totalTimelineProjects=projects||[];
  try{productionUI.projectId=selection||localStorage.getItem("total-timeline-selected")||"";}catch{}
  if(selection)saveSelection();
 },
 current:ttCurrentProject,unassignPerson,exportDetails,exportOptions,printTables};
}
