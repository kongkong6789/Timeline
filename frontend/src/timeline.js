import { downloadDeliveryXlsx } from "./task-delivery-xlsx.js"
import { downloadTotalTimelinePdf } from "./total-timeline-pdf.js"
import { downloadCalendarPdf } from "./calendar-pdf.js"
import { downloadTotalTimeline } from "./total-timeline-xlsx.js"
import { buildCalendarWorkbook } from "./calendar-xlsx.js"
import { beginCalendarDrag } from './calendar-drag.js'
import { projectTaskStatus, savedTaskStatus, applyTaskStatus, taskStatusDate } from './task-status.js'
import { iso, date, addDays, diff, isWorkday, isHoliday } from './schedule-dates.js'
import { usePeople, titleParts } from './people.js'
import { useTotalTimeline } from './total-timeline.js'
import { nextTick, reactive } from 'vue'
import DOMPurify from 'dompurify'
import { loadWorkspace, queueSave, flush } from './workspace.js'
import { authStatus, ensureDefaultAccounts, updateAccount } from './auth.js'
import { uid } from './uid.js'

export function useTimeline() {
const $ = s => document.querySelector(s);
const phases = [
 {id:"kickoff",name:"立项与需求",color:"#777777"},
 {id:"concept",name:"创意策划",color:"#16877d"},
 {id:"develop",name:"脚本与方案",color:"#3159cf"},
 {id:"prep",name:"制作准备",color:"#b18a2d"},
 {id:"production",name:"视频制作",color:"#c9541b"},
 {id:"post",name:"后期制作",color:"#7250c8"},
 {id:"review",name:"品牌修改",color:"#168b9a"},
 {id:"deliver",name:"交付",color:"#292929"}
];
const roles = [
 {id:"producer",name:"项目统筹",desc:"项目启动、排期、跨团队协调、验收与交付",color:"#b7791f",external:false},
 {id:"creative",name:"创意策划",desc:"信息架构、内容策略、创意概念与叙事结构",color:"#0f766e",external:false},
 {id:"script",name:"文案 / 脚本",desc:"脚本、旁白、信息准确性与内容核对",color:"#2563eb",external:false},
 {id:"design",name:"视觉 / 设计",desc:"视觉风格、分镜、画面设计与包装方向",color:"#0369a1",external:false},
 {id:"motion",name:"视频 / 拍摄制作",desc:"镜头制作、拍摄、动画与视频合成",color:"#c2410c",external:false},
 {id:"editor",name:"剪辑 / 后期",desc:"剪辑、音乐、音效、字幕和版本管理",color:"#7c3aed",external:false},
 {id:"qa",name:"质量审核",desc:"品牌信息、字幕、音频、画幅和文件检查",color:"#0891b2",external:false},
 {id:"client",name:"客户 / 品牌审核",desc:"客户反馈、内容确认与最终审批",color:"#78716c",external:true}
];
const projectColors=["#0f766e","#2563eb","#c2410c","#7c3aed","#b7791f","#0e7490","#be185d","#4d7c0f"];
const fmt=s=>{if(!s)return "—";const d=date(s);return `${d.getMonth()+1}月${d.getDate()}日`;};
const weekday=s=>["日","一","二","三","四","五","六"][date(s).getDay()];
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const roleBy=id=>roles.find(x=>x.id===id)||roles[0];
const projectPhases=project=>project?.phases?.length?project.phases:phases;
const phaseBy=(id,project)=>projectPhases(project).find(phase=>phase.id===id)||projectPhases(project)[0];
function phaseLegend(projects){
 const unique=new Map();
 for(const project of projects){
  const used=new Set(project.tasks.map(task=>task.phase));
  for(const phase of projectPhases(project)){
   if(used.has(phase.id))unique.set(JSON.stringify([phase.name,phase.color]),phase);
  }
 }
 return [...unique.values()];
}
function nextWorkday(s,holidays=[]){let d=s,guard=0;while(!isWorkday(d,holidays)&&guard++<40)d=addDays(d,1);return d;}
function addWorkdays(s,offset,holidays=[]){let d=s,left=Math.max(0,offset),guard=0;while(left>0&&guard++<1000){d=addDays(d,1);if(isWorkday(d,holidays))left--;}return d;}
function task(id,name,phase,role,start,duration,deps=[],deliverables=[],note="",headcount=1){
 return {id,name,phase,role,manualStart:start,duration,headcount,intensity:1,deps,deliverables,note};
}
function makeDemoProjects(){
 const p1={id:"PRJ-001",name:"IHG One Rewards 双视频制作",client:"IHG One Rewards",type:"品牌视频",status:"进行中",startDate:"2026-12-08",deadline:"2027-01-29",holidays:["2027-01-01"],color:projectColors[0],source:"演示项目",tasks:[
  task("A01","需求 Brief 拆解与信息核对","kickoff","producer","2026-12-08",2,[],["需求拆解清单"]),
  task("A02","双支视频内容架构与信息分配","concept","creative","2026-12-10",3,["A01"],["Hero 内容结构","Points 内容结构"]),
  task("A03","两支视频脚本与旁白","develop","script","2026-12-15",4,["A02"],["脚本初稿","旁白 / 屏幕文案"],"",2),
  task("A04","视觉风格与分镜设计","prep","design","2026-12-21",3,["A03"],["视觉风格板","两支视频分镜"],"",2),
  task("A05","脚本与分镜客户确认","review","client","2026-12-24",2,["A04"],["客户确认记录"]),
  task("A06","两支视频镜头制作","production","motion","2026-12-28",6,["A05"],["视频镜头素材"],"",3),
  task("A07","粗剪与音频包装","post","editor","2027-01-07",4,["A06"],["两支视频粗剪版"],"",2),
  task("A08","第一轮审核与修改","review","client","2027-01-13",2,["A07"],["审核意见"]),
  task("A09","精剪、质量检查与交付","deliver","producer","2027-01-15",3,["A08"],["两支主视频 Final"],"",2)
 ]};
 const p2={id:"PRJ-002",name:"LABOH 新品平面拍摄",client:"LABOH",type:"平面拍摄",status:"进行中",startDate:"2026-12-10",deadline:"2026-12-30",holidays:[],color:projectColors[1],source:"演示项目",tasks:[
  task("B01","新品需求与拍摄范围确认","kickoff","producer","2026-12-10",1,[],["拍摄需求清单"]),
  task("B02","创意方向与视觉方案","concept","creative","2026-12-11",3,["B01"],["Moodboard","视觉方向"]),
  task("B03","场地、道具与造型准备","prep","design","2026-12-16",3,["B02"],["拍摄准备清单"],"",2),
  task("B04","拍摄方案确认","review","client","2026-12-21",1,["B03"],["拍摄方案确认"]),
  task("B05","新品平面拍摄","production","motion","2026-12-22",1,["B04"],["原始拍摄素材"],"",3),
  task("B06","选片与精修","post","editor","2026-12-23",4,["B05"],["精修图片"],"",2),
  task("B07","成片审核与最终交付","deliver","producer","2026-12-29",1,["B06"],["最终图片包"])
 ]};
 const p3={id:"PRJ-003",name:"WEV 电商详情页改版",client:"WEV",type:"电商设计",status:"进行中",startDate:"2026-12-15",deadline:"2027-01-15",holidays:["2027-01-01"],color:projectColors[2],source:"演示项目",tasks:[
  task("C01","现有页面与竞品资料梳理","kickoff","producer","2026-12-15",2,[],["页面问题清单"]),
  task("C02","页面内容架构与卖点规划","concept","creative","2026-12-17",2,["C01"],["页面结构图"]),
  task("C03","详情页文案撰写","develop","script","2026-12-21",3,["C02"],["详情页文案"]),
  task("C04","详情页视觉设计","prep","design","2026-12-24",5,["C03"],["设计初稿"],"",2),
  task("C05","品牌审核与修改","review","client","2027-01-04",2,["C04"],["审核意见"]),
  task("C06","页面精修与切图","post","design","2027-01-06",3,["C05"],["页面终稿","切图资源"],"",2),
  task("C07","上线检查与交付","deliver","qa","2027-01-11",2,["C06"],["上线检查清单"])
 ]};
 const p4={id:"PRJ-004",name:"NARKA 社媒短视频内容",client:"NARKA",type:"短视频",status:"待启动",startDate:"2027-01-05",deadline:"2027-02-05",holidays:[],color:projectColors[3],source:"演示项目",tasks:[
  task("D01","月度内容主题策划","concept","creative","2027-01-05",2,[],["内容主题表"]),
  task("D02","短视频脚本与分镜","develop","script","2027-01-07",2,["D01"],["脚本与分镜"],"",2),
  task("D03","拍摄准备与产品寄样","prep","producer","2027-01-11",2,["D02"],["拍摄准备清单"]),
  task("D04","短视频拍摄","production","motion","2027-01-13",2,["D03"],["原始素材"],"",3),
  task("D05","剪辑、字幕与音乐包装","post","editor","2027-01-15",5,["D04"],["短视频初版"],"",2),
  task("D06","品牌审核与修改","review","client","2027-01-22",2,["D05"],["修改意见"]),
  task("D07","最终交付与发布素材整理","deliver","producer","2027-01-26",1,["D06"],["最终视频与发布文案"])
 ]};
 return [p1,p2,p3,p4];
}

const permissionModules = [
 {id:"projects",name:"项目列表与资料",desc:"管理权限用于分配项目成员"},
 {id:"tasks",name:"项目 TIMELINE · 任务与交付物",desc:"管理权限用于恢复历史版本，同时需要项目编辑权限"},
 {id:"production",name:"总 TIMELINE",desc:"管理成员与恢复版本，新建包括项目与事项"}
];
const permissionActions = [
 {id:"view",name:"查看"},
 {id:"create",name:"新建"},
 {id:"edit",name:"编辑"},
 {id:"delete",name:"删除"},
 {id:"export",name:"导出"},
 {id:"manage",name:"管理"}
];
function makeDefaultPermissions(){
 const all=permissionActions.map(a=>a.id);
 const matrix={
  admin:Object.fromEntries(permissionModules.map(m=>[m.id,[...all]])),
  project_manager:{projects:all.filter(a=>a!=="delete"),tasks:all,production:all},
  member:{projects:["view"],tasks:["view","edit"],production:["view","edit"]},
  viewer:{projects:["view"],tasks:["view"],production:["view"]}
 };
 return {
  roles:[
   {id:"admin",name:"系统管理员",description:"拥有所有模块的完整管理权限"},
   {id:"project_manager",name:"项目负责人",description:"负责项目创建、排期维护和任务协同"},
   {id:"member",name:"项目成员",description:"查看项目与 TIMELINE，并维护分配给自己的任务"},
   {id:"viewer",name:"只读访客",description:"仅查看授权范围内的项目与排期"}
  ].map(r=>({...r,permissions:matrix[r.id]})),
  users:[], members:{}
 };
}

function grantKey(module,id){
 return (module==="production"?"total_timeline:":"projects:")+id;
}
function can(module,action,id){
 if(state.accountRole==="admin")return true;
 let role=state.accountRole;
 if(id!==undefined){
  const assigned=state.permissions.members?.[grantKey(module,id)]?.[state.accountId];
  if(!assigned)return false;
  if(assigned!=="inherit")role=assigned;
 }
 const actions=state.permissions.roles.find(r=>r.id===role)?.permissions[module]||[];
 return actions.includes("view")&&actions.includes(action);
}
function directory(){
 if(state.accountRole!=="admin")return state.permissions.users;
 return people.accounts().map(a=>{
  const person=people.get(a.personId);
  return {...a,roleId:a.role,name:person?.name||a.displayName||a.username,department:person?.department||"",status:a.active?"启用":"停用"};
 });
}
function openMembers(module,id){
 if(!can(module,"manage",id))return;
 const project=module==="production"?total.current():getProject(id);
 const key=grantKey(module,id);
 view.memberEditor={key,name:project.name,users:directory(),self:state.accountId,roles:state.permissions.roles,grants:{...state.permissions.members[key]}};
}
async function saveMembers(grants){
 const key=view.memberEditor.key;
 const previous=state.permissions.members[key];
 state.permissions.members[key]=grants;
 try{
  saveState();
  await flush();
  view.memberEditor=null;
  render();
  toast("项目成员已更新");
 }catch(error){
  state.permissions.members[key]=previous;
  throw error;
 }
}
const state={page:"calendar",projects:makeDemoProjects(),activeProjectId:"all",projectFilter:"all",calendarMonth:"2026-12",calendarViewMode:"month",calendarFocusDate:"2026-12-07",rangeStart:"2026-12-08",rangeEnd:"2027-01-29",selectedTask:null,settingsProjectId:"PRJ-001",projectSearch:"",permissions:makeDefaultPermissions(),mineOnly:false,personId:"",accountName:"",accountId:"",accountRole:""};
const people=usePeople({$,esc,render,renderOverlay,saveState,flush,toast,nextTick,refresh:html=>{view.content=clean(html);},session:()=>({role:state.accountRole,id:state.accountId,personId:state.personId}),refreshSession:refreshLoginSession,unassign:person=>{
 total.unassignPerson(person);
 for(const project of state.projects){
  for(const item of [project,...project.tasks]){
   if(item.ownerIds)item.ownerIds=item.ownerIds.filter(id=>id!==person.id);
  }
 }
}});
const total=useTotalTimeline({can,people,$,esc,iso,addDays,diff,toast,render,renderOverlay,saveState,nextTick,state,refresh:html=>{view.content=clean(html);}});
function getProject(id){return state.projects.find(p=>p.id===id)||null;}
const scopes=[
 {id:"all",name:"全部项目"},
 {id:"scope:confirmed",name:"确认项目",confirmed:true},
 {id:"scope:unconfirmed",name:"未确认项目",confirmed:false},
];
function currentFilter(){return scopes.find(scope=>scope.id===state.projectFilter)||scopes[0];}
function matchesFilter(project){
 const filter=currentFilter();
 return filter.id==="all"||(project.confirmed===true)===filter.confirmed;
}
function selectProject(project){
 if(!matchesFilter(project))state.projectFilter=scopes.find(scope=>scope.confirmed===(project.confirmed===true)).id;
 state.activeProjectId=project.id;
}
function scopeName(){return getProject(state.activeProjectId)?.name||currentFilter().name;}
function visibleProjects(){
 return state.projects.filter(project=>can("tasks","view",project.id)&&matchesFilter(project)&&(state.activeProjectId==="all"||project.id===state.activeProjectId));
}
function mineOnlyActive(){return state.mineOnly===true;}
function taskOwnedByMe(task){
 return !!state.personId&&(task.ownerIds||[]).includes(state.personId);
}
function visibleTasks(projects=visibleProjects()){
 return projects.flatMap(p=>p.tasks.map(t=>({...t,projectId:p.id,projectName:p.name,projectColor:p.color})))
  .filter(task=>!mineOnlyActive()||taskOwnedByMe(task));
}
function recalcProject(p){
 const map=new Map(p.tasks.map(t=>[t.id,t])),done=new Set(),busy=new Set();
 function place(t){
  if(done.has(t.id))return t;
  if(busy.has(t.id))return t;
  busy.add(t.id);
  let earliest=p.startDate;
  (t.deps||[]).forEach(id=>{const dep=map.get(id);if(dep){place(dep);if(!dep.end)return;const candidate=addDays(dep.end,1);if(candidate>earliest)earliest=candidate;}});
  const requested=t.manualStart&&t.manualStart>=earliest;
  if(requested)earliest=t.manualStart;
  t.start=requested&&t.allowNonWorkdayStart?earliest:nextWorkday(earliest,p.holidays||[]);
  // 允许非工作日开工时（手动拖到周末/节假日），结束日按自然日推进，覆盖灰色日期
  t.end=t.allowNonWorkdayStart?addDays(t.start,Math.max(1,Number(t.duration)||1)-1):addWorkdays(t.start,Math.max(1,Number(t.duration)||1)-1,p.holidays||[]);
  t.personDays=roleBy(t.role).external?0:Math.round((Number(t.duration)||1)*(Number(t.headcount)||1)*(Number(t.intensity)||1)*10)/10;
  busy.delete(t.id);done.add(t.id);return t;
 }
 p.tasks.forEach(place);
}
function recalcAll(){state.projects.forEach(recalcProject);}
function projectMetrics(p){
 recalcProject(p);const tasks=p.tasks||[];
 const end=tasks.reduce((m,t)=>!m||t.end>m?t.end:m,"");
 const totalDays=tasks.reduce((n,t)=>n+t.personDays,0);
 return {tasks:tasks.length,end,personDays:Math.round(totalDays*10)/10,overdue:!!(end&&p.deadline&&end>p.deadline)};
}
const view = reactive({page:"calendar", projects:[], scope:"all", productionProjectId:"", productionProjects:[], content:"", overlay:"", message:"", sync:"正在加载排期…", ready:false});
let toastTimer;
function toast(message){
 view.message=message;
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>{view.message="";},2300);
}
function saveState(files){
 const {projects, permissions, activeProjectId, projectFilter, calendarMonth, calendarViewMode, rangeStart, rangeEnd, calendarFocusDate, page, settingsProjectId}=state;
 try{localStorage.setItem("timeline-ui",JSON.stringify({activeProjectId,projectFilter,calendarMonth,calendarViewMode,rangeStart,rangeEnd,calendarFocusDate,page,settingsProjectId}));}catch{}
 for(const [module,rows] of [["projects",projects],["production",total.getProjects()]]){
  const keys=new Set(rows.map(p=>grantKey(module,p.id)));
  for(const key of keys)permissions.members[key]??=state.accountRole==="admin"?{}:{[state.accountId]:"inherit"};
  for(const key of Object.keys(permissions.members)){
   if(key.startsWith(grantKey(module,""))&&!keys.has(key))delete permissions.members[key];
  }
 }
 queueSave({projects,permissions,totalTimeline:total.getProjects(),people:people.all()},files);
}
async function loadState(){
 const {projects,permissions,totalTimeline,people:members}=await loadWorkspace(message=>{view.sync=message;});
 try{
  const preferences=JSON.parse(localStorage.getItem("timeline-ui")||"{}");
  for(const key of ["activeProjectId","projectFilter","calendarMonth","calendarViewMode","rangeStart","rangeEnd","calendarFocusDate","page","settingsProjectId"]){
   if(typeof preferences[key]==="string")state[key]=preferences[key];
  }
 }catch{}
 try{state.mineOnly=localStorage.getItem("timeline-mine-only")==="1";}catch{}
 state.calendarEventStyle="bar";
 if(state.page==="resources")state.page="calendar";
 state.calendarViewMode="project";
 const params = new URLSearchParams(window.location.search);
 const requestedTotal = params.get("total");
 const totalItems = totalTimeline || [];
 const linkedTotal = requestedTotal
  ? (requestedTotal === "latest" ? totalItems[totalItems.length - 1] : totalItems.find(item => item.id === requestedTotal))
  : null;
 total.load(totalTimeline, linkedTotal?.id);
 people.load(members);
 state.projects=projects;state.permissions=permissions;
 view.permissionsConfiguration=permissions;
 const requestedProject = params.get("project");
 const linkedProject = requestedProject ? getProject(requestedProject) : null;
 if(linkedProject)focusProjectTimeline(linkedProject);
 else if(linkedTotal && params.get("page") === "production"){ state.page = "production"; }

 const previousFilter=scopes.find(scope=>scope.id===state.activeProjectId&&scope.id!=="all");
 if(previousFilter)state.projectFilter=previousFilter.id;
 const selected=getProject(state.activeProjectId);
 if(!selected||!matchesFilter(selected)||!can("tasks","view",selected.id))state.activeProjectId="all";
 if(!getProject(state.settingsProjectId))state.settingsProjectId=projects[0]?.id||"";
}
function projectDateRange(project){
 const scheduled=project.tasks.filter(task=>task.start&&task.end);
 if(!scheduled.length)return [project.startDate,project.startDate];
 return scheduled.reduce(([start,end],task)=>[
  task.start<start?task.start:start,task.end>end?task.end:end
 ],[project.startDate,scheduled[0].end]);
}
function setCalendarAnchor(day){
 state.calendarFocusDate=day;
 state.calendarMonth=day.slice(0,7);
}
function focusProjectTimeline(project){
 recalcProject(project);
 selectProject(project);
 state.settingsProjectId=project.id;
 state.page="calendar";
 state.calendarViewMode="project";
 setCalendarAnchor(project.startDate);
}
function openProjectTimeline(id){
 const project=getProject(id);
 if(!project)return false;
 focusProjectTimeline(project);
 saveState();
 render();
 nextTick(()=>window.scrollTo(0,0));
 return true;
}
function clean(html){
 const fragment=DOMPurify.sanitize(html,{RETURN_DOM_FRAGMENT:true});
 if(state.accountRole!=="admin"){
  if(!can("tasks","create",state.activeProjectId))
   fragment.querySelectorAll('[data-action="add-task"],[data-action="add-task-date"]').forEach(el=>el.remove());
  if(state.page==="production"){
   const id=total.current()?.id;
   const gates={"tt-new-project":can("production","create"),"tt-add-task":!!id&&can("production","create",id),
    "tt-categories":!!id&&can("production","edit",id),"tt-new-category":can("production","create",id),
    "tt-remove-category":can("production","delete",id),"tt-remove-content":can("production","delete",id),
    "tt-add-content":can("production","create",id),"tt-delete-task":can("production","delete",id)};
   for(const [action,show] of Object.entries(gates))if(!show)fragment.querySelectorAll('[data-action="'+action+'"]').forEach(el=>el.remove());
   if(!can("production","edit",id))fragment.querySelectorAll(".tt-editable-cell").forEach(el=>{el.classList.remove("tt-editable-cell");el.removeAttribute("title");});
  }
 }
 if(state.page==="production"&&can("production","edit",total.current()?.id)){
  fragment.querySelectorAll("td[data-tt-edit-field=owner]").forEach(cell=>{cell.title="点击更改负责人";cell.style.cursor="pointer";});
 }
 const box=document.createElement("div");
 box.append(fragment);
 return box.innerHTML;
}
function render(){
 view.admin=state.accountRole==="admin";
 view.accounts=directory();
 if(state.page==="settings")state.page="projects";
 const taskAccess=can("tasks","view")||state.projects.some(p=>can("tasks","view",p.id));
 view.pages={
  calendar:taskAccess,tasks:taskAccess,
  projects:can("projects","view")||state.projects.some(p=>can("projects","view",p.id)),
  production:can("production","view")||total.getProjects().length>0,
  permissions:view.admin,people:view.admin
 };
 if(!Object.hasOwn(view.pages,state.page)||!view.pages[state.page])
  state.page=Object.keys(view.pages).find(page=>view.pages[page])||"empty";
 recalcAll();
 view.page=state.page;
 view.mineOnly=state.mineOnly;
 view.personId=state.personId;
 view.people=people.all();
 view.projects=state.projects.filter(p=>can("tasks","view",p.id)).map(({id,name})=>({id,name,restore:can("tasks","manage",id)&&can("projects","edit",id)}));
 const scope=state.page==="projects"?state.projects.filter(p=>can("projects","view",p.id)):visibleProjects();
 view.exportable=state.page==="production"?!!total.current()&&can("production","export",total.current().id):
  scope.length>0&&scope.every(p=>can(state.page==="projects"?"projects":"tasks","export",p.id)) && (state.page!=="projects"||visibleProjects().every(p=>can("tasks","export",p.id)));
 view.scope=state.activeProjectId;
 view.scopeName=scopeName();
 const choices=state.projects.filter(p=>matchesFilter(p)&&can("tasks","view",p.id));
 view.projectFilter=currentFilter().id;
 view.projectFilters=scopes;
 view.scopeOptions=[{id:"all",name:choices.length?"全部项目":"暂无匹配项目"},...choices.map(({id,name,client,brand})=>({id,name,client,brand}))];
 view.productionProjectId=state.page==="production"?total.current()?.id||"":"";
 view.productionProjects=view.productionProjectId?total.getProjects().map(({id,name,brand})=>({id,name,brand,restore:can("production","manage",id)&&can("production","edit",id)})):[];
 const pages={empty:()=>'<div class="empty">暂无可访问的项目</div>',people:people.page,production:total.page,calendar:pageCalendar,projects:pageProjects};
 view.deliveryProjects=state.page==="tasks"?deliveryProjects():[];
 view.content=["tasks","permissions"].includes(state.page)?"":clean((pages[state.page]||pageCalendar)());
 renderOverlay();
}
function pageTitle(title,actions=""){
 return `<div class="page-head"><div><div class="eyebrow">MULTI-PROJECT TIMELINE</div><h1>${title}</h1></div><div class="toolbar no-print">${actions}</div></div>`;
}
function pageCalendar(selectedProject=null){
 if(!selectedProject&&!view.admin&&!state.projects.some(p=>can("tasks","view",p.id)))return '<div class="empty">暂无已授权的项目</div>';
 const projects=selectedProject?[selectedProject]:visibleProjects(),tasks=visibleTasks(projects);
 const month=state.calendarMonth||"2026-12";
 const [yy,mm]=month.split("-").map(Number),year=yy,mon=mm-1;
 const project=selectedProject||projects.find(p=>p.id===state.activeProjectId);
 const mode=project?"project":"month";
 const focus=`${month}-01`;
 const monthStart=`${year}-${String(mm).padStart(2,"0")}-01`;
 const monthEnd=iso(new Date(year,mon+1,0,12));
 const rangeStart=state.rangeStart||monthStart,rangeEnd=state.rangeEnd||monthEnd;
 let viewStart=monthStart,viewEnd=monthEnd;
 if(mode==="project"){[viewStart,viewEnd]=projectDateRange(project);}
 else if(mode==="range"){viewStart=rangeStart;viewEnd=rangeEnd;}
 else if(mode==="week"){viewStart=calendarWeekStart(focus);viewEnd=addDays(viewStart,6);}
 else if(mode==="day"){viewStart=focus;viewEnd=focus;}
 const inRange=tasks.filter(t=>t.end>=viewStart&&t.start<=viewEnd);
 const activeCount=projects.filter(p=>p.tasks.some(t=>t.end>=viewStart&&t.start<=viewEnd)).length;
 const dueCount=inRange.filter(t=>t.milestone??t.phase==="deliver").length;
 let titleText="";
 if(mode==="project")titleText=viewStart===viewEnd?viewStart:`${viewStart} – ${viewEnd}`;
 else if(mode==="range")titleText=`${fmt(rangeStart)} – ${fmt(rangeEnd)}`;
 else if(mode==="month")titleText=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric"}).format(date(monthStart));
 else if(mode==="week"){
  const a=date(viewStart),b=date(viewEnd);
  const sameMonth=a.getMonth()===b.getMonth();
  titleText=sameMonth
   ? `${new Intl.DateTimeFormat("en-US",{month:"long"}).format(a)} ${a.getDate()} – ${b.getDate()}, ${b.getFullYear()}`
   : `${new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric"}).format(a)} – ${new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric"}).format(b)}`;
 }else{
  titleText=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"}).format(date(focus));
 }
 let calendarMarkup="";
 if(mode==="project")calendarMarkup=renderCalendarRange(viewStart,viewEnd,tasks,true);
 else if(mode==="range"){
  calendarMarkup=rangeStart<=rangeEnd
   ?renderCalendarRange(rangeStart,rangeEnd,tasks)
   :'<div class="empty">结束日期不能早于开始日期，请重新选择日期范围。</div>';
 }else if(mode==="month")calendarMarkup=renderCalendarMonth(year,mon,tasks);
 else if(mode==="week")calendarMarkup=renderCalendarWeek(focus,tasks);
 else calendarMarkup=renderCalendarDay(focus,tasks);
 const rangeControls=mode==="range"
  ? `<div class="calendar-range-controls">
      <label>开始日期<input type="date" id="rangeStartInput" value="${esc(rangeStart)}"></label>
      <span>至</span>
      <label>结束日期<input type="date" id="rangeEndInput" value="${esc(rangeEnd)}"></label>
      <button class="calendar-plain-btn" data-action="apply-range">应用</button>
      <button class="calendar-plain-btn" data-action="range-30">近 30 天</button>
      <button class="calendar-plain-btn" data-action="range-60">近 60 天</button>
     </div>`:"";
 const projectLabel=project?`${project.client?esc(project.client)+" · ":""}${esc(project.name)}`:"";
 return `
 <section class="calendar-component">
  <div class="event-calendar-header">
   <div class="calendar-heading">
    ${project?`<span class="calendar-heading-brand">${esc(project.client||project.type||"项目")}</span><h1>${esc(project.name)}</h1><span class="calendar-heading-range">${esc(titleText)}</span>`:`<h1>${esc(titleText)}</h1>`}
   </div>
   <div class="calendar-header-right">
    ${!selectedProject&&projects.some(p=>can("projects","manage",p.id))?`<button type="button" class="calendar-plain-btn no-print" data-action="${project?"project-members":"choose-member-project"}" data-id="${esc(project?.id||"")}">
     <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-2q0-5 7-5t7 5v2M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6"/></svg>成员管理</button>`:""}
    <button type="button" class="calendar-primary-btn" data-action="add-task"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>新增任务</button>
   </div>
  </div>
  ${rangeControls}
  ${state.mineOnly?`<div class="callout">${!state.personId?"当前账号还没有对应的团队成员，请管理员在人员管理中完善资料后再查看负责节点。":inRange.length?`正在只看 ${esc(state.accountName||"我")} 负责的节点。`:`正在只看 ${esc(state.accountName||"我")} 负责的节点。当前范围里还没有分配给你的节点，可在任务详情里指定负责人。`}</div>`:""}
  ${!projects.length?'<div class="empty">当前范围暂无项目，可在「项目列表」中修改确认状态。</div>':""}
  <div class="calendar-scroll calendar-reference-scroll">
   <div class="calendar-grid calendar-reference-grid ${project?"single-project-calendar":"all-projects-calendar"}">${calendarMarkup}</div>
  </div>
  <div class="calendar-footer">
   <div class="legend phase-legend">${phaseLegend(projects).map(ph=>`<span><i style="background:${ph.color}"></i>${esc(ph.name)}</span>`).join("")}</div>
   <div class="calendar-footnote">${inRange.length} tasks · ${activeCount} projects · ${dueCount} milestones</div>
  </div>
 </section>`;
}
function stageTextColor(color){
 const channels=color.slice(1).match(/../g);
 return "#"+channels.map(channel=>Math.round(parseInt(channel,16)*0.68).toString(16).padStart(2,"0")).join("");
}
function solidTextColor(color){
 const channels=(color||"#3159cf").replace("#","").slice(0,6).match(/../g)||["31","59","cf"];
 const [r,g,b]=channels.map(channel=>parseInt(channel,16));
 return (r*299+g*587+b*114)/1000>168?"#1f2933":"#ffffff";
}
function cloneTask(t){
 const copy=JSON.parse(JSON.stringify(t));
 return copy;
}
function calendarPointerDown(event){
 const bar=event.target.closest(".calendar-event");
 if(!bar||state.page!=="calendar"||savingTask)return;
 if(!can("tasks","edit",bar.dataset.project))return;
 const project=getProject(bar.dataset.project);
 const task=project?.tasks.find(item=>item.id===bar.dataset.id);
 if(!task)return;
 // 长节点的某个「日节点」被拖动：只移动这一天，其余日节点原地不动
 const dayNode=bar.dataset.day||"";
 const isDayBlock=bar.classList.contains("day-block")&&!!dayNode&&task.duration>1;
 function preview(shiftedStart,rawDay,originDay){
  // 拖单个日节点：目标日期 = 鼠标落到的那个 date-cell 的日期（rawDay）
  if(isDayBlock){return previewDetachDay(project,task,dayNode||originDay,rawDay||shiftedStart);}
  const day=shiftedStart;
  if(day===task.start)return {message:"开始日期未改变"};
  if(day<project.startDate)return {message:"不能早于项目启动日 "+project.startDate};
  const tasks=project.tasks.map(item=>({...item}));
  const moved=tasks.find(item=>item.id===task.id);
  moved.manualStart=day;
  moved.allowNonWorkdayStart=true;   // 手动拖动允许覆盖周末/节假日（灰色）
  recalcProject({...project,tasks});
  if(moved.start!==day&&tasks.some(item=>task.deps.includes(item.id)&&item.end>=day)){
   return {message:"需等待前置任务完成，最早可排到 "+moved.start};
  }
  const count=tasks.filter((item,i)=>item!==moved&&item.start!==project.tasks[i].start).length;
  const message=moved.start+" – "+moved.end+(count?" · 联动 "+count+" 项":"");
  return {valid:true,tasks,message,start:moved.start,end:moved.end};
 }
 // 拖单个日节点：把这一天从原任务中拆出来，成为一个独立的一天任务（其余天原地不动）
 function previewDetachDay(project,task,originDay,day){
  if(day<project.startDate)return {message:"不能早于项目启动日 "+project.startDate};
  if(originDay===day)return {message:"日期未改变"};
  const tasks=project.tasks.map(item=>({...item}));
  const moved=tasks.find(item=>item.id===task.id);
  if(!moved)return {message:"任务不存在"};
  const origStart=moved.start,origEnd=moved.end;
  // 拆分出的段一律按自然日连续（allowNonWorkdayStart=true + duration=自然日天数，含首尾）
  const makeSeg=(base,id,startDay,endDay)=>{
   const seg=cloneTask(base);seg.id=id;
   seg.manualStart=startDay;seg.allowNonWorkdayStart=true;
   seg.duration=Math.max(1,diff(startDay,endDay)+1);
   seg.intensity=1;seg.headcount=Math.max(1,seg.headcount||1);
   return seg;
  };
  const p=project;
  // 保留原 id 在剩余的某一段上，避免其它任务 depends_on 原 id 失效
  const keepId=moved.id;
  const beforeSeg=originDay>origStart?makeSeg(moved,keepId,origStart,addDays(originDay,-1)):null;
  const afterSeg=originDay<origEnd?makeSeg(moved,keepId+"-a",addDays(originDay,1),origEnd):null;
  const detached=cloneTask(moved);detached.id=keepId+"-d";
  detached.manualStart=day;detached.duration=1;detached.allowNonWorkdayStart=true;detached.isDetachedDay=true;
  const idx=tasks.indexOf(moved);
  let replace=[];
  if(beforeSeg)replace.push(beforeSeg);
  if(afterSeg)replace.push(afterSeg);
  // 若被拖那天是首日（没有 beforeSeg），把原 id 给 afterSeg 保留引用
  if(!beforeSeg&&afterSeg){afterSeg.id=keepId;replace=[afterSeg];}
  if(replace.length){tasks.splice(idx,1,...replace);}else tasks.splice(idx,1);
  tasks.push(detached);
  recalcProject({...p,tasks});
  const moved2=tasks.find(item=>item.id===detached.id);
  const message="单日节点 → "+(moved2?moved2.start+" – "+moved2.end:day);
  return {valid:true,tasks,message,start:moved2?moved2.start:day,end:moved2?moved2.end:day};
 }
 async function commit(result){
  if(!result.valid){toast(result.message);return;}
  const previous=project.tasks;
  project.tasks=result.tasks;
  savingTask=true;
  view.movingTask=true;
  try{
   saveState();
   await flush();
   render();
   toast("已保存："+result.message);
  }catch(error){
   project.tasks=previous;
   toast(error.message||"改期保存失败，已恢复原排期");
  }finally{
   savingTask=false;
   view.movingTask=false;
  }
 }
 beginCalendarDrag(event,task.start,preview,commit);
}
function isMilestoneTask(t){return t.milestone===true||(t.milestone!==false&&t.phase==="deliver");}
// 每个事项固定一个专属色：同一天不同事项颜色不同，跨天重复出现时颜色保持一致
const dayEventPalette=[
 "#0F766E","#3159CF","#B7791F","#7C3AED","#C2410C","#168B9A","#BE185D","#4D7C0F",
 "#2563EB","#0E7490","#9333EA","#B45309","#15803D","#9F1239","#0369A1","#7E22CE"
];
const dayColorCache=new WeakMap();
function projectDayColor(project,task){
 if(task&&task.id){
  const key=`${task.projectId||project?.id||""}:${task.id}`;
  let map=project?dayColorCache.get(project):null;
  if(!map&&project){map=new Map();dayColorCache.set(project,map);}
  if(map?.has(key))return map.get(key);
  let hash=0;for(let i=0;i<key.length;i++)hash=(hash*31+key.charCodeAt(i))>>>0;
  const color=dayEventPalette[hash%dayEventPalette.length];
  if(map)map.set(key,color);
  return color;
 }
 const phase=task?phaseBy(task.phase,project):null;
 if(phase&&/^#[0-9a-fA-F]{6}$/.test(phase.color||""))return phase.color;
 const color=project?.color||task?.projectColor||"";
 return /^#[0-9a-fA-F]{6}$/.test(color)?color:"#3159cf";
}
function dominantDayTask(project,tasks){
 const counts=new Map();
 for(const task of tasks){
  const phase=phaseBy(task.phase,project);
  const key=phase.id||task.phase||"";
  const current=counts.get(key);
  if(current)current.count+=1;
  else counts.set(key,{task,count:1,order:counts.size});
 }
 return [...counts.values()].sort((a,b)=>b.count-a.count||a.order-b.order)[0]?.task;
}
function dayProjectGroups(day,tasks){
 const dayTasks=tasks.filter(task=>task.start&&task.end&&task.start<=day&&task.end>=day&&(isAcceptanceNode(task)||!acceptanceDaysFor(task).has(day)))
  .sort((a,b)=>a.start.localeCompare(b.start)||String(a.name||"").localeCompare(String(b.name||""),"zh"));
 const groups=[],seen=new Map();
 for(const task of dayTasks){
  const key=task.projectId;
  if(!seen.has(key)){
   const project=getProject(task.projectId);
   const group={project,color:"",tasks:[]};
   seen.set(key,group);groups.push(group);
  }
  seen.get(key).tasks.push(task);
 }
 for(const group of groups)group.color=projectDayColor(group.project,dominantDayTask(group.project,group.tasks));
 return groups;
}
function calendarBarMode(){return state.calendarEventStyle==="bar";}
function dateFillAttrs(day,tasks){
 return {cls:"",style:""};
}
const holidayNames={
 "01-01":"元旦",
 "2026-02-17":"春节","2026-02-18":"春节","2026-02-19":"春节","2026-02-20":"春节","2026-02-23":"春节",
 "2026-04-06":"清明节","2026-05-01":"劳动节","2026-06-19":"端午节","2026-09-25":"中秋节",
 "2026-10-01":"国庆节","2026-10-02":"国庆节","2026-10-03":"国庆节","2026-10-04":"国庆节","2026-10-05":"国庆节","2026-10-06":"国庆节","2026-10-07":"国庆节",
 "2027-02-06":"春节","2027-02-07":"春节","2027-02-08":"春节","2027-02-09":"春节","2027-02-10":"春节","2027-02-11":"春节",
 "2027-04-05":"清明节","2027-05-01":"劳动节","2027-06-09":"端午节","2027-09-15":"中秋节",
 "2027-10-01":"国庆节","2027-10-02":"国庆节","2027-10-03":"国庆节","2027-10-04":"国庆节","2027-10-05":"国庆节","2027-10-06":"国庆节","2027-10-07":"国庆节",
 "2028-01-26":"春节","2028-01-27":"春节","2028-01-28":"春节","2028-01-29":"春节","2028-02-02":"春节",
 "2028-04-04":"清明节","2028-05-01":"劳动节","2028-05-28":"端午节","2028-10-03":"中秋节",
 "2028-10-01":"国庆节","2028-10-02":"国庆节","2028-10-04":"国庆节","2028-10-05":"国庆节","2028-10-06":"国庆节","2028-10-07":"国庆节"
};
function holidayName(day,holidays=[]){
 if(!isHoliday(day,holidays))return "";
 return holidayNames[day]||holidayNames[String(day).slice(5)]||"节假日";
}
function calendarWeekdayHeader(upper=false){
 const names=upper?["SUN","MON","TUE","WED","THU","FRI","SAT"]:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
 return `<div class="weekday-row">${names.map((name,index)=>`<div class="weekday${index===0||index===6?" weekend-weekday":""}">${name}</div>`).join("")}</div>`;
}
function renderCalendarDayTask(task,day,multi,color){
 const p=getProject(task.projectId),phase=phaseBy(task.phase,p);
 color=color||projectDayColor(p,task);
 const milestone=isMilestoneTask(task);
 const confirmed=taskDeliveryConfirmed(task);
 const nameText=`${milestone?`<b class="day-accept" aria-hidden="true">验收</b>`:""}${esc(task.name)}${confirmed?`<i class="day-confirmed" aria-hidden="true">✓已确认</i>`:""}`;
 const style=`--project-color:${color};--event-bg:${color};--event-text:${solidTextColor(color)}`;
 return `<button type="button" class="calendar-event day-block ${multi?"multi-project-event":"single-project-event"}${milestone?" milestone-event":""}" data-action="open-task" data-project="${esc(task.projectId)}" data-id="${esc(task.id)}" data-day="${esc(day)}" style="${style}" title="${esc(p?.name||"项目")} · ${esc(phase.name)} · ${esc(task.name)} · ${esc(projectTaskStatus(task))}${milestone?" · 重要节点":""}${confirmed?" · 附件已上传并确认":""}"><span class="event-name">${nameText}</span></button>`;
}
function spanLabel(task,endDay=task.end){
 const end=date(endDay);
 return `${end.getMonth()+1}/${end.getDate()} ${task.name||""}`;
}
function taskDeliveryConfirmed(task){
 const files=(task.deliveryAttachments||[]).filter(file=>file&&(file.id||file.name));
 if(!files.length)return false;
 const status=savedTaskStatus(task);
 if(status!=="已完成")return false;
 const deliverables=task.deliverables||[];
 return !deliverables.length||deliverables.every(name=>files.some(file=>file.item===name));
}
const snapshotKey=Symbol("snapshot");
function historyCalendar(project){
 const tasks=project.tasks.map(t=>({...t,projectId:project.id,[snapshotKey]:project}));
 const [start,end]=projectDateRange(project);
 const markup=renderCalendarRange(start,end,tasks,true,[project]);
 return clean(markup.replaceAll('data-action="open-task"','data-history-task="true"')
  .replaceAll('data-action="open-day"','data-history-day="true"')
  .replaceAll('查看这一天全部人员的任务','查看当日历史节点'));
}
function rawSpanWorkdays(task){
 const holidays=(task[snapshotKey]||getProject(task.projectId))?.holidays||[];
 const days=[];
 for(let day=task.start;day<=task.end;day=addDays(day,1)){
  if(isWorkday(day,holidays))days.push(day);
 }
 if(days.length)return days;
 for(let day=task.start;day<=task.end;day=addDays(day,1))days.push(day);
 return days;
}
function isAcceptanceNode(task){
 return !!task?.start&&!!task?.end&&isMilestoneTask(task)&&rawSpanWorkdays(task).length===1;
}
function sameAcceptanceWork(work,acceptance){
 if(!work||!acceptance||work.id===acceptance.id)return false;
 if(work.phase&&acceptance.phase&&work.phase===acceptance.phase)return true;
 const workId=String(work.id||""),acceptanceId=String(acceptance.id||"");
 return !!workId&&!!acceptanceId&&(acceptanceId.startsWith(workId+"-")||workId.startsWith(acceptanceId+"-"));
}
function acceptanceDaysFor(task){
 const project=task[snapshotKey]||getProject(task.projectId);
 const days=new Set();
 if(!project||isAcceptanceNode(task))return days;
 for(const other of project.tasks||[]){
  if(!isAcceptanceNode(other)||!sameAcceptanceWork(task,other))continue;
  days.add(rawSpanWorkdays({...other,projectId:project.id,[snapshotKey]:project})[0]);
 }
 return days;
}
function spanWorkdays(task){
 const days=rawSpanWorkdays(task);
 if(days.length<2)return days;
 const blocked=acceptanceDaysFor(task);
 if(!blocked.size)return days;
 const kept=days.filter(day=>!blocked.has(day));
 return kept.length?kept:days;
}
function renderSpanBoard(weekStart,tasks,multi=state.activeProjectId==="all",holidays=[],viewStart=null,viewEnd=null,monthFilter=null){
 const weekEnd=addDays(weekStart,6);
 const groups=[];
 for(const task of tasks){
  if(!task.start||!task.end||task.start>weekEnd||task.end<weekStart)continue;
  const included=spanWorkdays(task);
  const includedSet=new Set(included);
  const firstDay=included[0],lastDay=included[included.length-1];
  const runs=[];
  for(const day of included){
   if(day<weekStart||day>weekEnd)continue;
   if(viewStart&&day<viewStart)continue;
   if(viewEnd&&day>viewEnd)continue;
   const previous=runs[runs.length-1];
   if(previous&&addDays(previous.toDay,1)===day)previous.toDay=day;
   else runs.push({task,fromDay:day,toDay:day});
  }
  if(!runs.length)continue;
  const label=spanLabel(task,lastDay);
  const confirmed=taskDeliveryConfirmed(task);
  const labelCols=Math.min(3,Math.max(1,Math.ceil(([...label].length+(confirmed?3:0)+(included.length===1?2:0))/4)));
  const checkpoint=included.length===1;
  runs.forEach((run,index)=>{
   run.checkpoint=checkpoint;
   run.confirmed=confirmed;
   run.from=diff(weekStart,run.fromDay);
   run.to=diff(weekStart,run.toDay);
   run.starts=!includedSet.has(addDays(run.fromDay,-1));
   run.ends=run.toDay===lastDay;
   run.continues=includedSet.has(addDays(run.toDay,1));
   run.gapEnd=!run.continues&&!run.ends;
   run.showLabel=index===runs.length-1;
   run.label=label;
   run.firstDay=firstDay;
   run.lastDay=lastDay;
   if(!run.showLabel){
    run.beforeLabel=false;
    run.insideLabel=false;
    run.occupyFrom=run.from;
    run.occupyTo=run.to;
    return;
   }
   const blockedAfter=acceptanceDaysFor(task).has(addDays(run.toDay,1));
   const insideLabel=!run.ends||run.to+labelCols>6||blockedAfter;
   const beforeLabel=insideLabel&&run.ends&&(run.to-run.from+1)<2&&run.from>0;
   if(checkpoint){
    const before=run.to+labelCols>6&&run.from>0;
    run.beforeLabel=before;
    run.insideLabel=false;
    run.occupyFrom=before?Math.max(0,run.from-labelCols):run.from;
    run.occupyTo=before?run.to:Math.min(6,run.to+labelCols);
    return;
   }
   run.beforeLabel=beforeLabel;
   run.occupyFrom=beforeLabel?Math.max(0,run.from-labelCols):run.from;
   run.occupyTo=insideLabel?run.to:run.to+labelCols;
   run.insideLabel=insideLabel;
  });
  groups.push({
   task,runs,
   from:runs[0].from,
   occupyFrom:Math.min(...runs.map(run=>run.occupyFrom)),
   occupyTo:Math.max(...runs.map(run=>run.occupyTo)),
   length:runs[runs.length-1].to-runs[0].from
  });
 }
 groups.sort((a,b)=>a.from-b.from||b.length-a.length||String(a.task.name||"").localeCompare(String(b.task.name||""),"zh"));
 const laneEnds=[];
 const segments=[];
 for(const group of groups){
  let lane=laneEnds.findIndex(end=>end<group.occupyFrom);
  if(lane<0){lane=laneEnds.length;laneEnds.push(group.occupyTo);}
  else laneEnds[lane]=group.occupyTo;
  for(const run of group.runs){
   run.lane=lane;
   segments.push(run);
  }
 }
 let shades="";
 for(let i=0;i<7;i++){
  const day=addDays(weekStart,i);
  const outside=(viewStart&&day<viewStart)||(viewEnd&&day>viewEnd)||(monthFilter!==null&&date(day).getMonth()!==monthFilter);
  const cls=dateCellClasses(day,{holidays},outside?"outside":"");
  if(cls.includes("weekend")||cls.includes("holiday"))shades+=`<span class="weekend-shade ${cls}" style="left:${i*100/7}%;width:${100/7}%"></span>`;
 }
 const bars=segments.map(segment=>{
  const task=segment.task,p=getProject(task.projectId),phase=phaseBy(task.phase,p);
  const color=phase.color||p?.color||"#2563eb";
  const span=segment.occupyTo-segment.occupyFrom+1;
  const barSpan=segment.to-segment.from+1;
  const barWidth=(barSpan/span)*100;
  const label=segment.label;
  const confirmedMark=segment.confirmed&&segment.showLabel?`<span class="span-confirmed" aria-hidden="true"><svg viewBox="0 0 16 16" width="11" height="11"><path d="M3.2 8.3 6.4 11.4 12.8 4.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>已确认</span>`:"";
  const confirmedTitle=segment.confirmed?" · 附件已上传并确认":"";
  if(segment.checkpoint){
   const classes=["calendar-event","span-event","span-checkpoint",segment.confirmed?"is-confirmed":"",segment.beforeLabel?"span-before":""].filter(Boolean).join(" ");
   const style=`grid-column:${segment.occupyFrom+1} / ${segment.occupyTo+2};grid-row:${segment.lane+1};--event-bg:${color};--event-text:${solidTextColor(color)}`;
   const mark=`<span class="span-check" aria-hidden="true"><svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.2 8.3 6.4 11.4 12.8 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>${segment.confirmed?"已确认":"验收"}</span>`;
   const caption=`<span class="event-name span-label">${esc(label)}</span>`;
   return `<button type="button" class="${classes}" data-action="open-task" data-project="${esc(task.projectId)}" data-id="${esc(task.id)}" data-day="${esc(segment.firstDay)}" data-from="${segment.from}" data-to="${segment.to}" data-lane="${segment.lane + 1}" style="${style}" title="验收节点 · ${esc(p?.name||"项目")} · ${esc(phase.name)} · ${esc(task.name)} · ${esc(segment.firstDay)}${confirmedTitle}">${mark}${caption}</button>`;
  }
  const classes=["calendar-event","span-event",segment.starts?"span-start":"span-continue",segment.continues?"span-open":"span-end",segment.gapEnd?"span-gap-end":"",segment.beforeLabel?"span-before":segment.insideLabel?"span-inside":"",segment.showLabel?"":"span-quiet",segment.confirmed?"is-confirmed":""].filter(Boolean).join(" ");
  const style=`grid-column:${segment.occupyFrom+1} / ${segment.occupyTo+2};grid-row:${segment.lane+1};--bar-width:${barWidth}%;--event-bg:${color};--event-text:${solidTextColor(color)}`;
  const diamond=segment.ends?`<span class="span-diamond" aria-hidden="true"></span>`:"";
  const caption=`<span class="event-name span-label">${esc(label)}</span>`;
  return `<button type="button" class="${classes}" data-action="open-task" data-project="${esc(task.projectId)}" data-id="${esc(task.id)}" data-day="${esc(segment.firstDay)}" data-from="${segment.from}" data-to="${segment.to}" data-lane="${segment.lane + 1}" style="${style}" title="${esc(p?.name||"项目")} · ${esc(phase.name)} · ${esc(task.name)} · ${esc(segment.firstDay)} – ${esc(segment.lastDay)}${confirmedTitle}"><span class="span-bar"></span>${diamond}${confirmedMark}${caption}</button>`;
 }).join("");
 const rows=Math.max(1,laneEnds.length);
 return `<div class="event-lanes span-lanes" style="grid-template-rows:repeat(${rows},var(--span-row))">${shades}${bars}</div>`;
}
function weekShadeHtml(weekStart,days,holidays){
 const cells=[];
 for(let i=0;i<days;i++){
  const ds=addDays(weekStart,i),d=date(ds);
  const weekend=d.getDay()===0||d.getDay()===6;
  const holiday=isHoliday(ds,holidays);
  if(!weekend&&!holiday)continue;
  const cls=holiday?"holiday":"weekend";
  cells.push(`<i class="weekend-shade ${cls}" style="left:${i*100/7}%;width:${100/7}%"></i>`);
 }
 return cells.join("");
}
function renderCalendarTaskBar(seg,multi=state.activeProjectId==="all"){
 const t=seg.t,p=t[snapshotKey]||getProject(t.projectId),phase=phaseBy(t.phase,p),color=phase.color;
 const label=multi?`${p?.name||"项目"} · ${phase.name}`:"";
 const milestone=isMilestoneTask(t);
 const confirmed=taskDeliveryConfirmed(t);
 const style=milestone
  ?`--project-color:${color};--event-bg:${color};--event-text:#ffffff`
  :`--project-color:${color};--event-bg:${color}20;--event-text:${stageTextColor(color)}`;
 const nameText=`${milestone?`<b aria-hidden="true">★</b>`:""}${esc(t.name)}${confirmed?`<i class="day-confirmed" aria-hidden="true">✓已确认</i>`:""}`;
 return `<button type="button" class="calendar-event ${multi?"multi-project-event":"single-project-event"}${milestone?" milestone-event":""}${confirmed?" is-confirmed":""}" data-action="open-task" data-project="${esc(t.projectId)}" data-id="${esc(t.id)}" style="grid-column:${seg.startCol}/${seg.endCol};grid-row:${seg.lane+1};${style}" title="${esc(p?.name||"项目")} · ${esc(phase.name)} · ${esc(t.name)} · ${esc(projectTaskStatus(t))}${milestone?" · 重要节点":""}${confirmed?" · 附件已上传并确认":""}">${multi?`<span class="event-project">${esc(label)}</span>`:""}<span class="event-name">${nameText}</span></button>`;
}
function renderCalendarEvents(weekStart,tasks,multi,holidays,viewStart,viewEnd,monthFilter){
 const weekEnd=addDays(weekStart,6);
 const segs=[];
 tasks.forEach(t=>{
  if(!t.start||!t.end||t.end<weekStart||t.start>weekEnd)return;
  const included=spanWorkdays(t).filter(day=>day>=weekStart&&day<=weekEnd&&(!viewStart||day>=viewStart)&&(!viewEnd||day<=viewEnd));
  // Merge consecutive scheduled days, leaving actual gaps and week boundaries intact.
  let run;
  for(const day of included){
   const col=diff(weekStart,day)+1;
   if(run&&run.endCol===col)run.endCol++;
   else{
    run={t,startCol:col,endCol:col+1};
    segs.push(run);
   }
  }
 });
 segs.sort((a,b)=>a.startCol-b.startCol||b.endCol-a.endCol);
 const laneEnds=[];
 segs.forEach(seg=>{
  let lane=laneEnds.findIndex(e=>e<=seg.startCol);
  if(lane<0){lane=laneEnds.length;laneEnds.push(seg.endCol);}
  else laneEnds[lane]=seg.endCol;
  seg.lane=lane;
 });
 const laneCount=Math.max(1,laneEnds.length);
 let html=`<div class="event-lanes" style="grid-template-rows:repeat(${laneCount},var(--calendar-event-row))">${weekShadeHtml(weekStart,7,holidays)}`;
 for(const seg of segs)html+=renderCalendarTaskBar(seg,multi);
 html+='</div>';
 return html;
}
function renderDayBoard(weekStart,tasks,multi=state.activeProjectId==="all",holidays=[],viewStart=null,viewEnd=null,monthFilter=null){
 const today=iso(new Date());
 let html=`<div class="day-board">`;
 for(let i=0;i<7;i++){
  const day=addDays(weekStart,i);
  const outside=(viewStart&&day<viewStart)||(viewEnd&&day>viewEnd)||(monthFilter!==null&&date(day).getMonth()!==monthFilter);
  const cls=dateCellClasses(day,{holidays},[outside?"outside":"",day===today?"today":""].join(" ").trim());
  // 周末 / 节假日不排工期：格内不铺任务色块，保留灰底
  const isNonWorkday=isHoliday(day,holidays)||date(day).getDay()===0||date(day).getDay()===6;
  const groups=isNonWorkday?[]:dayProjectGroups(day,tasks);
  html+=`<div class="day-board-cell ${cls}" data-drop-date="${day}">`;
  if(isNonWorkday){
   const name=holidayName(day,holidays);
   if(name)html+=`<span class="day-holiday-name">${esc(name)}</span>`;
  }
  for(const group of groups){
   const projectLabel=multi&&groups.length>1?`<span class="event-project">${esc(group.project?.name||"项目")}</span>`:"";
   html+=`<div class="day-fill${group.tasks.length>1?" has-many":""}" data-project="${esc(group.project?.id||"")}" style="--event-bg:${group.color};--event-text:${solidTextColor(group.color)}">${projectLabel}${group.tasks.map(task=>renderCalendarDayTask(task,day,multi,group.color)).join("")}</div>`;
  }
  html+=`</div>`;
 }
 return html+`</div>`;
}
function dateCellClasses(ds,project=null,base=""){
 const d=date(ds);
 const classes=[base];
 if(d.getDay()===0||d.getDay()===6)classes.push("weekend");
 const holidays=project?(project.holidays||[]):[];
 if(isHoliday(ds,holidays))classes.push("holiday");
 return classes.filter(Boolean).join(" ");
}

function renderCalendarRange(start,end,tasks,completeProject=false,scope=visibleProjects()){
 const total=diff(start,end)+1;
 if(total<1||(!completeProject&&total>366))return '<div class="empty">自定义日期范围请控制在 366 天以内，建议缩小日期范围查看。</div>';
 // 节假日来自当前筛选出的项目（多项目时取并集）
 const holidays=[...new Set(scope.flatMap(p=>p.holidays||[]))];
 const project={holidays};
 // 日期排列按周网格：第一列＝星期日（对齐项目单的周表样式）
 const gridStart=calendarWeekStart(start);            // 含 start 的那一周的星期日
 const gridEnd=addDays(calendarWeekStart(end),6);      // 含 end 的那一周的星期六
 const span=diff(gridStart,gridEnd)+1;                  // 总天数（整周）
 let html=calendarWeekdayHeader(true);
 const today=iso(new Date());
 const offsets=[];
 if(span<=366+6){
  for(let offset=0;offset<span;offset+=7)offsets.push(offset);
 }else{
  const occupiedWeeks=new Set();
  for(const task of tasks){
   const first=Math.max(0,Math.floor(diff(gridStart,task.start)/7)*7);
   const last=diff(gridStart,task.end);
   for(let offset=first;offset<=last;offset+=7)occupiedWeeks.add(offset);
  }
  offsets.push(...[...occupiedWeeks].sort((a,b)=>a-b));
 }
 for(const offset of offsets){
  const weekStart=addDays(gridStart,offset);
  html+='<div class="calendar-week"><div class="date-row">';
  for(let i=0;i<7;i++){
   const ds=addDays(weekStart,i);
   const inRange=ds>=start&&ds<=end;
   const fill=dateFillAttrs(ds,tasks);
   if(inRange){
    const d=date(ds);
    const cls=dateCellClasses(ds,project,ds===today?"today":"")+fill.cls;
    html+=`<button type="button" class="date-cell ${cls}" data-action="open-day" data-date="${ds}" title="查看这一天全部人员的任务"${fill.style}><span class="date-number">${d.getMonth()+1}/${d.getDate()}</span></button>`;
   }else{
    const d=date(ds);
    const cls=dateCellClasses(ds,project,"outside")+fill.cls;
    html+=`<div class="date-cell ${cls}" data-drop-date="${ds}"${fill.style}><span class="date-number">${d.getMonth()+1}/${d.getDate()}</span></div>`;
   }
  }
  html+='</div>';
  html+=renderCalendarEvents(weekStart,tasks,!completeProject&&state.activeProjectId==="all",holidays,start,end);
  html+='</div>';
 }
 return html;
}
function calendarWeekStart(day){
 const d=date(day);d.setDate(d.getDate()-d.getDay());return iso(d);
}
function renderCalendarWeekRow(weekStart,tasks,monthFilter=null){
 const holidays=[...new Set(visibleProjects().flatMap(p=>p.holidays||[]))];
 const project={holidays};
 let html='<div class="calendar-week"><div class="date-row">';
 for(let i=0;i<7;i++){
  const ds=addDays(weekStart,i),d=date(ds);
  const outside=monthFilter!==null&&d.getMonth()!==monthFilter;
  const today=ds===iso(new Date());
  const fill=dateFillAttrs(ds,tasks);
  const cls=dateCellClasses(ds,project,[outside?"outside":"",today?"today":""].join(" ").trim())+fill.cls;
  html+=`<button type="button" class="date-cell ${cls}" data-action="open-day" data-date="${ds}" aria-label="查看 ${ds} 全部人员的任务" title="查看这一天全部人员的任务"${fill.style}><span class="date-number">${d.getDate()}</span></button>`;
 }
 html+='</div>';
 html+=renderCalendarEvents(weekStart,tasks,state.activeProjectId==="all",holidays,null,null,monthFilter);
 html+='</div>';
 return html;
}
function renderCalendarMonth(year,month,tasks){
 const first=new Date(year,month,1,12),last=new Date(year,month+1,0,12);
 const gridStart=new Date(first);gridStart.setDate(first.getDate()-first.getDay());
 const gridEnd=new Date(last);gridEnd.setDate(last.getDate()+6-last.getDay());
 let html=calendarWeekdayHeader();
 for(let ws=new Date(gridStart);ws<=gridEnd;ws.setDate(ws.getDate()+7)){
  html+=renderCalendarWeekRow(iso(ws),tasks,month);
 }
 return html;
}
function renderCalendarWeek(focus,tasks){
 const start=calendarWeekStart(focus);
 return `${calendarWeekdayHeader()}${renderCalendarWeekRow(start,tasks,null)}`;
}
function renderCalendarDay(focus,tasks){
 const d=date(focus),today=focus===iso(new Date());
 const list=tasks.filter(t=>t.start&&t.end&&t.start<=focus&&t.end>=focus&&spanWorkdays(t).includes(focus)).sort((a,b)=>a.start.localeCompare(b.start));
 const header=`<div class="day-view-header"><div class="day-view-date"><span class="day-view-number ${today?"today":""}">${d.getDate()}</span><div><strong>${new Intl.DateTimeFormat("en-US",{weekday:"long"}).format(d)}</strong><small>${new Intl.DateTimeFormat("en-US",{month:"long",day:"numeric",year:"numeric"}).format(d)}</small></div></div><button class="calendar-plain-btn" data-action="add-task-date" data-date="${focus}">＋ Add task</button></div>`;
 if(!list.length)return `${header}<div class="day-empty"><span>Nothing scheduled</span><button class="calendar-primary-btn" data-action="add-task-date" data-date="${focus}">＋ New event</button></div>`;
 const cards=list.map(t=>{
  const p=getProject(t.projectId),phase=phaseBy(t.phase,p),color=phase.color;
  return `<button class="day-event-card" data-action="open-task" data-project="${esc(t.projectId)}" data-id="${esc(t.id)}" style="--event-color:${color};--event-bg:${color}18;--event-text:${stageTextColor(color)}"><span class="day-event-dot"></span><span class="day-event-copy"><strong>${esc(t.name)}</strong><small>${state.activeProjectId==="all"?esc(p?.name||"项目")+" · ":""}${esc(phase.name)} · ${fmt(t.start)} – ${fmt(t.end)}</small></span><span class="day-event-open">Open ›</span></button>`;
 }).join("");
 return `${header}<div class="day-event-list">${cards}</div>`;
}
function projectCardIcon(name){
 const paths={folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 11h18"/>',video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',camera:'<path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3"/>',design:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',tasks:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="m8 10 2 2 5-5M8 16h8"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',flag:'<path d="M5 21V4m0 1c5-4 9 4 14 0v11c-5 4-9-4-14 0"/>'};
 return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.folder}</svg>`;
}
function ownerButton(project){
 const names=(project.ownerIds||[]).map(people.get).filter(Boolean).map(person=>person.name);
 const labels=names.slice(0,2).map(name=>`<b>${esc(name)}</b>`).join("");
 return `<button ${can("projects","edit",project.id)?"":"disabled"} type="button" class="portfolio-owners" data-action="edit-owners" data-id="${esc(project.id)}" title="${esc(names.join("、")||"指定负责人")}" aria-label="${esc(project.name)}，编辑项目负责人：${esc(names.join("、")||"未指定")}">
  <span>项目负责人</span>${labels||"<em>＋ 指定负责人</em>"}
  ${names.length>2?`<small>+${names.length-2}</small>`:""}
  ${names.length?`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5H5v14h14v-7m-9 2 1-4 7-7 3 3-7 7z"/></svg>`:""}
 </button>`;
}
async function saveOwners(ids){
 const editor=view.ownerEditor;
 const project=getProject(editor.id);
 if(editor.taskId && state.selectedTask?.taskId===editor.taskId){
  state.selectedTask.pendingOwners=[...ids];
  view.ownerEditor=null;
  const button=$("#editTaskOwners");
  if(button)button.innerHTML=ownerSummary({ownerIds:ids})+'<span class="task-owners-chevron" aria-hidden="true">⌄</span>';
  return;
 }
 const target=editor.taskId?project.tasks.find(task=>task.id===editor.taskId):project;
 if(!target)throw new Error("未找到要保存负责人的任务");
 const previous=target.ownerIds;
 target.ownerIds=[...ids];
 try{
  saveState();
  await flush();
 }catch{
  if(previous===undefined)delete target.ownerIds;
  else target.ownerIds=previous;
  throw new Error("负责人保存失败，请刷新后重试");
 }
 view.ownerEditor=null;
 render();
 toast(editor.taskId?"任务负责人已更新":"项目负责人已更新");
}
function projectStatuses(p){
 const confirmed=p.confirmed===true;
 const tone={"进行中":"is-active","待启动":"is-pending","已完成":"is-done"}[p.status]||"is-other";
 return `<div class="card-statuses">
  <select ${can("projects","edit",p.id)?"":"disabled"} class="portfolio-status ${confirmed?"is-done":""}" data-project-field="confirmed" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 确认状态">
   <option value="yes" ${confirmed?"selected":""}>确认项目</option><option value="no" ${confirmed?"":"selected"}>未确认项目</option>
  </select>
  <select ${can("projects","edit",p.id)?"":"disabled"} class="portfolio-status ${tone}" data-project-field="status" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 项目状态">
   ${[...new Set(["待启动","进行中","已完成",p.status])].map(x=>`<option ${x===p.status?"selected":""}>${esc(x)}</option>`).join("")}
  </select></div>`;
}
function pageProjects(){
 const authorized=state.projects.filter(p=>can("projects","view",p.id));
 const q=state.projectSearch.trim().toLowerCase(),status=state.projectStatusFilter||"all";
 const list=authorized.filter(p=>(p.name+" "+p.client+" "+p.type).toLowerCase().includes(q)&&(status==="all"||p.status===status));
 const allTasks=authorized.reduce((n,p)=>n+p.tasks.length,0);
 const allDays=authorized.reduce((n,p)=>n+projectMetrics(p).personDays,0);
 const totals=[{name:"项目总数",value:authorized.length,desc:"当前系统中的项目",icon:"folder",color:"#0f766e"},{name:"任务总数",value:allTasks,desc:"所有项目合计",icon:"tasks",color:"#2563eb"},{name:"预估总人天",value:allDays.toFixed(1),desc:"所有项目合计",icon:"clock",color:"#7c3aed"},{name:"进行中项目",value:authorized.filter(p=>p.status==="进行中").length,desc:"项目状态统计",icon:"flag",color:"#b45309"}];
 return `<div class="portfolio-page">`+pageTitle("项目列表",can("projects","create")?`<button class="btn" data-action="new-project">＋ 新建项目</button>`:"")+
 `<div class="stats portfolio-stats">${totals.map(x=>`<div class="stat portfolio-stat" style="--accent:${x.color}"><div><span>${x.name}</span><strong>${x.value}</strong><small>${x.desc}</small></div><i class="portfolio-stat-icon">${projectCardIcon(x.icon)}</i></div>`).join("")}</div>
 <section class="panel portfolio-panel"><div class="portfolio-header"><div><div class="portfolio-title"><h2>全部项目</h2><span class="portfolio-count">${list.length} / ${authorized.length}</span></div></div><div class="portfolio-filters"><label class="portfolio-search">${projectCardIcon('search')}<input id="projectSearch" type="text" aria-label="搜索项目" placeholder="搜索项目 / 品牌 / 类型" value="${esc(state.projectSearch)}"></label><select id="projectStatusFilter" aria-label="按项目状态筛选">${[["all","全部状态"],["进行中","进行中"],["待启动","待启动"],["已完成","已完成"]].map(([v,n])=>`<option value="${v}" ${v===status?"selected":""}>${n}</option>`).join("")}</select></div></div>
 <div class="project-grid portfolio-grid">${list.map(p=>{const m=projectMetrics(p),done=p.tasks.filter(t=>projectTaskStatus(t)==="已完成").length,pct=Math.min(100,Math.round(done/Math.max(1,p.tasks.length)*100));const color=/^#[0-9a-fA-F]{6}$/.test(p.color||"")?p.color:"#0f766e";const icon=/平面|拍摄|摄影/.test(p.type)?"camera":/设计|电商/.test(p.type)?"design":/视频|影视/.test(p.type)?"video":"folder";return `<article class="project-card portfolio-card" style="--accent:${color}">
  <div class="portfolio-card-top"><span class="portfolio-project-icon">${projectCardIcon(icon)}</span>${projectStatuses(p)}</div>
  <div class="portfolio-identity"><h3 title="${esc(p.name)}">${esc(p.name)}</h3>${ownerButton(p)}</div>
  <div class="portfolio-metrics"><div><span>任务数量</span><strong>${p.tasks.length}<small> 个</small></strong></div><div><span>预计投入</span><strong>${m.personDays.toFixed(1)}<small> 人天</small></strong></div></div>
  <div class="portfolio-dates">${projectCardIcon('calendar')}<div><span>启动日期</span><strong>${esc(p.startDate)}</strong></div><span class="portfolio-date-arrow">→</span><div><span>计划交付</span><strong>${esc(p.deadline)}</strong></div></div>
  <div class="portfolio-progress-area"><div class="portfolio-progress-label"><span>任务完成进度 <small>${done}/${p.tasks.length}</small></span><strong>${pct}%</strong></div><div class="project-progress" role="progressbar" aria-label="任务完成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><b style="width:${pct}%"></b></div></div>
  <div class="portfolio-card-actions">
   ${can("tasks","view",p.id)?`<button class="portfolio-open" data-action="select-project" data-id="${esc(p.id)}">查看排期</button>`:""}
   ${can("projects","manage",p.id)?`<button class="portfolio-settings" data-action="project-members" data-id="${esc(p.id)}">成员管理</button>`:""}
   ${can("projects","edit",p.id)||can("projects","delete",p.id)?`<button class="portfolio-settings" data-action="edit-project" data-id="${esc(p.id)}">编辑</button>`:""}
  </div>
 </article>`;}).join("")||'<div class="empty portfolio-empty">没有匹配的项目，请调整搜索词或状态筛选。</div>'}</div></section></div>`;
}
function deliveryProjects(){
 return visibleProjects().map(project=>{
  return {...project,canEdit:can("tasks","edit",project.id),canCreate:can("tasks","create",project.id),tasks:project.tasks.filter(task=>!mineOnlyActive()||taskOwnedByMe(task)).map((task,index)=>{
   const phase=phaseBy(task.phase,project);
   return {...task,order:index+1,
    status:projectTaskStatus(task),phase:{...phase,key:JSON.stringify([phase.name,phase.color]),textColor:stageTextColor(phase.color)},
    role:roleBy(task.role),
    owners:(task.ownerIds||[]).map(people.get).filter(Boolean).map(person=>({
     id:person.id,name:person.name,title:titleParts(person)[0],
    })),
    deliverables:task.deliverables||[],
   };
  })};
 });
}
async function savePermissions(configuration){
 if(view.permissionsSaving)return;
 const previous=state.permissions;
 configuration={...previous,roles:configuration.roles};
 state.permissions=configuration;
 view.permissionsSaving=true;
 try{
  saveState();
  await flush();
  view.permissionsConfiguration=configuration;
  toast("权限设置已保存");
 }catch{
  state.permissions=previous;
  toast("权限设置保存失败，请重试");
 }finally{
  view.permissionsSaving=false;
 }
}

function renderOverlay(){
 view.overlay=clean(overlayHtml());
 if(state.selectedTask)nextTick(()=>{
  const task=selectedDeliveryTask();
  renderDeliverableRows(task?.deliverables||[]);
  previewTaskSchedule();
  const selected=state.selectedTask;
  if(!selected||selected.draft)return;
  const drawer=$("#overlayRoot .task-detail");
  if(!can("tasks","delete",selected.projectId))drawer?.querySelector(".task-delete")?.remove();
  if(!can("tasks","edit",selected.projectId)){
   drawer?.querySelectorAll(".task-attachment-actions,.deliverable-add,[data-action=save-task],.delivery-rename span").forEach(el=>el.remove());
   drawer?.querySelectorAll("input,select,textarea,.delivery-rename,.task-owners-pick").forEach(el=>el.disabled=true);
  }
 });
}
function overlayHtml(){
 if(state.modal==="member-projects"){
  const projects=visibleProjects().filter(p=>can("projects","manage",p.id));
  return `<div class="dialog-back" data-action="close-modal"><section class="dialog" role="dialog" aria-label="选择项目" data-action="stop">
   <div class="panel-head"><h2>选择项目</h2><button class="btn-line" data-action="close-modal" aria-label="关闭">×</button></div>
   <div class="member-project-list">${projects.map(p=>`<button class="btn-line" data-action="project-members" data-id="${esc(p.id)}">${esc(p.name)}<span aria-hidden="true">›</span></button>`).join("")}</div>
  </section></div>`;
 }
 if(state.page==="people")return people.modal();
 if(state.page==="production")return total.modal();

 if(state.modal==="project"){
  return `<div class="dialog-back" data-action="close-modal"><div class="dialog" data-action="stop">
   <div class="panel-head"><div><h2>新建项目</h2><p>创建后可在项目 TIMELINE中维护任务。</p></div><button class="btn-line" data-action="close-modal">关闭 ×</button></div>
   <div class="grid-2">
    <label class="field">项目名称<input id="newProjectName" type="text" placeholder="例如：新品宣传视频"></label>
    <label class="field">客户 / 品牌<input id="newProjectClient" type="text" placeholder="例如：品牌名称"></label>
    <label class="field">项目类型<input id="newProjectType" type="text" placeholder="视频制作 / 平面拍摄 / 电商设计"></label>
    <label class="field">确认状态<select id="newProjectConfirmed"><option value="no">未确认项目</option><option value="yes">确认项目</option></select></label>
    <label class="field">项目启动日<input id="newProjectStart" type="date" value="2026-12-08"></label>
    <label class="field">目标交付日<input id="newProjectDeadline" type="date" value="2027-01-20"></label>
   </div>
   <div class="toolbar" style="justify-content:flex-end;margin-top:15px"><button class="btn-line" data-action="close-modal">取消</button><button class="btn" data-action="create-project">创建项目</button></div>
  </div></div>`;
  return;
 }
 if(state.modal==="day"&&state.dayOverview)return dayOverviewHtml(state.dayOverview);
 if(!state.selectedTask){return "";}
 const p=getProject(state.selectedTask.projectId),t=state.selectedTask.draft||p?.tasks.find(x=>x.id===state.selectedTask.taskId);
 if(!p||!t){state.selectedTask=null;return "";}
 return taskDetail(p,t);
}
function ownerSummary(task){
 const names=(task.ownerIds||[]).map(people.get).filter(Boolean).map(person=>person.name);
 return names.length?`<span class="task-owners-names">${esc(names.join("、"))}</span>`:`<span class="task-owners-empty">指定负责人</span>`;
}
function taskDetail(p,t){
 const creating=!p.tasks.includes(t);
 const projectId=esc(p.id),taskId=esc(t.id);
 const taskIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5H6a1 1 0 0 0-1 1v14h14V6a1 1 0 0 0-1-1h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m8 13 2 2 5-5"/></svg>';
 const calendarIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>';
 return `<div class="drawer-back" data-action="close-drawer" role="presentation">
  <section class="drawer task-detail" role="dialog" aria-modal="true" aria-labelledby="taskDetailTitle" data-action="stop">
   <header class="task-detail-header">
    <div class="task-detail-top">
     <button type="button" class="task-close" data-action="close-drawer" aria-label="关闭">×</button>
    </div>
   </header>
   <div class="task-detail-body">
    <h2 id="taskDetailTitle" tabindex="0" title="双击修改任务名称">${esc(t.name)}</h2>
    <section class="task-detail-section">
     <div class="form-grid">
      ${creating?`<label class="field task-wide">所属项目<select id="deliveryTaskProject">${state.projects.filter(p=>can("tasks","create",p.id)).map(project=>`<option value="${esc(project.id)}" ${project.id===p.id?"selected":""}>${esc(project.name)}</option>`).join("")}</select></label>`:""}
      ${creating?`<label class="field">开始日期<input id="editTaskStart" type="date" required min="${esc(p.startDate)}" max="2200-12-31" value="${esc(t.manualStart>=p.startDate?t.manualStart:p.startDate)}"></label>
      <label class="field">预计结束日期<input id="editTaskEnd" type="date" readonly value="${esc(t.end)}"></label>
      <small class="task-wide" id="taskDateHint" role="status" hidden></small>`:""}
      <label class="field">工期（工作日）<span class="task-unit"><input id="editTaskDuration" type="number" min="1" max="180" value="${t.duration}"><span>工作日</span></span></label>
      <div class="field" data-delivery-field="owner">负责人<button type="button" class="task-owners-pick" id="editTaskOwners" data-action="edit-task-owners" data-project="${esc(p.id)}" data-id="${esc(t.id)}">${ownerSummary({ownerIds:state.selectedTask?.pendingOwners??t.ownerIds})}<span class="task-owners-chevron" aria-hidden="true">⌄</span></button></div>
     </div>
    </section>
    <section class="task-detail-section">
     <div class="deliverable-head"><span>交付物</span><button type="button" class="deliverable-add" data-action="add-deliverable" title="添加交付物" aria-label="添加交付物">＋</button></div>
     <div id="editTaskDeliverables" class="deliverable-list"></div>
     <div id="editTaskAttachments" class="task-attachment-list" aria-label="交付附件"></div>
    </section>
   </div>
   <footer class="drawer-actions task-detail-footer">
    ${creating?"<span></span>":`<button type="button" class="task-delete" data-action="delete-task" data-project="${projectId}" data-id="${taskId}">删除任务</button>`}
    <div class="task-footer-buttons"><button type="button" class="btn-line" data-action="close-drawer">取消</button><button type="button" class="btn" data-action="save-task" data-project="${projectId}" data-id="${taskId}">${creating?"保存任务":"保存修改"}</button></div>
   </footer>
  </section></div>`;
}
function editTaskTitle(){
 const title=$("#taskDetailTitle");
 if(!title||title.querySelector("input"))return;
 const previous=title.textContent;
 const field=document.createElement("input");
 field.type="text";
 field.id="editTaskName";
 field.setAttribute("aria-label","任务名称");
 field.value=previous;
 field.addEventListener("keydown",event=>{
  event.stopPropagation();
  if(event.isComposing||!["Enter","Escape"].includes(event.key))return;
  event.preventDefault();
  if(event.key==="Escape")field.value=previous;
  title.focus();
 });
 field.addEventListener("blur",()=>{title.textContent=field.value.trim()||previous;});
 title.replaceChildren(field);
 field.focus();
 field.select();
}
function dblclick(event){
 if(state.page==="production"&&!can("production","edit",total.current()?.id))return;
 if(state.selectedTask&&!state.selectedTask.draft&&!can("tasks","edit",state.selectedTask.projectId))return;
 if(event.target.id==="taskDetailTitle")editTaskTitle();
 else total.dblclick(event);
}

function dayOverviewHtml(day){
 const projects=visibleProjects();
 const tasks=projects.flatMap(p=>p.tasks.map(t=>({...t,projectId:p.id,projectName:p.name,projectColor:p.color})));
 const groups=dayProjectGroups(day,tasks);
 const d=date(day);
 const weekday=["星期日","星期一","星期二","星期三","星期四","星期五","星期六"][d.getDay()];
 const sections=groups.map(group=>{
  const rows=group.tasks.map(task=>{
   const owners=(task.ownerIds||[]).map(id=>people.get(id)?.name).filter(Boolean);
   const phase=phaseBy(task.phase,group.project);
   const color=projectDayColor(group.project,task);
   return `<button type="button" class="day-overview-task" data-action="open-task" data-project="${esc(task.projectId)}" data-id="${esc(task.id)}" style="--event-bg:${color};--event-text:${solidTextColor(color)}">
    <span class="day-overview-name">${esc(task.name)}</span>
    <span class="day-overview-meta">${esc(phase.name)} · ${esc(owners.length?owners.join("、"):"未指定负责人")}</span>
   </button>`;
  }).join("");
  return `<section class="day-overview-project">
   <h3>${esc(group.project?.name||"项目")}</h3>
   ${rows}
  </section>`;
 }).join("");
 const canAdd=!!getProject(state.activeProjectId);
 return `<div class="dialog-back" data-action="close-modal"><section class="dialog day-overview" role="dialog" aria-modal="true" aria-labelledby="dayOverviewTitle" data-action="stop">
  <div class="panel-head"><div><h2 id="dayOverviewTitle">${d.getMonth()+1}月${d.getDate()}日 ${weekday}</h2><p>这一天全部人员的任务</p></div><button type="button" class="btn-line" data-action="close-modal">关闭 ×</button></div>
  <div class="day-overview-body">${sections||'<p class="day-overview-empty">这一天还没有任务</p>'}</div>
  <div class="toolbar" style="justify-content:flex-end;margin-top:15px">
   <button type="button" class="btn-line" data-action="close-modal">关闭</button>
   ${canAdd?`<button type="button" class="btn" data-action="add-task-date" data-date="${esc(day)}">新增任务</button>`:""}
  </div>
 </section></div>`;
}
function openTask(projectId,taskId){clearDeliveryDraft();if(state.modal==="day"){state.modal=null;state.dayOverview=null;}state.selectedTask={projectId,taskId};renderOverlay();}
function addTask(startDate=state.calendarFocusDate||`${state.calendarMonth}-01`){
 clearDeliveryDraft();
 if(state.activeProjectId==="all"){toast("请先在顶部选择一个具体项目，再添加任务");return;}
 const p=getProject(state.activeProjectId);
 if(!p){toast("请先创建或选择项目");return;}
 const id="TASK-"+Date.now();
 const draft={id,name:"新建任务",phase:p.phases?.[0]?.id||"develop",role:"producer",manualStart:startDate||p.startDate,duration:2,headcount:1,intensity:1,deps:[],deliverables:[],note:""};
 recalcProject({...p,tasks:[...p.tasks.map(task=>({...task})),draft]});state.selectedTask={projectId:p.id,taskId:id,draft};renderOverlay();nextTick(editTaskTitle);
}
function addDeliveryTask(){
 clearDeliveryDraft();
 const project=visibleProjects().find(p=>can("tasks","create",p.id));
 if(!project)return;
 const draft={id:"TASK-"+uid(),name:"新建任务",phase:projectPhases(project)[0].id,role:"producer",manualStart:null,duration:2,headcount:1,intensity:1,deps:[],deliverables:[],note:""};
 recalcProject({...project,tasks:[...project.tasks.map(task=>({...task})),draft]});
 state.selectedTask={projectId:project.id,taskId:draft.id,draft};
 renderOverlay();
 nextTick(editTaskTitle);
}
const deliveryFiles=new Map();
const removedDeliveries=new Set();
let savingTask=false;
function clearDeliveryDraft(){
 deliveryFiles.clear();
 removedDeliveries.clear();
}
function deliveryItems(){
 return [...deliverableItems];
}
function renderDeliverableAttachments(){
 const container=$("#editTaskAttachments");
 if(!container)return;
 const stored=deliveryDraft;
 container.innerHTML=clean(deliverableItems.map(item=>{
  const picked=deliveryFiles.get(item),saved=removedDeliveries.has(item)?null:stored.get(item);
  const name=picked?.name||saved?.name;
  const extension=name?.match(/[^.]\.([a-z\d]{1,8})$/i)?.[1].toUpperCase();
  return `<div class="task-delivery-attachment">
   <span class="task-attachment-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H6V4a1 1 0 0 1 1-1zM14 3v5h4M9 12h6m-6 4h6"/></svg></span>
   <div class="task-attachment-info">
    <div class="task-attachment-heading"><button type="button" class="delivery-rename" data-action="rename-delivery" data-item="${esc(item)}" title="编辑交付物名称"><strong>${esc(item)}</strong> <span aria-hidden="true">✎</span></button><span class="task-attachment-status ${picked?"is-pending":saved?"is-ready":""}">${picked?"待保存":saved?"已上传":"未上传"}</span></div>
    ${name?`<div class="task-attachment-file">${extension?`<span class="task-attachment-format">${esc(extension)}</span>`:""}<button type="button" class="attachment-filename" data-action="preview-file" data-item="${esc(item)}">${esc(name)}</button><button type="button" data-action="preview-file" data-item="${esc(item)}">预览</button>${picked?"":`<a href="/api/workspace/attachments/${esc(saved.id)}/" download>下载</a>`}</div>`:""}
   </div>
   <div class="task-attachment-actions">
    <label class="task-upload-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M5 15v5h14v-5"/></svg>${name?"更换附件":"上传附件"}<input type="file" data-delivery-file="${esc(item)}" aria-label="上传附件 · ${esc(item)}"></label>
    ${name?`<button type="button" class="task-attachment-remove" data-action="remove-delivery-file" data-item="${esc(item)}" aria-label="移除附件 · ${esc(item)}">移除</button>`:""}
    <button type="button" class="task-attachment-remove" data-action="remove-deliverable-item" data-item="${esc(item)}" aria-label="删除交付物 · ${esc(item)}" title="删除交付物">×</button>
   </div>
  </div>`;
 }).join(""));
}
function addDeliverableInput(){
 const list=$("#editTaskDeliverables");
 if(!list)return null;
 const row=document.createElement("div");
 row.className="deliverable-row";
 const input=document.createElement("input");
 input.type="text";
 input.dataset.deliverableInput="";
 input.setAttribute("aria-label","交付物");
 input.placeholder="输入交付物名称，回车确认";
 const remove=document.createElement("button");
 remove.type="button";
 remove.className="deliverable-remove";
 remove.dataset.action="remove-deliverable";
 remove.setAttribute("aria-label","移除交付物");
 remove.title="移除";
 remove.textContent="×";
 input.addEventListener("keydown",event=>{
  if(event.isComposing||event.key!=="Enter")return;
  event.preventDefault();
  commitDeliverable(input,row);
 });
 input.addEventListener("blur",()=>{
  if(input.value.trim())commitDeliverable(input,row);
  else{row.remove();updateDeliveryAttachments();}
 });
 remove.addEventListener("click",()=>{row.remove();updateDeliveryAttachments();});
 row.append(input,remove);
 list.appendChild(row);
 updateDeliveryAttachments();
 return row;
}
function addDeliverable(){
 const row=addDeliverableInput();
 row?.querySelector("input")?.focus();
 return row;
}
function commitDeliverable(input,row){
 const text=input.value.trim();
 if(!text){row.remove();updateDeliveryAttachments();return;}
 if(!deliverableItems.includes(text))deliverableItems.push(text);
 row.remove();
 renderDeliverableAttachments();
}
let deliveryDraft=new Map();
function editDeliveryName(button){
 const item=button.dataset.item;
 const input=document.createElement("input");
 input.className="delivery-name-input";
 input.setAttribute("aria-label","交付物名称");
 input.value=item;
 button.hidden=true;
 button.after(input);
 input.addEventListener("keydown",event=>{
  if(event.isComposing||!["Escape","Enter"].includes(event.key))return;
  event.preventDefault();
  event.stopPropagation();
  if(event.key==="Escape")input.value=item;
  input.blur();
 });
 input.addEventListener("blur",()=>{
  const name=input.value.trim();
  input.remove();
  button.hidden=false;
  if(name===item)return;
  if(!name||deliverableItems.includes(name)){
   toast(!name?"交付物名称不能为空":"已存在同名交付物");
   return;
  }
  deliverableItems[deliverableItems.indexOf(item)]=name;
  for(const map of [deliveryDraft,deliveryFiles]){
   if(map.has(item))map.set(name,map.get(item));
   else map.delete(name);
   map.delete(item);
  }
  removedDeliveries.delete(name);
  if(removedDeliveries.delete(item))removedDeliveries.add(name);
  button.querySelector("strong").textContent=name;
  const row=button.closest(".task-delivery-attachment");
  for(const el of row.querySelectorAll("[data-item],[data-delivery-file]")){
   if(el.hasAttribute("data-item"))el.dataset.item=name;
   else el.dataset.deliveryFile=name;
   if(el.ariaLabel)el.ariaLabel=el.ariaLabel.replace(item,()=>name);
  }
 },{once:true});
 input.focus();
 input.select();
}
function renderDeliverableRows(items){
 deliveryDraft=new Map((selectedDeliveryTask()?.deliveryAttachments||[]).map(entry=>[entry.item,entry]));
 deliverableItems=Array.from(new Set((items||[]).map(item=>String(item).trim()).filter(Boolean)));
 const list=$("#editTaskDeliverables");
 if(list)list.replaceChildren();
 renderDeliverableAttachments();
}
let deliverableItems=[];
function selectedDeliveryTask(){
 const selection=state.selectedTask;
 return selection?.draft||getProject(selection?.projectId)?.tasks.find(task=>task.id===selection.taskId);
}
function updateDeliveryAttachments(){
 renderDeliverableAttachments();
}
async function saveTaskWithDeliveries(element){
 if(savingTask)return;
 const project=getProject(element.dataset.project),task=selectedDeliveryTask();
 if(!project||!task)return;
 if(state.selectedTask?.draft&&(!$("#editTaskStart").reportValidity()||!$("#editTaskDuration").reportValidity()))return;
 const changes={...deliveryTaskForm(),...readTaskScheduleInputs()};
 const files=[],attachments=[];
 for(const item of changes.deliverables){
  const file=deliveryFiles.get(item);
  const old=deliveryDraft.get(item);
  if(file){
   const id=uid();
   files.push([id,file]);
   attachments.push({id,item,name:file.name});
  }else if(old&&!removedDeliveries.has(item))attachments.push({...old,item});
 }
 if(files.reduce((sum,[,file])=>sum+file.size,0)>50*1024*1024){toast("一次保存的附件不能超过 50 MB");return;}
 const manual=state.selectedTask.statusEdited;
 const tasks=project.tasks;
 const draft=state.selectedTask.draft;
 const updated={...task,...changes,deliveryAttachments:attachments};
 if(state.selectedTask.pendingOwners)updated.ownerIds=state.selectedTask.pendingOwners;
 if(!updated.ownerIds?.length && !task.ownerIds)delete updated.ownerIds;
 if(!attachments.length && !task.deliveryAttachments)delete updated.deliveryAttachments;
 project.tasks=tasks.map(item=>item===task?updated:{...item});
 if(draft)project.tasks.push(updated);
 recalcProject(project);
 applyTaskStatus(updated,task,manual);
 if(!draft && !manual && savedTaskStatus(task)===updated.status){
  if(task.status===undefined)delete updated.status;
  else updated.status=task.status;
 }
 if(!draft && JSON.stringify(updated)===JSON.stringify(task)){
  project.tasks=tasks;
  clearDeliveryDraft();
  state.selectedTask=null;
  renderOverlay();
  toast("没有需要保存的修改");
  return;
 }
 savingTask=true;
 const drawer=$("#overlayRoot .task-detail");
 if(drawer)drawer.inert=true;
 try{
  saveState(files);
  await flush();
  if(draft&&state.page==="calendar")selectProject(project);
  clearDeliveryDraft();
  state.selectedTask=null;
  render();
  toast(updated.status==="已完成"?"任务已完成":draft?`任务已添加 · ${updated.start} 至 ${updated.end}`:"任务已更新");
 }catch(error){
  project.tasks=tasks;
  toast(error.message||"任务和附件保存失败，请重试");
 }finally{
  savingTask=false;
  if(drawer)drawer.inert=false;
 }
}
function deliveryTaskForm(){
 const status=$("#editTaskStatus")?.value||savedTaskStatus(selectedDeliveryTask()).replace("done","已完成");
 // 任务详情里的负责人是独立按钮（ownerIds）。表单重建任务时如果不带上它，
 // 保存一次任务就会把已指定的负责人清空；有负责人字段时原样带回。
 const ownerIds=selectedDeliveryTask()?.ownerIds;
 return {
  name:$("#editTaskName")?.value.trim()||$("#taskDetailTitle").textContent.trim()||"未命名任务",
  status,
  deliverables:deliveryItems(),
  note:($("#editTaskNote")?.value||selectedDeliveryTask()?.note||"").trim(),
  ...($("[data-delivery-field='owner']")&&Array.isArray(ownerIds)?{ownerIds:[...ownerIds]}:{}),
 };
}
function changeDeliveryTaskProject(id){
 const selection=state.selectedTask,project=getProject(id);
 if(!selection?.draft||!project)return;
 const draft={...selection.draft,...deliveryTaskForm(),...readTaskScheduleInputs(),
  phase:projectPhases(project)[0].id,deps:[]};
 recalcProject({...project,tasks:[...project.tasks.map(task=>({...task})),draft]});
 state.selectedTask={...selection,projectId:id,taskId:draft.id,draft};
 renderOverlay();
 nextTick(()=>$("#deliveryTaskProject")?.focus());
}
function timelineFilename(name=scopeName()){
 const safeName=name.replace(/[<>:"/\\|?*\x00-\x1F]/g,"_").trim().replace(/\.+$/,"");
 return (safeName||"项目")+"_TIMELINE";
}
async function checkExport(){
 if(!view.exportable)return false;
 const page=state.page;
 const requests=page==="production"?[["production",[total.current().id]]]:[["tasks",visibleProjects().map(p=>p.id)]];
 if(page==="projects")requests.push(["projects",state.projects.filter(p=>can("projects","view",p.id)).map(p=>p.id)]);
 const csrf=document.cookie.split("; ").find(c=>c.startsWith("csrftoken="))?.slice(10);
 try{
  await flush();
  for(const [module,ids] of requests){
   if(!ids.length)continue;
   const response=await fetch("/api/workspace/export/",{method:"POST",headers:{"Content-Type":"application/json","X-CSRFToken":csrf||""},body:JSON.stringify({module,ids})});
   if(!response.ok)throw new Error();
  }
  return state.page===page&&view.exportable;
 }catch{
  toast("无法确认导出权限，请刷新后重试");
  return false;
 }
}
async function printTimeline(){
 if(!await checkExport())return;
 const title=document.title;
 document.title=state.page==="production"?(total.current()?.name||"总TIMELINE")+"_TIMELINE":timelineFilename();
 window.addEventListener("afterprint",()=>{document.title=title;},{once:true});
 window.print();
}
async function exportDeliveryXlsx(rows){
 if(!await checkExport())return;
 if(!rows.length){toast("没有可导出的任务");return;}
 const filename=timelineFilename();
 try{
  await downloadDeliveryXlsx(rows,filename);
  toast("任务与交付物已导出");
 }catch(error){
  console.error(error);
  toast("Excel 导出失败，请重试");
 }
}
async function exportDeliveryPdf(){
 const wrap=$(".delivery-table-wrap")?.cloneNode(true);
 if(!wrap||!wrap.querySelector(".delivery-task-row")){toast("没有可导出的任务");return;}
 wrap.querySelectorAll("button.delivery-task-title").forEach(button=>{
  const title=document.createElement("strong");
  title.textContent=button.textContent;
  button.replaceWith(title);
 });
 wrap.querySelectorAll(".delivery-edit-col").forEach(cell=>cell.remove());
 wrap.querySelectorAll(".delivery-group th").forEach(cell=>{cell.colSpan=7;});
 const project=scopeName();
 const title=project+" · 任务与交付物";
 const filename=timelineFilename();
 toast("正在生成 PDF…");
 try{
  await downloadTotalTimelinePdf([{title,html:wrap.outerHTML}],filename,"delivery-page");
  toast("任务与交付物 PDF 已下载");
 }catch(error){
  console.error(error);
  toast("PDF 下载失败，请重试");
 }
}
async function exportPdf(categories){
 if(!await checkExport())return;
 if(state.page==="tasks"){await exportDeliveryPdf();return;}
 if(state.page==="production"){
  const details=total.exportDetails();
  const tables=total.printTables(categories).map(table=>({...table,html:clean(table.html)}));
  if(!details||!tables.length){toast("没有可导出的总TIMELINE内容");return;}
  toast("正在生成 PDF…");
  try{
   await downloadTotalTimelinePdf(tables,details.filename);
   toast("总TIMELINE PDF 已下载");
  }catch(error){console.error(error);toast("PDF 下载失败，请重试");}
  return;
 }
 const project=null;
 const filename=timelineFilename(project?.name);
 const markup=clean(pageCalendar(project));
 toast("正在生成 PDF…");
 try{
  await downloadCalendarPdf(markup,filename);
  toast("TIMELINE PDF 已下载");
 }catch(error){
  console.error(error);
  toast("PDF 下载失败，请重试");
 }
}
async function exportXlsx(categories){
 if(!await checkExport())return;
 if(state.page==="production"){
  const details=total.exportDetails();
  const [sheet]=total.printTables(categories,true);
  if(!sheet||!details){toast("没有可导出的总TIMELINE内容");return;}
  // Excel reads rendered dimensions and colours without changing the live filters.
  const host=document.createElement("div");
  host.className="production-page total-timeline-page";
  host.style.cssText="position:fixed;left:-100000px;top:0;width:1280px;pointer-events:none";
  host.inert=true;
  try{
   host.innerHTML=clean(sheet.html);
   document.body.append(host);
   if(await downloadTotalTimeline(host.querySelector("table"),details.filename))toast("总TIMELINE 已导出");
  }catch(error){console.error(error);toast("Excel 导出失败，请重试");}
  finally{host.remove();}
  return;
 }
 recalcAll();
 const calendar=document.createElement("template");
 calendar.innerHTML=clean(pageCalendar());
 const filename=timelineFilename()+".xlsx";
 const legend=phaseLegend(visibleProjects());
 try{
  const buffer=await buildCalendarWorkbook(calendar.content,legend);
  if(!buffer){toast("当前日期范围无法导出");return;}
  const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=filename;
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  toast("TIMELINE Excel 已导出");
 }catch(error){
  console.error(error);
  toast("Excel 导出失败，请重试");
 }
}
function normalizePhase(v){
 const s=String(v||"").toLowerCase();const exact=phases.find(x=>x.id===s||x.name===v);if(exact)return exact.id;
 if(/需求|立项|启动|brief/.test(s))return "kickoff";if(/创意|策划|概念/.test(s))return "concept";if(/脚本|文案|方案/.test(s))return "develop";if(/准备|分镜|造型|场景/.test(s))return "prep";if(/制作|拍摄|动画|镜头/.test(s))return "production";if(/后期|剪辑|包装/.test(s))return "post";if(/审核|确认|修改/.test(s))return "review";if(/交付|验收|final/.test(s))return "deliver";return "develop";
}
function normalizeRole(v){
 const s=String(v||"").toLowerCase();const exact=roles.find(x=>x.id===s||x.name===v);if(exact)return exact.id;
 if(/客户|品牌审核|外部|甲方/.test(s))return "client";if(/质量|qa|检查/.test(s))return "qa";if(/剪辑|音频|后期/.test(s))return "editor";if(/视频制作|动画|拍摄/.test(s))return "motion";if(/视觉|分镜|美术|设计/.test(s))return "design";if(/脚本|文案/.test(s))return "script";if(/创意|策划/.test(s))return "creative";return "producer";
}
function normalizeTask(t,i,project){
 const phase=t.phase??t.stage;
 const projectPhase=project.phases?.find(entry=>entry.id===phase||entry.name===phase);
 return {id:String(t.id??t.task_id??`MCP-${Date.now()}-${i+1}`),name:String(t.name??t.task_name??t.title??`任务 ${i+1}`),phase:project.phases?.length?(projectPhase?.id||project.phases[0].id):normalizePhase(phase),role:normalizeRole(t.role??t.function??t.owner_role),manualStart:t.start_date??t.startDate??t.start??null,duration:Math.max(1,Number(t.duration_workdays??t.duration??t.estimated_days??1)||1),headcount:Math.max(1,Number(t.headcount??t.people??1)||1),intensity:Math.max(.1,Math.min(1,Number(t.intensity??t.workload_ratio??1)||1)),deps:Array.isArray(t.dependencies??t.deps)?(t.dependencies??t.deps).map(String):[],deliverables:Array.isArray(t.deliverables??t.outputs)?(t.deliverables??t.outputs).map(String):String(t.deliverables??t.outputs??"").split(/[\n,，;；]/).filter(Boolean),note:String(t.description??t.note??"")};
}
function applyMcpWrite(payload){
 const src=payload.project||payload.project_info||payload;
 const id=String(src.id??payload.project_id??`PRJ-${Date.now()}`);
 let p=getProject(id);
 if(!can("projects",p?"edit":"create",p?.id))throw new Error("没有项目写入权限");
 if(!p){
  p={id,name:String(src.name??src.project_name??"新项目"),client:String(src.client??src.brand??""),type:String(src.type??src.project_type??"其他项目"),status:String(src.status??"进行中"),startDate:String(src.start_date??src.startDate??"2026-12-08"),deadline:String(src.deadline??src.end_date??"2027-01-20"),holidays:Array.isArray(src.holidays)?src.holidays:[],color:src.color||projectColors[state.projects.length%projectColors.length],source:"WorkBuddy MCP",tasks:[]};
  state.projects.push(p);
 }else{
  p.name=String(src.name??p.name);p.client=String(src.client??src.brand??p.client);p.type=String(src.type??src.project_type??p.type);p.status=String(src.status??p.status);p.startDate=String(src.start_date??src.startDate??p.startDate);p.deadline=String(src.deadline??src.end_date??p.deadline);p.holidays=Array.isArray(src.holidays)?src.holidays:p.holidays;p.source="WorkBuddy MCP";
 }
 if(Array.isArray(payload.tasks)){
  const incoming=payload.tasks.map((task,index)=>normalizeTask(task,index,p));
  for(const task of incoming){
   if(!task.deliverables.some(item=>String(item).trim())){
    task.deliverables=[task.name+(/审核|确认|会议|验收|反馈/.test(task.name)?"记录":"成果文件")];
   }
  }
  if((payload.mode||"replace")==="append"){
   const ids=new Set(p.tasks.map(t=>t.id));incoming.forEach(t=>{if(!ids.has(t.id)){p.tasks.push(t);ids.add(t.id);}});
  }else p.tasks=incoming;
 }
 recalcProject(p);selectProject(p);state.settingsProjectId=p.id;state.page="calendar";
 const starts=p.tasks.map(t=>t.start).filter(Boolean).sort();if(starts.length){const d=date(starts[0]);state.calendarMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;}
 saveState();render();toast(`MCP 已写入：${p.name} · ${p.tasks.length} 个任务`);
 return {ok:true,project_id:p.id,project_name:p.name,task_count:p.tasks.length};
}
function registerMcp(){
 if(!state.accountRole)return;
window.TimelineMCP={
 writeTimeline:async payload=>{const result=applyMcpWrite(payload);await flush();return result;},
 upsertProject:project=>window.TimelineMCP.writeTimeline({project,tasks:[],mode:"append"}),
 getProjects:()=>state.projects.map(p=>({id:p.id,name:p.name,client:p.client,type:p.type,task_count:p.tasks.length,start_date:p.startDate,deadline:p.deadline})),
 getProject:id=>{const p=getProject(id);return p?JSON.parse(JSON.stringify(p)):null;},
 setProject:openProjectTimeline
};
window.addEventListener("timeline:mcp-write",e=>{if(e.detail)window.TimelineMCP.writeTimeline(e.detail).catch(error=>toast(error.message));});
}
function createProjectFromForm(){
 const name=$("#newProjectName").value.trim();if(!name){toast("请填写项目名称");return;}
 const id="PRJ-"+Date.now();
 const p={id,name,confirmed:$("#newProjectConfirmed").value==="yes",client:$("#newProjectClient").value.trim(),type:$("#newProjectType").value.trim()||"其他项目",status:"待启动",startDate:$("#newProjectStart").value||"2026-12-08",deadline:$("#newProjectDeadline").value||"2027-01-20",holidays:[],color:projectColors[state.projects.length%projectColors.length],source:"手动创建",tasks:[]};
 state.projects.push(p);selectProject(p);state.settingsProjectId=id;state.modal=null;state.page="calendar";saveState();render();toast("项目已创建");
}
function readTaskScheduleInputs(){
 return {
  ...($("#editTaskStart")?{manualStart:$("#editTaskStart").value}:{}),
  duration:Math.max(1,Number($("#editTaskDuration")?.value)||1),
  headcount:Math.max(1,Number($("#editTaskHeadcount")?.value)||selectedDeliveryTask()?.headcount||1),
 };
}
function previewTaskSchedule(){
 const start=$("#editTaskStart"),duration=$("#editTaskDuration");
 if(!start||!state.selectedTask?.draft)return;
 const project=getProject(state.selectedTask.projectId);
 const end=$("#editTaskEnd"),hint=$("#taskDateHint");
 duration.required=true;
 hint.hidden=true;
 end.value="";
 if(!start.validity.valid||!duration.validity.valid)return;
 const draft={...state.selectedTask.draft,...readTaskScheduleInputs()};
 recalcProject({...project,tasks:[draft]});
 end.value=draft.end;
 const notes=[];
 if(draft.start!==start.value)notes.push("所选日期为非工作日，实际从 "+draft.start+" 开始");
 if(project.deadline&&draft.end>project.deadline)notes.push("预计结束日期晚于计划交付日 "+project.deadline);
 hint.textContent=notes.join("。");
 hint.hidden=!notes.length;
}
function onAction(e){
 const el=e.target.closest("[data-action]");if(!el)return;const a=el.dataset.action;
 if(a==="choose-member-project"){state.modal="member-projects";renderOverlay();return;}
 if(a==="project-members"){
  if(state.modal==="member-projects"){state.modal=null;renderOverlay();}
  openMembers("projects",el.dataset.id);
  return;
 }
 if(a==="total-members"){openMembers("production",total.current().id);return;}
 if(a.startsWith("people-")){people.action(a,el);return;}
 if(a.startsWith("tt-")){total.action(a,el);return;}
 if(a==="stop"){e.stopPropagation();return;}
 if(a==="edit-task-owners"){
  const project=getProject(el.dataset.project);
  const task=project?.tasks.find(item=>item.id===el.dataset.id)||(state.selectedTask?.draft?.id===el.dataset.id?state.selectedTask.draft:null);
  if(task)view.ownerEditor={id:el.dataset.project,taskId:task.id,name:task.name,ids:state.selectedTask?.pendingOwners??task.ownerIds??[],people:people.all()};
  return;
 }
 if(a==="edit-owners"){
  const project=getProject(el.dataset.id);
  view.ownerEditor={id:project.id,name:project.name,ids:project.ownerIds||[],people:people.all()};
  return;
 }
 if(a==="new-project"){state.modal="project";renderOverlay();return;}
 if(a==="close-modal"){state.modal=null;renderOverlay();return;}
 if(a==="create-project"){createProjectFromForm();return;}
 if(a==="select-project"){openProjectTimeline(el.dataset.id);return;}
 if(a==="edit-project"){view.editingProject=getProject(el.dataset.id);return;}
 if(a==="calendar-month-mode"){
  state.calendarViewMode="month";saveState();render();return;
 }
 if(a==="calendar-range-mode"){
  state.calendarViewMode="range";
  if(!state.rangeStart||!state.rangeEnd){state.rangeStart=state.calendarMonth+"-01";const [y,m]=state.calendarMonth.split("-").map(Number);state.rangeEnd=iso(new Date(y,m,0,12));}
  saveState();render();return;
 }
 if(a==="apply-range"){
  const start=$("#rangeStartInput")?.value,end=$("#rangeEndInput")?.value;
  if(!start||!end){toast("请选择开始日期和结束日期");return;}
  if(start>end){toast("结束日期不能早于开始日期");return;}
  if(diff(start,end)>365){toast("一次最多查看 366 天，请缩小范围");return;}
  state.rangeStart=start;state.rangeEnd=end;state.calendarViewMode="range";saveState();render();return;
 }
 if(a==="range-30"||a==="range-60"){
  const end=$("#rangeEndInput")?.value||state.rangeEnd||iso(new Date());
  const days=a==="range-30"?29:59;
  state.rangeEnd=end;state.rangeStart=addDays(end,-days);state.calendarViewMode="range";saveState();render();return;
 }
 if(a==="calendar-prev"||a==="calendar-next"||a==="calendar-today"||a==="month-prev"||a==="month-next"||a==="month-today"){
  const mode=state.calendarViewMode||"month";
  if(a==="calendar-today"||a==="month-today"){
   const today=iso(new Date());state.calendarFocusDate=today;
   state.calendarMonth=today.slice(0,7);
   if(mode==="project")state.calendarViewMode="month";
   if(mode==="range"){state.rangeStart=today;state.rangeEnd=addDays(today,29);}
  }else if(mode==="range"){
   const span=Math.max(1,diff(state.rangeStart,state.rangeEnd)+1),delta=(a==="calendar-prev"||a==="month-prev")?-span:span;
   state.rangeStart=addDays(state.rangeStart,delta);state.rangeEnd=addDays(state.rangeEnd,delta);
   state.calendarFocusDate=state.rangeStart;state.calendarMonth=state.rangeStart.slice(0,7);
  }else if(mode==="week"){
   state.calendarFocusDate=addDays(state.calendarFocusDate||`${state.calendarMonth}-01`,(a==="calendar-prev"||a==="month-prev")?-7:7);
   state.calendarMonth=state.calendarFocusDate.slice(0,7);
  }else if(mode==="day"){
   state.calendarFocusDate=addDays(state.calendarFocusDate||`${state.calendarMonth}-01`,(a==="calendar-prev"||a==="month-prev")?-1:1);
   state.calendarMonth=state.calendarFocusDate.slice(0,7);
  }else{
   const anchor=date(state.calendarFocusDate||`${state.calendarMonth}-01`);
   anchor.setDate(1);anchor.setMonth(anchor.getMonth()+((a==="calendar-prev"||a==="month-prev")?-1:1));
   state.calendarMonth=`${anchor.getFullYear()}-${String(anchor.getMonth()+1).padStart(2,"0")}`;
   state.calendarFocusDate=iso(anchor);
  }
  saveState();render();return;
 }
 if(a==="open-day"){
  const picked=el.dataset.date;
  if(picked){state.calendarFocusDate=picked;state.calendarMonth=picked.slice(0,7);state.dayOverview=picked;state.modal="day";state.selectedTask=null;renderOverlay();}
  return;
 }
 if(a==="add-task-date"){
  const picked=el.dataset.date;
  if(picked){state.modal=null;state.dayOverview=null;state.calendarFocusDate=picked;state.calendarMonth=picked.slice(0,7);addTask(picked);}
  return;
 }
 if(a==="add-task"){addTask();return;}
 if(a==="add-delivery-task"){addDeliveryTask();return;}
 if(a==="open-task"){openTask(el.dataset.project,el.dataset.id);return;}
 if(savingTask&&["close-drawer","delete-task","save-task"].includes(a))return;
 if(a==="close-drawer"){clearDeliveryDraft();state.selectedTask=null;renderOverlay();return;}
 if(a==="rename-delivery"){editDeliveryName(el);return;}
 if(a==="add-deliverable"){addDeliverable();return;}
 if(a==="remove-deliverable"){
  const row=el.closest(".deliverable-row");
  if(row){row.remove();updateDeliveryAttachments();}
  return;
 }
 if(a==="remove-deliverable-item"){
  const item=el.dataset.item;
  deliverableItems=deliverableItems.filter(value=>value!==item);
  deliveryFiles.delete(item);
  removedDeliveries.add(item);
  updateDeliveryAttachments();
  return;
 }
 if(a==="preview-file"){
  const item=el.dataset.item;
  view.previewFile=deliveryFiles.get(item)||deliveryDraft.get(item);
  return;
 }
 if(a==="remove-delivery-file"){
  deliveryFiles.delete(el.dataset.item);
  removedDeliveries.add(el.dataset.item);
  updateDeliveryAttachments();return;
 }
 if(a==="save-task"){void saveTaskWithDeliveries(el);return;}
 if(a==="delete-task"){
  const p=getProject(el.dataset.project);if(!p)return;p.tasks=p.tasks.filter(t=>t.id!==el.dataset.id);p.tasks.forEach(t=>t.deps=(t.deps||[]).filter(id=>id!==el.dataset.id));state.selectedTask=null;recalcProject(p);saveState();render();toast("任务已删除");return;
 }
}
function saveProjectSettings(id,changes){
 view.editingProject=null;
 const project=getProject(id);
 if(!project)return;
 Object.assign(project,changes);
 if(state.activeProjectId===id&&!matchesFilter(project))state.activeProjectId="all";
 recalcProject(project);
 saveState();
 render();
 flush().then(()=>toast("项目已更新")).catch(()=>toast("项目修改未保存，请刷新后重试"));
}
function removeSettingsProject(id){
 view.editingProject=null;
 state.projects=state.projects.filter(project=>project.id!==id);
 if(state.activeProjectId===id)state.activeProjectId="all";
 state.settingsProjectId=state.projects[0]?.id||"";
 state.page="projects";
 saveState();
 render();
}
function click(e){
 if(state.page==="production"&&e.target.closest("#appContent td[data-tt-edit-field=owner]")&&can("production","edit",total.current()?.id)){
  const cell=e.target.closest("td");
  const project=total.current();
  const task=project.tasks.find(t=>t.id===cell.dataset.ttEditId);
  if(task)view.ownerPicker={project:project.id,task:task.id,id:task.ownerId||"",name:people.get(task.ownerId)?.name||task.owner,rect:cell.getBoundingClientRect()};
  return;
 }
 onAction(e);
 const nav=e.target.closest("[data-page]");if(nav){state.page=nav.dataset.page;saveState();render();}
}
function change(e){
 if(["editTaskStart","editTaskDuration"].includes(e.target.id))previewTaskSchedule();
 const field=e.target.dataset.projectField;
 if(field==="confirmed"||field==="status"){
  saveProjectSettings(e.target.dataset.id,{[field]:field==="confirmed"?e.target.value==="yes":e.target.value});
  return;
 }
 const item=e.target.dataset.deliveryFile;
 if(item!==undefined){
  const file=e.target.files?.[0];
  if(!file)return;
  if(!file.size||file.size>25*1024*1024||file.name.length>255){toast("请选择不超过 25 MB 的非空文件，文件名最多 255 个字符");e.target.value="";return;}
  deliveryFiles.set(item,file);
  updateDeliveryAttachments();
  return;
 }
 if(e.target.id==="deliveryTaskProject"){changeDeliveryTaskProject(e.target.value);return;}
 if(state.page==="production")total.change(e);
 if(e.target.id==="projectFilter"){
  state.projectFilter=e.target.value;
  state.activeProjectId="all";
  saveState();render();return;
 }
 if(e.target.id==="projectScope"){
  state.activeProjectId=e.target.value;
  const project=getProject(state.activeProjectId);
  if(project){
   state.settingsProjectId=project.id;
   if(state.calendarViewMode==="project")setCalendarAnchor(project.startDate);
  }
  saveState();render();return;
 }
 if(e.target.id==="calendarMonth"){state.calendarMonth=e.target.value||state.calendarMonth;state.calendarFocusDate=state.calendarMonth+"-01";saveState();render();}
 if(e.target.id==="calendarViewSelect"){
  const next=e.target.value;
  const project=getProject(state.activeProjectId);
  if(project)setCalendarAnchor(project.startDate);
  if(next==="range"){
   state.rangeStart=state.calendarFocusDate||`${state.calendarMonth}-01`;
   state.rangeEnd=addDays(state.rangeStart,29);
  }
  state.calendarViewMode=next;saveState();render();
 }
 if(e.target.id==="projectStatusFilter"){state.projectStatusFilter=e.target.value;render();return;}

}
function input(e){if(["editTaskStart","editTaskDuration"].includes(e.target.id))previewTaskSchedule();if(state.page==="people")people.input(e);if(state.page==="production")total.input(e);if(e.target.id==="projectSearch"){const pos=e.target.selectionStart;state.projectSearch=e.target.value;view.content=clean(pageProjects());nextTick(()=>{const n=$("#projectSearch");n?.focus();n?.setSelectionRange(pos,pos);});}}
function setSession(user){
 state.personId=user?.personId||"";
 state.accountName=user?.displayName||user?.username||"";
 state.accountId=user?.id||"";
 state.accountRole=user?.role||"";
 if(!user){delete window.TimelineMCP;state.selectedTask=null;state.modal=null;view.ownerPicker=view.memberEditor=view.ownerEditor=view.editingProject=view.previewFile=null;clearDeliveryDraft();}
 if(view.ready)render();
}
async function refreshLoginSession(){
 const status=await authStatus();
 if(status.user)setSession(status.user);
}
async function syncMemberAccounts(){
 if(state.accountRole!=="admin"){
  await people.refreshAccounts();
  return;
 }
 const accounts=await people.refreshAccounts();
 const pending=[];
 for(const account of accounts){
  if(account.personId&&people.get(account.personId))continue;
  const person={id:uid(),name:(account.displayName||account.username).slice(0,80),title:account.role==="admin"?"管理员":"成员",titleEnglish:"",department:""};
  people.add(person);
  pending.push({account,personId:person.id});
 }
 if(pending.length){
  saveState();
  await flush();
  for(const item of pending)await updateAccount(item.account.id,{personId:item.personId});
  await people.refreshAccounts();
 }
 await ensureDefaultAccounts();
 await people.refreshAccounts();
 await refreshLoginSession();
}
function toggleMineOnly(){
 state.mineOnly=!state.mineOnly;
 try{localStorage.setItem("timeline-mine-only",state.mineOnly?"1":"0");}catch{}
 if(view.ready)render();
}
async function start(){
 try{
  await loadState();await syncMemberAccounts();render();registerMcp();view.ready=true;
  let statusDate=taskStatusDate();
  setInterval(()=>{
   const today=taskStatusDate();
   if(today===statusDate||state.selectedTask||state.modal)return;
   statusDate=today;
   if(["calendar","tasks"].includes(state.page))render();
  },30000);
 }
 catch(error){view.sync="加载失败："+error.message;}
}
function submit(e){if(state.page==="people")people.submit(e);}
function keydown(e){
 if(e.target.id==="taskDetailTitle"&&["Enter","F2"].includes(e.key)){
  e.preventDefault();
  editTaskTitle();
  return;
 }
 if(state.page==="people")people.keydown(e);else total.keydown(e);}
async function reloadWorkspace(){await loadState();render();}
return {can,saveMembers,historyTotal:total,historyCalendar,view,start,reloadWorkspace,setSession,toggleMineOnly,calendarPointerDown,saveOwners,permissionModules,permissionActions,defaultPermissions:makeDefaultPermissions(),savePermissions,saveProjectSettings,removeSettingsProject,openProjectTimeline,click,change,input,submit,dblclick,keydown,focusout:total.focusout,exportDeliveryXlsx,exportXlsx,exportPdf,print:printTimeline};
}
