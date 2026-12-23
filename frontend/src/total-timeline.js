import { taskStatuses } from './task-status.js'
export function useTotalTimeline({ people, $, esc, iso, addDays, diff, toast, render, renderOverlay, saveState, refresh, nextTick, state }) {
let totalTimelineProjects=[];
const inlineContents=new WeakMap();
const propagationRanges=new Map();
const propagationHeadings={
 kicker:"CAMPAIGN PLAN",title:"传播策略",subtitle:"阶段规划与关键节点",
 category:"传播类别",channel:"渠道 / 触点",
};
const maxPropagationDays=120;
const earliestPropagationDate="1900-01-01";
const latestPropagationDate="2200-12-31";
const productionUI={tab:"tasks",projectId:"",search:"",category:"all",modal:null};
const channels=[["MKT Owned", "微信"], ["MKT Owned", "集团抖音\n集团视频号\n集团微博"], ["MKT Owned", "集团小红书"], ["MKT Owned", "UGC官方互动"], ["MKT Owned", "IHG/GM/酒店员工"], ["MKT Owned", "Mini Program"], ["MKT Owned", "APP"], ["合作方", "线上渠道"], ["合作方", "星河旅馆上海站"], ["Offline Activation", "EVEN酒店"], ["PR Amplification", "新闻稿"], ["PR Amplification", "Owned Channel"], ["PR Amplification", "PR朋友圈"], ["PR Amplification", "媒体合作"], ["Development MKT Amplification", "微信"], ["Development MKT Amplification", "媒体合作"], ["Social Amplification", "娱乐营销号"], ["Social Amplification", "文化发声、\n生活方式种草、\n圈层共鸣"]];
const totalTimelineCategories = {"商务部分":["报价","合同"],"视频":["TVC","纪录片","Social video","MR延展"],"设计":["KV","海报","微信公众号长图文","MR延展"],"策划文案":["方案","文案"],"周边物料":["实体周边","包材"],"线下物料":["大展板","展台","Popup"],"传播":["小红书","抖音","视频号"]};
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
function ttNewPropagationPlan(start,end){
 const dates=ttDateLabels(start,end);
 return {
  dates,
  strategy:[],
  rows:channels.map(([category,channel])=>({
   category,
   channel,
   cells:dates.map(()=>({span:1,text:""}))
  }))
 };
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
 const map={"商务部分":"cat-business","视频":"cat-video","设计":"cat-design","策划文案":"cat-copy","周边物料":"cat-merch","线下物料":"cat-offline","传播":"cat-social"};
 return map[name]||"cat-default";
}
function ttBusinessCategories(project=ttCurrentProject()){
 const tasks=project?.tasks||[];
 const renamed=new Set(tasks.filter(task=>task.categoryTemplate&&task.categoryTemplate!==task.category).map(task=>task.categoryTemplate));
 return [...new Set([
  ...Object.keys(totalTimelineCategories).filter(category=>!renamed.has(category)),
  ...tasks.map(task=>task.category),
 ])];
}
function ttBusinessContents(category){
 const tasks=(ttCurrentProject()?.tasks||[]).filter(task=>task.category===category);
 const keys=[category,...tasks.map(task=>task.categoryTemplate).filter(Boolean)];
 const defaults=keys.flatMap(key=>Object.hasOwn(totalTimelineCategories,key)?totalTimelineCategories[key]:[]);
 return [...new Set([...defaults,...tasks.map(task=>task.subcategory)])].filter(Boolean);
}
function ttSubcategoryOptions(category,selected){
 const values=ttBusinessContents(category);
 return `<option value="">待选择</option>`+values.map(v=>`<option value="${esc(v)}" ${v===selected?"selected":""}>${esc(v)}</option>`).join("");
}

function ttTaskMatches(task){
 const q=(productionUI.search||"").trim().toLowerCase();
 if(state.mineOnly&&(!state.personId||task.ownerId!==state.personId))return false;
 if(productionUI.category!=="all"&&task.category!==productionUI.category)return false;
 if(!q)return true;
 return [task.category,task.subcategory,task.publish,task.deadline,people.get(task.ownerId)?.name||task.owner,task.detail,task.status].join(" ").toLowerCase().includes(q);
}


function propagationStart(project){
 return project.propagation.startDate||project.startDate;
}
function propagationRange(project){
 const start=propagationStart(project);
 return propagationRanges.get(project.id)||{start,end:addDays(start,project.propagation.dates.length-1)};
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
 if(!project)return `<div class="empty">暂无总TIMELINE项目。 <button class="btn" data-action="tt-new-project">＋ 新建项目</button></div>`;
 const tasks=project.tasks||[];
 const filtered=tasks.filter(ttTaskMatches);
 const active=tasks.filter(t=>t.status==="进行中").length;
 const done=tasks.filter(t=>t.status==="已完成").length;
 const propagationRows=project.propagation?.rows||[];
 const tabTasks=productionUI.tab==="tasks";
 const categoryNames=ttBusinessCategories(project);
 const taskTab=`<button class="production-tab ${tabTasks?"active":""}" data-action="tt-tab" data-tab="tasks"><span class="tab-icon">▤</span>任务排期 <span class="tab-count">${tasks.length}</span></button>`;
 const propTab=`<button class="production-tab ${!tabTasks?"active":""}" data-action="tt-tab" data-tab="propagation"><span class="tab-icon">▦</span>传播规划 <span class="tab-count">${propagationRows.length}</span></button>`;
 const range=propagationRange(project);
 const controls=tabTasks?`
  <div class="production-tools">
   <div class="production-search-wrap"><span>⌕</span><input id="totalTimelineSearch" type="search" placeholder="搜索类别、内容、负责人或时间" value="${esc(productionUI.search)}"></div>
   <select id="totalTimelineCategoryFilter" aria-label="类别筛选"><option value="all">全部类别</option>${categoryNames.map(c=>`<option value="${esc(c)}" ${productionUI.category===c?"selected":""}>${esc(c)}</option>`).join("")}</select>
   <span class="production-result-count">显示 ${filtered.length} / ${tasks.length} 项</span>
   <button class="btn tt-add-btn" data-action="tt-add-task">＋ 新增事项</button>
  </div>`:`
  <div class="production-tools tt-propagation-toolbar">
   <div class="tt-propagation-heading">
    <h2>传播规划</h2>
    <span class="production-result-count">${diff(range.start,range.end)+1} 天 · ${propagationRows.length} 个渠道</span>
   </div>
   <div class="tt-propagation-range">
    <label>开始日期<input id="ttRangeStart" type="date" min="${earliestPropagationDate}" max="${latestPropagationDate}" value="${esc(range.start)}"></label>
    <label>结束日期<input id="ttRangeEnd" type="date" min="${earliestPropagationDate}" max="${latestPropagationDate}" value="${esc(range.end)}"></label>
    <button type="button" class="btn tt-range-apply" data-action="tt-apply-range">应用范围</button>
    <button type="button" class="btn-line tt-range-reset" data-action="tt-reset-range">显示全部</button>
   </div>
  </div>`;
 const stats=`
  <div class="production-stats">
   <div class="production-stat"><span>业务条目</span><strong>${tasks.length}</strong><small>按七大类别与二级内容配置</small></div>
   <div class="production-stat"><span>进行中</span><strong>${active}</strong><small>按事项状态统计</small></div>
   <div class="production-stat"><span>已完成</span><strong>${done}</strong><small>按事项状态统计</small></div>
  </div>`;
 const taskContent=tabTasks?renderTotalTimelineTaskTable(project,filtered):"";
 const propContent=tabTasks?"":renderTotalTimelinePropagation(project);
 return `<div class="production-page total-timeline-page">
  <div class="production-page-head">
   <div><div class="eyebrow">TOTAL TIMELINE WORKSPACE</div><h1>总TIMELINE</h1><p>独立项目库 · 业务分类排期 · Excel 式传播规划</p></div>
   <div class="tt-project-tools">
    <button class="btn-line tt-project-setting" data-action="tt-edit-project">项目设置</button>
    <button class="btn tt-project-new" data-action="tt-new-project">＋ 新建项目</button>
   </div>
  </div>
  ${stats}
  <section class="panel production-panel">
   <div class="production-panel-top">
    <div class="production-tabs" role="tablist" aria-label="总TIMELINE视图">${taskTab}${propTab}</div>
    ${tabTasks?`<div class="production-panel-title"><div><h2>任务排期</h2><p>按七大业务类别维护内容、上线时间、制作 Deadline、负责人和细化节点。</p></div></div>`:""}
    ${controls}
   </div>
   <div class="production-sheet-wrap ${tabTasks?"timeline-sheet-wrap":"propagation-sheet-wrap"}">${tabTasks?taskContent:propContent}</div>
   <div class="production-footnote"><span>Excel 式表格视图</span><span>总TIMELINE项目与项目日历项目库独立</span></div>
  </section>
 </div>`;
}






function renderTotalTimelineTaskTable(project,rows){
 if(!rows.length)return `<div class="tt-empty-state"><div class="tt-empty-icon">▤</div><strong>没有符合筛选条件的事项</strong><p>试试调整搜索词或类别筛选。</p></div>`;
 const categories=ttBusinessCategories(project);
 const ordered=rows.slice().sort((a,b)=>{
  const ci=categories.indexOf(a.category)-categories.indexOf(b.category);
  if(ci!==0)return ci;
  const contents=ttBusinessContents(a.category);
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
  if(first)body+=`<td class="tt-cat-cell tt-editable-cell ${ttCategoryClass(t.categoryTemplate||t.category)}" data-tt-label="business" data-tt-label-id="${esc(t.id)}" title="双击编辑业务类别" rowspan="${span}"><span>${esc(t.category)}</span></td>`;
  body+=`<td class="tt-subcat-cell tt-editable-cell" ${editAttrs(t,"subcategory")}><strong>${esc(t.subcategory||"待选择")}</strong></td>`;
  body+=`<td class="tt-date-cell tt-editable-cell" ${editAttrs(t,"publish")}>${t.publish?`<span class="tt-date-value">${esc(t.publish).replace(/\r?\n/g,"<br>")}</span>`:`<span class="tt-muted-dash">—</span>`}</td>`;
  body+=`<td class="tt-deadline-cell tt-editable-cell" ${editAttrs(t,"deadline")}>${t.deadline?`<span class="tt-deadline-value">${esc(t.deadline).replace(/\r?\n/g,"<br>")}</span>`:`<span class="tt-muted-dash">—</span>`}</td>`;
  body+=`<td class="tt-owner-cell tt-editable-cell" ${editAttrs(t,"owner")}>${ownerMarkup(people.get(t.ownerId)?.name||t.owner)}</td>`;
  body+=`<td class="tt-detail-cell tt-editable-cell" ${editAttrs(t,"detail")}>${t.detail?`<div class="detail-lines">${esc(t.detail).replace(/\r?\n/g,"<br>")}</div>`:`<span class="tt-muted-dash">—</span>`}</td>`;
  body+=`<td class="tt-status-cell tt-editable-cell" ${editAttrs(t,"status")}><span class="tt-status tt-status-${taskStatusStyle[t.status]||"pending"}">${esc(t.status||"待更新")}</span></td></tr>`;
 });
 return `<div class="production-table-scroll tt-task-scroll"><table class="production-table tt-task-table"><thead><tr>
  <th class="tt-cat-head">业务类别</th><th class="tt-subcat-head">交付内容</th><th class="tt-publish-head">上线时间</th><th class="tt-deadline-head">制作 Deadline</th><th class="tt-owner-head">负责人</th><th class="tt-detail-head">细化时间 / 节点</th><th class="tt-status-head">状态</th>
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
function renderTotalTimelinePropagation(project,range=propagationRange(project)){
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
 const rows=data.rows||[];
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
 rows.forEach((r,rowIndex)=>{
  const isCatStart=rowIndex===0||rows[rowIndex-1].category!==r.category;
  let catSpan=1;
  if(isCatStart){for(let j=rowIndex+1;j<rows.length&&rows[j].category===r.category;j++)catSpan++;}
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
 if(modal.type==="project"){
  const project=modal.mode==="edit"?ttCurrentProject():null;
  return `<div class="dialog-back tt-dialog-back" data-action="tt-close-modal"><section class="dialog tt-dialog" data-action="stop">
   <div class="panel-head"><div><div class="eyebrow">TOTAL TIMELINE PROJECT</div><h2>${project?"项目设置":"新建总TIMELINE项目"}</h2><p>此项目保存在总TIMELINE独立项目库，不会出现在项目日历项目列表中。</p></div><button class="btn-line" data-action="tt-close-modal">关闭 ×</button></div>
   <div class="grid-2">
    <label class="field">项目名称<input type="text" id="ttProjectName" value="${esc(project?.name||"")}" placeholder="例如：EVEN 3.0 Social Campaign"></label>
    <label class="field">品牌 / 客户<input type="text" id="ttProjectBrand" value="${esc(project?.brand||"")}" placeholder="例如：EVEN"></label>
    <label class="field">开始日期<input type="text" id="ttProjectStart" type="date" value="${esc(project?.startDate||iso(new Date()))}"></label>
    <label class="field">结束日期<input type="text" id="ttProjectEnd" type="date" value="${esc(project?.endDate||addDays(iso(new Date()),13))}"></label>
   </div>
   <label class="field">项目说明<textarea id="ttProjectDescription" placeholder="填写项目背景或说明">${esc(project?.description||"")}</textarea></label>
   <div class="tt-modal-actions">${project?`<button class="btn-danger" data-action="tt-delete-project">删除项目</button>`:""}<div class="toolbar"><button class="btn-line" data-action="tt-close-modal">取消</button><button class="btn" data-action="tt-save-project">${project?"保存设置":"创建项目"}</button></div></div>
  </section></div>`;
 }
 if(modal.type==="task"){
  const p=ttCurrentProject();
  const task=modal.id?(p?.tasks||[]).find(t=>t.id===modal.id):null;
  const cat=task?.category||ttBusinessCategories(p)[0];
  return `<div class="dialog-back tt-dialog-back" data-action="tt-close-modal"><section class="dialog tt-dialog" data-action="stop">
   <div class="panel-head"><div><div class="eyebrow">TASK DETAIL · ${esc(p?.name||"")}</div><h2>${task?"编辑排期条目":"新增排期条目"}</h2><p>类别和内容使用总TIMELINE统一业务分类。</p></div><button class="btn-line" data-action="tt-close-modal">关闭 ×</button></div>
   <div class="grid-2">
    <label class="field">类别<select id="ttTaskCategory">${ttBusinessCategories(p).map(c=>`<option value="${esc(c)}" ${cat===c?"selected":""}>${esc(c)}</option>`).join("")}</select></label>
    <label class="field">内容<select id="ttTaskSubcategory">${ttSubcategoryOptions(cat,task?.subcategory||"")}</select></label>
    <label class="field">上线时间<input type="text" id="ttTaskPublish" value="${esc(task?.publish||"")}" placeholder="例如：2026-12-20"></label>
    <label class="field">制作 Deadline<input type="text" id="ttTaskDeadline" value="${esc(task?.deadline||"")}" placeholder="例如：2026-12-18 Final"></label>
    <label class="field">负责人<select id="ttTaskOwner">${people.ownerOptions(task)}</select></label>
    <label class="field">状态<select id="ttTaskStatus">${taskStatuses.map(v=>`<option value="${v}" ${(task?.status||"待更新")===v?"selected":""}>${v}</option>`).join("")}</select></label>
   </div>
   <label class="field">细化时间 / 节点<textarea id="ttTaskDetail" rows="5" placeholder="每行填写一个时间节点">${esc(task?.detail||"")}</textarea></label>
   <div class="tt-modal-actions">${task?`<button class="btn-danger" data-action="tt-delete-task" data-id="${esc(task.id)}">删除事项</button>`:""}<div class="toolbar"><button class="btn-line" data-action="tt-close-modal">取消</button><button class="btn" data-action="tt-save-task" data-id="${esc(task?.id||"")}">保存事项</button></div></div>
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
 productionUI.category="all";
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
  if(field==="subcategory"&&!ttBusinessContents(task.category).includes(value)){
   toast("请选择当前类别下的有效交付内容");
   ttRefreshTaskTable();
   return;
  }
  if(field==="owner")Object.assign(task,ownerSelection(value,task));
  else task[field]=value;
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
 const id=cell.dataset.ttEditId,field=cell.dataset.ttEditField;
 const p=ttCurrentProject();
 const task=(p?.tasks||[]).find(t=>t.id===id);
 if(!task||!["subcategory","publish","deadline","owner","detail","status"].includes(field))return;
 e.preventDefault();
 const current=String(task[field]??"");
 ttOpenInlineCell(cell);
 let editor;
 if(field==="owner"){
  editor=document.createElement("select");
  editor.className="tt-inline-editor";
  editor.setAttribute("aria-label","负责人");
  editor.innerHTML=people.ownerOptions(task);
 }else if(field==="subcategory"||field==="status"){
  editor=document.createElement("select");
  editor.className="tt-inline-editor";
  const options=field==="status"?taskStatuses:ttBusinessContents(task.category);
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
  if(kind==="channel"){
   row.channel=value;
  }else{
   const previous=row.category;
   const group=kind==="business"
    ?rows.filter(item=>item.category===previous)
    :rows.slice(Number(key),Number(key)+editor.closest("td").rowSpan);
   for(const item of group){
    item.categoryTemplate??=previous;
    item.category=value;
   }
   if(kind==="business"&&productionUI.category===previous)productionUI.category=value;
  }
  ttSaveProjects();
 }else if(save&&!value){
  toast("名称不能为空");
 }
 if(kind==="business")ttRefreshTaskTable();
 else ttRefreshPropagationTable();
}
function ttInlineEditorKeydown(e){
 if(productionUI.modal?.type==="strategy"){
  if(e.key==="Escape")ttCloseModal();
  if(e.key==="Enter"&&e.ctrlKey&&!e.isComposing){e.preventDefault();ttSaveStrategy(false);}
  return;
 }
 const editor=e.target.closest(".tt-inline-editor")||e.target.closest(".tt-prop-fields")?.querySelector(".tt-inline-editor");
 if(!editor)return;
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
  if(editor.isConnected&&editor.dataset.finished!=="1"&&!editor.closest(".tt-prop-fields")?.contains(document.activeElement))ttFinishInlineEdit(editor,true);
 },0);
}
function action(a,el){
 if(a==="tt-save-strategy"||a==="tt-delete-strategy"){ttSaveStrategy(a==="tt-delete-strategy");return;}
 if(a==="tt-apply-range"||a==="tt-reset-range"){
  const project=ttCurrentProject();
  if(!project)return;
  if(a==="tt-reset-range"){
   propagationRanges.delete(project.id);
  }else{
   const startField=$("#ttRangeStart"),endField=$("#ttRangeEnd");
   const start=startField.value,end=endField.value;
   if(!start||!end||!startField.checkValidity()||!endField.checkValidity()||start>end){
    toast("请选择有效的开始和结束日期，结束日期不能早于开始日期");return;
   }
   if(diff(start,end)+1>maxPropagationDays){
    toast(`一次最多显示 ${maxPropagationDays} 天，请缩小日期范围`);return;
   }
   propagationRanges.set(project.id,{start,end});
  }
  render();
  return;
 }
 if(a==="tt-tab"){productionUI.tab=el.dataset.tab||"tasks";productionUI.search="";productionUI.category="all";render();return;}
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
  const category=$("#ttTaskCategory")?.value||"商务部分";
  const subcategory=$("#ttTaskSubcategory")?.value||"";
  if(!subcategory){toast("请选择内容");return;}
  const item={
   id:el.dataset.id||`TT-TASK-${Date.now()}`,
   category,subcategory,
   publish:$("#ttTaskPublish")?.value.trim()||"",
   deadline:$("#ttTaskDeadline")?.value.trim()||"",
   ...ownerSelection($("#ttTaskOwner").value,p.tasks.find(task=>task.id===el.dataset.id)),
   detail:$("#ttTaskDetail")?.value.trim()||"",
   status:$("#ttTaskStatus")?.value||"待更新"
  };
  const idx=p.tasks.findIndex(t=>t.id===item.id);
  if(idx>=0)p.tasks[idx]={...p.tasks[idx],...item};else p.tasks.push(item);
  ttSaveProjects();productionUI.modal=null;render();toast(idx>=0?"排期条目已更新":"排期条目已新增");return;
 }
  if(a==="tt-delete-task"){
  const p=ttCurrentProject();if(!p)return;
  if(!confirm("确定删除这条总TIMELINE事项吗？"))return;
  p.tasks=p.tasks.filter(t=>t.id!==el.dataset.id);ttSaveProjects();productionUI.modal=null;render();toast("事项已删除");return;
 }
}
function change(e){
 if(e.target.id==="totalTimelineProjectSelect"){
  productionUI.projectId=e.target.value;productionUI.search="";productionUI.category="all";saveSelection();render();return;
 }
 if(e.target.id==="totalTimelineCategoryFilter"){
  productionUI.category=e.target.value;refresh(pageProduction());return;
 }
 if(e.target.id==="ttTaskCategory"){
  const sub=$("#ttTaskSubcategory");if(sub)sub.innerHTML=ttSubcategoryOptions(e.target.value,"");return;
 }
}
function input(e){
 if(e.target.id!=="totalTimelineSearch")return;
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
 const tabLabel=productionUI.tab==="tasks"?"任务排期":"传播规划";
 const filename=project.name.replace(/[<>:"/\\|?*]/g,"_")+"_总TIMELINE_"+tabLabel;
 return {project,tabLabel,filename};
}
function printTables(){
 const details=exportDetails();
 if(!details)return [];
 const {project,tabLabel}=details;
 if(productionUI.tab==="tasks"){
  return [{title:project.name+" · "+tabLabel,html:renderTotalTimelineTaskTable(project,project.tasks.filter(ttTaskMatches))}];
 }
 const {start,end}=propagationRange(project);
 const pages=[];
 for(let first=start;first<=end;first=addDays(first,7)){
  const next=addDays(first,6);
  const last=next<end?next:end;
  pages.push({
   title:project.name+" · "+tabLabel+"  "+first+" – "+last,
   html:renderTotalTimelinePropagation(project,{start:first,end:last}),
  });
 }
 return pages;
}
return {page:pageProduction,modal:ttModalMarkup,action,change,input,dblclick,
 keydown:ttInlineEditorKeydown,focusout:ttInlineEditorFocusout,
 getProjects:()=>totalTimelineProjects,load:(projects,selection)=>{
  totalTimelineProjects=projects||[];
  try{productionUI.projectId=selection||localStorage.getItem("total-timeline-selected")||"";}catch{}
  if(selection)saveSelection();
 },
 current:ttCurrentProject,unassignPerson,exportDetails,printTables};
}
