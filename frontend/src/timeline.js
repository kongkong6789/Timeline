import { nextTick, reactive } from 'vue'
import DOMPurify from 'dompurify'
import { loadWorkspace, queueSave, flush } from './workspace.js'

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
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const date = s => {const [y,m,d]=String(s).split("-").map(Number);return new Date(y,m-1,d,12);};
const addDays=(s,n)=>{const d=date(s);d.setDate(d.getDate()+n);return iso(d);};
const diff=(a,b)=>Math.round((date(b)-date(a))/86400000);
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
const isWorkday=(s,holidays=[])=>{const d=date(s);return d.getDay()!==0&&d.getDay()!==6&&!holidays.includes(s);};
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
 {id:"calendar",name:"项目 TIMELINE",desc:"查看月历与自定义日期范围"},
 {id:"projects",name:"项目列表",desc:"查看和维护项目档案"},
 {id:"tasks",name:"任务与交付物",desc:"查看、创建和维护任务"},
 {id:"projectSettings",name:"项目设置",desc:"项目基本信息与非工作日"},
 {id:"permissions",name:"权限管理",desc:"成员、角色与权限配置"}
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
  project_manager:{
   calendar:["view","export"],projects:["view","create","edit","export"],
   tasks:["view","create","edit","export"],
   projectSettings:["view","edit"],permissions:["view"]
  },
  member:{
   calendar:["view"],projects:["view"],tasks:["view","edit"],
   projectSettings:[],permissions:[]
  },
  viewer:{
   calendar:["view"],projects:["view"],tasks:["view"],
   projectSettings:[],permissions:[]
  }
 };
 return {
  roles:[
   {id:"admin",name:"系统管理员",description:"拥有所有模块的完整管理权限"},
   {id:"project_manager",name:"项目负责人",description:"负责项目创建、排期维护和任务协同"},
   {id:"member",name:"项目成员",description:"查看项目与 TIMELINE，并维护分配给自己的任务"},
   {id:"viewer",name:"只读访客",description:"仅查看授权范围内的项目与排期"}
  ].map(r=>({...r,permissions:matrix[r.id]})),
  users:[
   {id:"U-001",name:"系统管理员",department:"系统管理",roleId:"admin",status:"启用"},
   {id:"U-002",name:"项目负责人 A",department:"项目管理",roleId:"project_manager",status:"启用"},
   {id:"U-003",name:"项目成员 A",department:"内容制作",roleId:"member",status:"启用"},
   {id:"U-004",name:"外部协作访客",department:"外部协作",roleId:"viewer",status:"启用"}
  ]
 };
}

const state={page:"calendar",projects:makeDemoProjects(),activeProjectId:"all",calendarMonth:"2026-12",calendarViewMode:"month",calendarFocusDate:"2026-12-07",rangeStart:"2026-12-08",rangeEnd:"2027-01-29",selectedTask:null,settingsProjectId:"PRJ-001",projectSearch:"",permissions:makeDefaultPermissions(),selectedPermissionRole:"admin",showMemberForm:false,permissionsDirty:false};
function getProject(id){return state.projects.find(p=>p.id===id)||null;}
function visibleProjects(){return state.activeProjectId==="all"?state.projects:state.projects.filter(p=>p.id===state.activeProjectId);}
function visibleTasks(){return visibleProjects().flatMap(p=>p.tasks.map(t=>({...t,projectId:p.id,projectName:p.name,projectColor:p.color})));}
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
  t.end=addWorkdays(t.start,Math.max(1,Number(t.duration)||1)-1,p.holidays||[]);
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
const view = reactive({page:"calendar", projects:[], scope:"all", title:"", subtitle:"", content:"", overlay:"", message:"", sync:"正在加载排期…", ready:false});
let toastTimer;
function toast(message){
 view.message=message;
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>{view.message="";},2300);
}
function saveState(){
 const {projects, permissions, activeProjectId, calendarMonth, calendarViewMode, rangeStart, rangeEnd, calendarFocusDate, page, settingsProjectId}=state;
 try{localStorage.setItem("timeline-ui",JSON.stringify({activeProjectId,calendarMonth,calendarViewMode,rangeStart,rangeEnd,calendarFocusDate,page,settingsProjectId}));}catch{}
 queueSave({projects,permissions});
}
async function loadState(){
 const {projects,permissions}=await loadWorkspace(message=>{view.sync=message;});
 try{
  const preferences=JSON.parse(localStorage.getItem("timeline-ui")||"{}");
  for(const key of ["activeProjectId","calendarMonth","calendarViewMode","rangeStart","rangeEnd","calendarFocusDate","page","settingsProjectId"]){
   if(typeof preferences[key]==="string")state[key]=preferences[key];
  }
 }catch{}
 if(state.page==="resources")state.page="calendar";
 state.projects=projects;state.permissions=permissions;
 const requestedProject = new URLSearchParams(window.location.search).get("project");
 const linkedProject = requestedProject ? getProject(requestedProject) : null;
 if(linkedProject)focusProjectTimeline(linkedProject);

 if(!getProject(state.activeProjectId))state.activeProjectId="all";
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
 state.activeProjectId=project.id;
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
const clean = html => DOMPurify.sanitize(html);
function render(){
 recalcAll();
 view.page=state.page;
 view.projects=state.projects.map(({id,name})=>({id,name}));
 view.scope=state.activeProjectId;
 view.title=state.page==="permissions"?"权限管理":state.activeProjectId==="all"?"全部项目 TIMELINE":getProject(state.activeProjectId)?.name||"项目 TIMELINE";
 view.subtitle=state.page==="permissions"?"成员、角色与功能访问控制":state.activeProjectId==="all"?state.projects.length+" 个项目 · 统一查看项目进度与任务节点":(getProject(state.activeProjectId)?.client||"")+" · "+(getProject(state.activeProjectId)?.type||"项目排期");
 const pages={calendar:pageCalendar,projects:pageProjects,tasks:pageTasks,permissions:pagePermissions,settings:pageSettings};
 view.content=clean((pages[state.page]||pageCalendar)());
 renderOverlay();
}
function pageTitle(title,sub,actions=""){
 return `<div class="page-head"><div><div class="eyebrow">MULTI-PROJECT TIMELINE</div><h1>${title}</h1><p class="lede">${sub}</p></div><div class="toolbar no-print">${actions}</div></div>`;
}
function pageCalendar(){
 const projects=visibleProjects(),tasks=visibleTasks();
 const month=state.calendarMonth||"2026-12";
 const [yy,mm]=month.split("-").map(Number),year=yy,mon=mm-1;
 const project=getProject(state.activeProjectId);
 const mode=state.calendarViewMode==="project"&&!project?"month":state.calendarViewMode||"month";
 const focus=state.calendarFocusDate||`${month}-01`;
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
 return `
 <section class="calendar-component">
  <div class="event-calendar-header">
   <div class="calendar-header-left">
    <button class="calendar-primary-btn" data-action="add-task"><span class="calendar-plus">＋</span> New event</button>
    <button class="calendar-plain-btn" data-action="calendar-today"><span class="calendar-today-icon">◉</span> Today</button>
   </div>
   <div class="calendar-heading">
    ${mode==="project"?"":`<button class="calendar-arrow" data-action="calendar-prev" aria-label="Previous period">‹</button>`}
    <h1>${esc(titleText)}</h1>
    ${mode==="project"?"":`<button class="calendar-arrow" data-action="calendar-next" aria-label="Next period">›</button>`}
   </div>
   <div class="calendar-header-right">
    <select id="calendarViewSelect" aria-label="Calendar view">
     ${project?`<option value="project" ${mode==="project"?"selected":""}>完整项目排期</option>`:""}
     <option value="month" ${mode==="month"?"selected":""}>Month</option>
     <option value="week" ${mode==="week"?"selected":""}>Week</option>
     <option value="day" ${mode==="day"?"selected":""}>Day</option>
     <option value="range" ${mode==="range"?"selected":""}>Date range</option>
    </select>
   </div>
  </div>
  ${rangeControls}
  <div class="calendar-scroll calendar-reference-scroll">
   <div class="calendar-grid calendar-reference-grid ${state.activeProjectId==="all"?"all-projects-calendar":"single-project-calendar"}">${calendarMarkup}</div>
  </div>
  <div class="calendar-footer">
   <div class="legend phase-legend">${phaseLegend(projects).map(ph=>`<span><i style="background:${ph.color}"></i>${esc(ph.name)}</span>`).join("")}</div>
   <div class="calendar-footnote">${inRange.length} tasks · ${activeCount} projects · ${dueCount} milestones</div>
  </div>
 </section>
 <section class="panel calendar-project-summary">
  <div class="panel-head"><div><h2>当前范围项目概览</h2><p>按项目查看任务数量、计划交付日和预估人天。</p></div><button class="btn-line" data-page="projects">查看全部项目</button></div>
  <div class="table-wrap"><table><thead><tr><th>项目</th><th>客户 / 品牌</th><th>项目类型</th><th>任务数</th><th>计划结束</th><th>预估人天</th><th>操作</th></tr></thead><tbody>
  ${projects.filter(p=>p.tasks.some(t=>t.end>=viewStart&&t.start<=viewEnd)).map(p=>{const m=projectMetrics(p);return `<tr><td><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px"></i><strong>${esc(p.name)}</strong></td><td>${esc(p.client)}</td><td>${esc(p.type)}</td><td>${p.tasks.filter(t=>t.end>=viewStart&&t.start<=viewEnd).length}</td><td>${fmt(m.end)}</td><td>${m.personDays.toFixed(1)}</td><td><button class="btn-line" data-action="select-project" data-id="${p.id}">查看项目</button></td></tr>`;}).join("")||'<tr><td colspan="7" class="muted">所选日期范围内没有项目排期。</td></tr>'}
  </tbody></table></div>
 </section>`;
}
function stageTextColor(color){
 const channels=color.slice(1).match(/../g);
 return "#"+channels.map(channel=>Math.round(parseInt(channel,16)*0.68).toString(16).padStart(2,"0")).join("");
}
function renderCalendarTaskBar(seg){
 const t=seg.t,p=getProject(t.projectId),phase=phaseBy(t.phase,p),color=phase.color;
 const multi=state.activeProjectId==="all";
 const label=multi?`${p?.name||"项目"} · ${phase.name}`:"";
 return `<button type="button" class="calendar-event ${multi?"multi-project-event":"single-project-event"}" data-action="open-task" data-project="${esc(t.projectId)}" data-id="${esc(t.id)}" style="grid-column:${seg.startCol}/${seg.endCol};grid-row:${seg.lane+1};--project-color:${color};--event-bg:${color}20;--event-text:${stageTextColor(color)}" title="${esc(p?.name||"项目")} · ${esc(phase.name)} · ${esc(t.name)}">${multi?`<span class="event-project">${esc(label)}</span>`:""}<span class="event-name">${esc(t.name)}</span></button>`;
}
function renderCalendarRange(start,end,tasks,completeProject=false){
 const total=diff(start,end)+1;
 if(total<1||(!completeProject&&total>366))return '<div class="empty">自定义日期范围请控制在 366 天以内，建议缩小日期范围查看。</div>';
 const startWeekday=date(start).getDay();
 const weekdayNames=["SUN","MON","TUE","WED","THU","FRI","SAT"];
 const headers=Array.from({length:7},(_,i)=>weekdayNames[(startWeekday+i)%7]);
 let html=`<div class="weekday-row">${headers.map(d=>`<div class="weekday">${d}</div>`).join("")}</div>`;
 const today=iso(new Date());
 const offsets=[];
 if(total<=366){
  for(let offset=0;offset<total;offset+=7)offsets.push(offset);
 }else{
  const occupiedWeeks=new Set();
  for(const task of tasks){
   const first=Math.floor(diff(start,task.start)/7)*7;
   const last=diff(start,task.end);
   for(let offset=first;offset<=last;offset+=7)occupiedWeeks.add(offset);
  }
  offsets.push(...[...occupiedWeeks].sort((a,b)=>a-b));
 }
 for(const offset of offsets){
  const weekStart=addDays(start,offset);
  const days=Math.min(7,total-offset);
  const weekEnd=addDays(weekStart,days-1);
  html+='<div class="calendar-week"><div class="date-row">';
  for(let i=0;i<7;i++){
   if(i<days){
    const ds=addDays(weekStart,i),d=date(ds);
    html+=`<button type="button" class="date-cell ${ds===today?"today":""}" data-action="add-task-date" data-date="${ds}"><span class="date-number">${d.getMonth()+1}/${d.getDate()}</span></button>`;
   }else html+='<div class="date-cell outside">—</div>';
  }
  html+='</div>';
  const segs=[];
  tasks.forEach(t=>{
   if(t.end<weekStart||t.start>weekEnd)return;
   const s=t.start<weekStart?weekStart:t.start,e=t.end>weekEnd?weekEnd:t.end;
   const startCol=diff(weekStart,s)+1,endCol=diff(weekStart,e)+2;
   segs.push({t,startCol,endCol});
  });
  segs.sort((a,b)=>a.startCol-b.startCol||b.endCol-a.endCol);
  const laneEnds=[];
  segs.forEach(seg=>{let lane=laneEnds.findIndex(e=>e<=seg.startCol);if(lane<0){lane=laneEnds.length;laneEnds.push(seg.endCol);}else laneEnds[lane]=seg.endCol;seg.lane=lane;});
  const laneCount=Math.max(1,laneEnds.length);
  html+=`<div class="event-lanes" style="grid-template-rows:repeat(${laneCount},var(--calendar-event-row))">`;
  segs.forEach(seg=>{html+=renderCalendarTaskBar(seg);});
  html+='</div></div>';
 }
 return html;
}
function calendarWeekStart(day){
 const d=date(day);d.setDate(d.getDate()-d.getDay());return iso(d);
}
function renderCalendarWeekRow(weekStart,tasks,monthFilter=null){
 const weekEnd=addDays(weekStart,6);
 let html='<div class="calendar-week"><div class="date-row">';
 for(let i=0;i<7;i++){
  const ds=addDays(weekStart,i),d=date(ds);
  const outside=monthFilter!==null&&d.getMonth()!==monthFilter;
  const today=ds===iso(new Date());
  html+=`<button type="button" class="date-cell ${outside?"outside":""} ${today?"today":""}" data-action="add-task-date" data-date="${ds}" aria-label="Create task on ${ds}"><span class="date-number">${d.getDate()}</span></button>`;
 }
 html+='</div>';
 const segs=[];
 tasks.forEach(t=>{
  if(t.end<weekStart||t.start>weekEnd)return;
  const s=t.start<weekStart?weekStart:t.start,e=t.end>weekEnd?weekEnd:t.end;
  segs.push({t,startCol:diff(weekStart,s)+1,endCol:diff(weekStart,e)+2});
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
 html+=`<div class="event-lanes" style="grid-template-rows:repeat(${laneCount},var(--calendar-event-row))">`;
 segs.forEach(seg=>{html+=renderCalendarTaskBar(seg);});
 html+='</div></div>';
 return html;
}
function renderCalendarMonth(year,month,tasks){
 const first=new Date(year,month,1,12),last=new Date(year,month+1,0,12);
 const gridStart=new Date(first);gridStart.setDate(first.getDate()-first.getDay());
 const gridEnd=new Date(last);gridEnd.setDate(last.getDate()+6-last.getDay());
 let html=`<div class="weekday-row">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=>`<div class="weekday">${d}</div>`).join("")}</div>`;
 for(let ws=new Date(gridStart);ws<=gridEnd;ws.setDate(ws.getDate()+7)){
  html+=renderCalendarWeekRow(iso(ws),tasks,month);
 }
 return html;
}
function renderCalendarWeek(focus,tasks){
 const start=calendarWeekStart(focus);
 return `<div class="weekday-row">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=>`<div class="weekday">${d}</div>`).join("")}</div>${renderCalendarWeekRow(start,tasks,null)}`;
}
function renderCalendarDay(focus,tasks){
 const d=date(focus),today=focus===iso(new Date());
 const list=tasks.filter(t=>t.start<=focus&&t.end>=focus).sort((a,b)=>a.start.localeCompare(b.start));
 const header=`<div class="day-view-header"><div class="day-view-date"><span class="day-view-number ${today?"today":""}">${d.getDate()}</span><div><strong>${new Intl.DateTimeFormat("en-US",{weekday:"long"}).format(d)}</strong><small>${new Intl.DateTimeFormat("en-US",{month:"long",day:"numeric",year:"numeric"}).format(d)}</small></div></div><button class="calendar-plain-btn" data-action="add-task-date" data-date="${focus}">＋ Add task</button></div>`;
 if(!list.length)return `${header}<div class="day-empty"><span>Nothing scheduled</span><button class="calendar-primary-btn" data-action="add-task-date" data-date="${focus}">＋ New event</button></div>`;
 const cards=list.map(t=>{
  const p=getProject(t.projectId),phase=phaseBy(t.phase,p);
  return `<button class="day-event-card" data-action="open-task" data-project="${esc(t.projectId)}" data-id="${esc(t.id)}" style="--event-color:${phase.color};--event-bg:${phase.color}18;--event-text:${stageTextColor(phase.color)}"><span class="day-event-dot"></span><span class="day-event-copy"><strong>${esc(t.name)}</strong><small>${state.activeProjectId==="all"?esc(p?.name||"项目")+" · ":""}${esc(phase.name)} · ${fmt(t.start)} – ${fmt(t.end)}</small></span><span class="day-event-open">Open ›</span></button>`;
 }).join("");
 return `${header}<div class="day-event-list">${cards}</div>`;
}
function projectCardIcon(name){
 const paths={folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 11h18"/>',video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',camera:'<path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3"/>',design:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',tasks:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="m8 10 2 2 5-5M8 16h8"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',flag:'<path d="M5 21V4m0 1c5-4 9 4 14 0v11c-5 4-9-4-14 0"/>'};
 return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.folder}</svg>`;
}
function pageProjects(){
 const q=state.projectSearch.trim().toLowerCase(),status=state.projectStatusFilter||"all";
 const list=state.projects.filter(p=>(p.name+" "+p.client+" "+p.type).toLowerCase().includes(q)&&(status==="all"||p.status===status));
 const allTasks=state.projects.reduce((n,p)=>n+p.tasks.length,0);
 const allDays=state.projects.reduce((n,p)=>n+projectMetrics(p).personDays,0);
 const totals=[{name:"项目总数",value:state.projects.length,desc:"当前系统中的项目",icon:"folder",color:"#0f766e"},{name:"任务总数",value:allTasks,desc:"所有项目合计",icon:"tasks",color:"#2563eb"},{name:"预估总人天",value:allDays.toFixed(1),desc:"所有项目合计",icon:"clock",color:"#7c3aed"},{name:"进行中项目",value:state.projects.filter(p=>p.status==="进行中").length,desc:"项目状态统计",icon:"flag",color:"#b45309"}];
 return `<div class="portfolio-page">`+pageTitle("项目列表","集中管理所有项目，快速查看项目进度、交付日期与 TIMELINE排期。",`<button class="btn" data-action="new-project">＋ 新建项目</button>`)+
 `<div class="stats portfolio-stats">${totals.map(x=>`<div class="stat portfolio-stat" style="--accent:${x.color}"><div><span>${x.name}</span><strong>${x.value}</strong><small>${x.desc}</small></div><i class="portfolio-stat-icon">${projectCardIcon(x.icon)}</i></div>`).join("")}</div>
 <section class="panel portfolio-panel"><div class="portfolio-header"><div><div class="portfolio-title"><h2>全部项目</h2><span class="portfolio-count">${list.length} / ${state.projects.length}</span></div><p>选择项目进入单项目 TIMELINE，查看和维护具体排期。</p></div><div class="portfolio-filters"><label class="portfolio-search">${projectCardIcon('search')}<input id="projectSearch" type="text" aria-label="搜索项目" placeholder="搜索项目 / 品牌 / 类型" value="${esc(state.projectSearch)}"></label><select id="projectStatusFilter" aria-label="按项目状态筛选">${[["all","全部状态"],["进行中","进行中"],["待启动","待启动"],["已完成","已完成"]].map(([v,n])=>`<option value="${v}" ${v===status?"selected":""}>${n}</option>`).join("")}</select></div></div>
 <div class="project-grid portfolio-grid">${list.map(p=>{const m=projectMetrics(p),done=p.tasks.filter(t=>t.status==="done").length,pct=Math.min(100,Math.round(done/Math.max(1,p.tasks.length)*100));const color=/^#[0-9a-fA-F]{6}$/.test(p.color||"")?p.color:"#0f766e";const icon=/平面|拍摄|摄影/.test(p.type)?"camera":/设计|电商/.test(p.type)?"design":/视频|影视/.test(p.type)?"video":"folder";return `<article class="project-card portfolio-card" style="--accent:${color}">
  <div class="portfolio-card-top"><span class="portfolio-project-icon">${projectCardIcon(icon)}</span><span class="portfolio-status ${p.status==="进行中"?"is-active":p.status==="待启动"?"is-pending":p.status==="已完成"?"is-done":"is-other"}"><i></i>${esc(p.status)}</span></div>
  <div class="portfolio-identity"><h3 title="${esc(p.name)}">${esc(p.name)}</h3><p title="${esc(p.client)} · ${esc(p.type)}">${esc(p.client)} <span>·</span> ${esc(p.type)}</p></div>
  <div class="portfolio-metrics"><div><span>任务数量</span><strong>${p.tasks.length}<small> 个</small></strong></div><div><span>预计投入</span><strong>${m.personDays.toFixed(1)}<small> 人天</small></strong></div></div>
  <div class="portfolio-dates">${projectCardIcon('calendar')}<div><span>启动日期</span><strong>${esc(p.startDate)}</strong></div><span class="portfolio-date-arrow">→</span><div><span>计划交付</span><strong>${esc(p.deadline)}</strong></div></div>
  <div class="portfolio-progress-area"><div class="portfolio-progress-label"><span>任务完成进度 <small>${done}/${p.tasks.length}</small></span><strong>${pct}%</strong></div><div class="project-progress" role="progressbar" aria-label="任务完成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><b style="width:${pct}%"></b></div></div>
  <div class="portfolio-card-actions"><button class="portfolio-open" data-action="select-project" data-id="${esc(p.id)}">${projectCardIcon('calendar')}查看 TIMELINE${projectCardIcon('arrow')}</button><button class="portfolio-settings" data-action="settings-project" data-id="${esc(p.id)}">${projectCardIcon('settings')}<span>设置</span></button></div>
 </article>`;}).join("")||'<div class="empty portfolio-empty">没有匹配的项目，请调整搜索词或状态筛选。</div>'}</div></section></div>`;
}
function pageTasks(){
 const tasks=visibleTasks();
 const rows=tasks.map(t=>{const p=getProject(t.projectId),ph=phaseBy(t.phase,p),r=roleBy(t.role);return `<tr><td><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p?.color};margin-right:5px"></i>${esc(p?.name||"")}</td><td><span class="badge" style="background:${ph.color}18;color:${ph.color}">${esc(ph.name)}</span></td><td><button class="task-name-btn" data-action="open-task" data-project="${t.projectId}" data-id="${t.id}">${esc(t.name)}</button></td><td>${r.name}${r.external?' <span class="badge amber">外部</span>':''}</td><td>${fmt(t.start)} – ${fmt(t.end)}</td><td>${t.duration} 天</td><td>${t.headcount} 人</td><td>${t.personDays.toFixed(1)}</td><td>${(t.deps||[]).map(id=>{const d=getProject(t.projectId)?.tasks.find(x=>x.id===id);return d?esc(d.name):""}).filter(Boolean).join("、")||"—"}</td><td><button class="btn-line" data-action="open-task" data-project="${t.projectId}" data-id="${t.id}">编辑</button></td></tr>`;}).join("");
 return pageTitle("任务与交付物",state.activeProjectId==="all"?"跨项目查看任务明细；点击任务可以编辑具体排期。":"查看当前项目的任务、责任职能、工期和前置依赖。",`<button class="btn" data-action="add-task">＋ 添加任务</button>`)+
 `<section class="panel"><div class="panel-head"><div><h2>${state.activeProjectId==="all"?"全部项目任务":"当前项目任务"}</h2><p>共 ${tasks.length} 个任务。顶部项目范围可以筛选单个项目。</p></div></div><div class="table-wrap"><table><thead><tr><th>所属项目</th><th>阶段</th><th>任务名称</th><th>责任职能</th><th>计划日期</th><th>工期</th><th>人数</th><th>人天</th><th>前置任务</th><th>操作</th></tr></thead><tbody>${rows||'<tr><td colspan="10" class="muted">当前范围没有任务。</td></tr>'}</tbody></table></div></section>`;
}
function pagePermissions(){
 const cfg=state.permissions||makeDefaultPermissions();
 const selected=cfg.roles.find(r=>r.id===state.selectedPermissionRole)||cfg.roles[0];
 const roles=cfg.roles;
 const roleTabs=roles.map(r=>`<button class="role-tab ${r.id===selected.id?"active":""}" data-action="select-permission-role" data-id="${r.id}"><strong>${esc(r.name)}</strong><small>${esc(r.description)}</small></button>`).join("");
 const matrixRows=permissionModules.map(m=>`<tr><td class="permission-module"><strong>${esc(m.name)}</strong><small>${esc(m.desc)}</small></td>${permissionActions.map(a=>`<td><label class="permission-toggle" title="${esc(m.name)} - ${esc(a.name)}"><input type="checkbox" data-permission-module="${m.id}" data-permission-action="${a.id}" ${((selected.permissions||{})[m.id]||[]).includes(a.id)?"checked":""}><span></span></label></td>`).join("")}</tr>`).join("");
 const userRows=cfg.users.map(u=>`<tr><td><strong>${esc(u.name)}</strong><small class="muted">${esc(u.id)}</small></td><td>${esc(u.department||"未设置")}</td><td><select data-user-role="${u.id}" class="user-role-select">${roles.map(r=>`<option value="${r.id}" ${u.roleId===r.id?"selected":""}>${esc(r.name)}</option>`).join("")}</select></td><td><span class="badge ${u.status==="启用"?"teal":""}">${esc(u.status)}</span></td></tr>`).join("");
 return pageTitle("权限管理","管理系统成员、角色和模块访问权限。可按角色配置查看、新建、编辑、删除、导出及管理权限。",`<button class="btn-line" data-action="reset-permissions">恢复默认权限</button><button class="btn" data-action="save-permissions">保存权限设置</button>`)+
 `<div class="permission-notice"><strong>权限配置说明</strong><span>当前工作区使用共享访问。角色和成员分配会保存到数据库。</span></div>
 <div class="stats permission-stats">
  <div class="stat"><span>系统角色</span><strong>${roles.length}</strong><small>可配置角色权限</small></div>
  <div class="stat"><span>成员账号</span><strong>${cfg.users.length}</strong><small>演示成员记录</small></div>
  <div class="stat"><span>功能模块</span><strong>${permissionModules.length}</strong><small>覆盖 Timeline 主要页面</small></div>
  <div class="stat"><span>权限操作</span><strong>${permissionActions.length}</strong><small>查看至管理</small></div>
 </div>
 <section class="panel">
  <div class="panel-head"><div><h2>角色权限配置</h2><p>选择角色后，在权限矩阵中勾选该角色可执行的操作。</p></div><span class="badge ${state.permissionsDirty?"gold":"teal"}">${state.permissionsDirty?"有未保存修改":"数据库配置"}</span></div>
  <div class="role-tabs">${roleTabs}</div>
  <div class="selected-role-desc"><strong>${esc(selected.name)}</strong><span>${esc(selected.description)}</span></div>
  <div class="table-wrap permission-table-wrap"><table class="permission-table"><thead><tr><th>功能模块</th>${permissionActions.map(a=>`<th>${a.name}</th>`).join("")}</tr></thead><tbody>${matrixRows}</tbody></table></div>
  <div class="toolbar" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-action="save-permissions">保存权限设置</button></div>
 </section>
 <section class="panel">
  <div class="panel-head"><div><h2>成员与角色分配</h2><p>为成员分配角色，成员将继承对应角色的权限。</p></div><button class="btn-line" data-action="toggle-member-form">${state.showMemberForm?"收起":"＋ 添加成员"}</button></div>
  ${state.showMemberForm?`<div class="member-add-form">
   <label class="field">成员名称<input id="newMemberName" type="text" placeholder="输入成员姓名或账号"></label>
   <label class="field">所属部门<input id="newMemberDepartment" type="text" placeholder="例如：内容制作"></label>
   <label class="field">分配角色<select id="newMemberRole">${roles.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join("")}</select></label>
   <button class="btn" data-action="add-member">确认添加</button>
  </div>`:""}
  <div class="table-wrap"><table><thead><tr><th>成员</th><th>部门</th><th>角色</th><th>状态</th></tr></thead><tbody>${userRows||'<tr><td colspan="4" class="muted">暂无成员，请添加成员。</td></tr>'}</tbody></table></div>
 </section>
 <section class="panel">
  <h2>角色权限建议</h2>
  <div class="permission-guidance">
   <div><strong>系统管理员</strong><p>负责系统配置、权限分配、项目与成员管理。</p></div>
   <div><strong>项目负责人</strong><p>负责项目创建、排期调整、任务分配和项目日常维护。</p></div>
   <div><strong>项目成员</strong><p>查看项目安排，维护自己参与的任务与交付信息。</p></div>
   <div><strong>只读访客</strong><p>仅查看获授权的 TIMELINE、项目和任务信息。</p></div>
  </div>
 </section>`;
}

function pageSettings(){
 let p=getProject(state.settingsProjectId)||state.projects[0];
 if(!p)return pageTitle("项目设置","暂无项目。",`<button class="btn" data-action="new-project">新建项目</button>`);
 return pageTitle("项目设置","维护单个项目的基本信息、计划日期和非工作日。请先选择要设置的项目。",`<button class="btn-line" data-action="select-project" data-id="${p.id}">查看该项目 TIMELINE</button>`)+
 `<section class="panel"><div class="panel-head"><div><h2>选择项目</h2><p>项目设置相互独立，不会修改其他项目。</p></div></div>
 <label class="field" style="max-width:420px">当前设置项目<select id="settingsProjectSelect">${state.projects.map(x=>`<option value="${x.id}" ${x.id===p.id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></label>
 <div class="grid-3" style="margin-top:14px">
  <label class="field">项目名称<input id="settingName" type="text" value="${esc(p.name)}"></label>
  <label class="field">客户 / 品牌<input id="settingClient" type="text" value="${esc(p.client)}"></label>
  <label class="field">项目类型<input id="settingType" type="text" value="${esc(p.type)}"></label>
  <label class="field">项目状态<select id="settingStatus"><option ${p.status==="待启动"?"selected":""}>待启动</option><option ${p.status==="进行中"?"selected":""}>进行中</option><option ${p.status==="已完成"?"selected":""}>已完成</option></select></label>
  <label class="field">项目启动日<input id="settingStart" type="date" value="${p.startDate}"></label>
  <label class="field">目标交付日<input id="settingDeadline" type="date" value="${p.deadline}"></label>
 </div><div class="toolbar" style="margin-top:12px"><button class="btn" data-action="save-settings" data-id="${p.id}">保存项目设置</button><button class="btn-danger" data-action="delete-project" data-id="${p.id}">删除项目</button></div></section>
 <section class="panel"><h2>非工作日</h2><p class="lede">周六、周日默认不排工期；以下日期作为该项目假期跳过。</p>
 <div>${(p.holidays||[]).map((d,i)=>`<div class="toolbar" style="margin:7px 0"><input type="date" value="${d}" data-holiday-project="${p.id}" data-holiday-index="${i}" style="max-width:180px"><button class="btn-danger" data-action="remove-holiday" data-id="${p.id}" data-index="${i}">移除</button></div>`).join("")||'<p class="small muted">暂未设置额外假期。</p>'}</div>
 <button class="btn-line" data-action="add-holiday" data-id="${p.id}">＋ 添加假期</button></section>
 <section class="panel"><h2>数据与接口</h2><p class="lede">项目、任务和权限配置通过 Django API 保存到数据库。</p>${p.sourceFiles?.length ? `<p class="small muted">排期资料：${p.sourceFiles.map(esc).join("、")}</p>` : ""}<div class="toolbar"><button class="btn-line" data-action="export">导出 TIMELINE Excel</button><button class="btn-line" data-action="reset-demo">恢复演示数据</button></div></section>`;
}
function renderOverlay(){view.overlay=clean(overlayHtml());if(state.selectedTask)nextTick(updateTaskDependencies);}
function overlayHtml(){

 if(state.modal==="project"){
  return `<div class="dialog-back" data-action="close-modal"><div class="dialog" data-action="stop">
   <div class="panel-head"><div><h2>新建项目</h2><p>创建后可在项目 TIMELINE中维护任务。</p></div><button class="btn-line" data-action="close-modal">关闭 ×</button></div>
   <div class="grid-2">
    <label class="field">项目名称<input id="newProjectName" type="text" placeholder="例如：新品宣传视频"></label>
    <label class="field">客户 / 品牌<input id="newProjectClient" type="text" placeholder="例如：品牌名称"></label>
    <label class="field">项目类型<input id="newProjectType" type="text" placeholder="视频制作 / 平面拍摄 / 电商设计"></label>
    <label class="field">项目启动日<input id="newProjectStart" type="date" value="2026-12-08"></label>
    <label class="field">目标交付日<input id="newProjectDeadline" type="date" value="2027-01-20"></label>
   </div>
   <div class="toolbar" style="justify-content:flex-end;margin-top:15px"><button class="btn-line" data-action="close-modal">取消</button><button class="btn" data-action="create-project">创建项目</button></div>
  </div></div>`;
  return;
 }
 if(!state.selectedTask){return "";}
 const p=getProject(state.selectedTask.projectId),t=p?.tasks.find(x=>x.id===state.selectedTask.taskId);
 if(!p||!t){state.selectedTask=null;return "";}
 return taskDetail(p,t);
}
function taskDetail(p,t){
 const selected=new Set(t.deps||[]);
 const taskIndex=p.tasks.indexOf(t);
 const options=p.tasks.filter((task,index)=>task!==t&&(index<taskIndex||selected.has(task.id)));
 const deps=options.map(task=>`<label class="task-dep-option"><input type="checkbox" value="${esc(task.id)}" ${selected.has(task.id)?"checked":""}><span>${esc(task.name)}</span></label>`).join("");
 const projectId=esc(p.id),taskId=esc(t.id);
 const taskIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5H6a1 1 0 0 0-1 1v14h14V6a1 1 0 0 0-1-1h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m8 13 2 2 5-5"/></svg>';
 const calendarIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>';
 return `<div class="drawer-back" data-action="close-drawer" role="presentation">
  <section class="drawer task-detail" role="dialog" aria-modal="true" aria-labelledby="taskDetailTitle" data-action="stop">
   <header class="task-detail-header">
    <div class="task-detail-top">
     <div class="task-breadcrumb">${calendarIcon}<span>项目排期</span><span aria-hidden="true">›</span><span class="task-project-name">${esc(p.name)}</span><span aria-hidden="true">›</span><span>任务详情</span></div>
     <button type="button" class="task-close" data-action="close-drawer" aria-label="关闭">×</button>
    </div>
    <div class="task-heading">
     <span class="task-icon">${taskIcon}</span>
     <div><h2 id="taskDetailTitle">${esc(t.name)}</h2><div class="task-meta"><span class="task-stage">${esc(phaseBy(t.phase,p).name)}</span><span aria-hidden="true">·</span><span class="task-role">${esc(roleBy(t.role).name)}</span></div></div>
    </div>
   </header>
   <div class="task-detail-body">
    <div class="task-summary" id="taskSchedulePreview" role="status">
     <div><span id="taskScheduleLabel">当前排期</span><strong id="taskScheduleDates">${fmt(t.start)} – ${fmt(t.end)}</strong></div>
     <div><span>计划工期</span><strong><b id="taskScheduleDuration">${t.duration}</b> <small>工作日</small></strong></div>
     <div><span>预计投入</span><strong><b id="taskScheduleEffort">${t.personDays.toFixed(1)}</b> <small>人天</small></strong></div>
     <p id="taskScheduleReason" hidden></p>
    </div>
    <section class="task-detail-section">
     <h3>${taskIcon} 基本信息</h3>
     <div class="form-grid">
      <label class="field task-wide">任务名称<input id="editTaskName" type="text" value="${esc(t.name)}"></label>
      <label class="field">制作阶段<select id="editTaskPhase">${projectPhases(p).map(x=>`<option value="${esc(x.id)}" ${t.phase===x.id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></label>
      <label class="field">责任职能<select id="editTaskRole">${roles.map(x=>`<option value="${x.id}" ${t.role===x.id?"selected":""}>${x.name}${x.external?"（外部）":""}</option>`).join("")}</select></label>
     </div>
    </section>
    <section class="task-detail-section">
     <h3>${calendarIcon} 排期与资源</h3>
     <div class="form-grid">
      <label class="field">工期（工作日）<span class="task-unit"><input id="editTaskDuration" type="number" min="1" max="180" value="${t.duration}"><span>工作日</span></span></label>
      <label class="field">人数<span class="task-unit"><input id="editTaskHeadcount" type="number" min="1" max="50" value="${t.headcount}"><span>人</span></span></label>
      <div class="field"><span>开工规则</span><label class="task-start-option"><span class="task-switch"><input id="editTaskWeekend" type="checkbox" ${t.allowNonWorkdayStart?"checked":""}><span aria-hidden="true"></span></span>允许所选日期在非工作日开工</label></div>
      <label class="field">最早开始日<input id="editTaskStart" type="date" value="${t.manualStart||""}"></label>
      <p class="task-hint task-wide">留空时按项目和前置任务自动排期，默认跳过周末和项目假期。</p>
     </div>
    </section>
    <section class="task-detail-section">
     <h3>任务依赖 <span id="taskDepCount">已选择 ${options.filter(task=>selected.has(task.id)).length} 项</span></h3>
     <div class="field"><span>前置任务（可多选）</span>
      <div class="task-dependency" id="editTaskDeps">
       <div class="task-dep-chips" id="taskDepChips"></div>
       <input type="search" id="taskDepSearch" placeholder="搜索前置任务…" aria-label="搜索前置任务">
       <div class="task-dep-list">${deps}<p class="task-hint" id="taskDepEmpty" ${options.length?"hidden":""}>${options.length?"没有匹配的前置任务":"暂无可选前置任务"}</p></div>
      </div>
     </div>
    </section>
    <section class="task-detail-section">
     <h3>交付与说明</h3>
     <label class="field">交付物（每行一项）<textarea id="editTaskDeliverables" rows="3">${esc((t.deliverables||[]).join("\n"))}</textarea></label>
     <label class="field">任务说明<textarea id="editTaskNote" rows="3">${esc(t.note||"")}</textarea></label>
    </section>
   </div>
   <footer class="drawer-actions task-detail-footer">
    <button type="button" class="task-delete" data-action="delete-task" data-project="${projectId}" data-id="${taskId}">删除任务</button>
    <div class="task-footer-buttons"><button type="button" class="btn-line" data-action="close-drawer">取消</button><button type="button" class="btn" data-action="save-task" data-project="${projectId}" data-id="${taskId}">保存修改</button></div>
   </footer>
  </section></div>`;
}
function updateTaskDependencies(){
 const search=$("#taskDepSearch");
 if(!search)return;
 const query=search.value.trim().toLowerCase();
 const options=[...document.querySelectorAll(".task-dep-option")];
 const chips=$("#taskDepChips");
 chips.replaceChildren();
 let visible=0;
 let count=0;
 for(const option of options){
  const name=option.textContent.trim();
  option.hidden=!name.toLowerCase().includes(query);
  if(!option.hidden)visible++;
  const checkbox=option.querySelector("input");
  if(!checkbox.checked)continue;
  count++;
  const chip=document.createElement("button");
  chip.type="button";
  chip.className="task-dep-chip";
  chip.textContent=name+" ×";
  chip.setAttribute("aria-label","移除 "+name);
  chip.addEventListener("click",()=>{
   checkbox.checked=false;
   updateTaskDependencies();
   previewTaskSchedule();
   search.focus();
  });
  chips.append(chip);
 }
 if(!count)chips.textContent="尚未选择前置任务";
 $("#taskDepCount").textContent=`已选择 ${count} 项`;
 $("#taskDepEmpty").hidden=visible>0;
}

function openTask(projectId,taskId){state.selectedTask={projectId,taskId};renderOverlay();}
function addTask(startDate=state.calendarFocusDate||`${state.calendarMonth}-01`){
 if(state.activeProjectId==="all"){toast("请先在顶部选择一个具体项目，再添加任务");return;}
 const p=getProject(state.activeProjectId);
 if(!p){toast("请先创建或选择项目");return;}
 const id="TASK-"+Date.now();
 p.tasks.push({id,name:"新建任务",phase:p.phases?.[0]?.id||"develop",role:"producer",manualStart:startDate||p.startDate,duration:2,headcount:1,intensity:1,deps:[],deliverables:[],note:""});
 recalcProject(p);state.selectedTask={projectId:p.id,taskId:id};saveState();renderOverlay();
}
function timelineFilename(){
 const name=getProject(state.activeProjectId)?.name||"全部项目";
 const safeName=name.replace(/[<>:"/\\|?*\x00-\x1F]/g,"_").trim().replace(/\.+$/,"");
 return (safeName||"项目")+"_TIMELINE";
}
function printTimeline(){
 const title=document.title;
 document.title=timelineFilename();
 window.addEventListener("afterprint",()=>{document.title=title;},{once:true});
 window.print();
}
async function exportPdf(){
 const filename=timelineFilename();
 const markup=clean(pageCalendar());
 toast("正在生成 PDF…");
 try{
  const {downloadCalendarPdf}=await import("./calendar-pdf.js");
  await downloadCalendarPdf(markup,filename);
  toast("TIMELINE PDF 已下载");
 }catch(error){
  console.error(error);
  toast("PDF 下载失败，请重试");
 }
}
async function exportXlsx(){
 recalcAll();
 const calendar=document.createElement("template");
 calendar.innerHTML=clean(pageCalendar());
 const filename=timelineFilename()+".xlsx";
 const legend=phaseLegend(visibleProjects());
 try{
  const {buildCalendarWorkbook}=await import("./calendar-xlsx.js");
  const buffer=await buildCalendarWorkbook(calendar.content,legend);
  if(!buffer){toast("当前日期范围无法导出");return;}
  const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),0);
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
 if(!p){
  p={id,name:String(src.name??src.project_name??"新项目"),client:String(src.client??src.brand??""),type:String(src.type??src.project_type??"其他项目"),status:String(src.status??"进行中"),startDate:String(src.start_date??src.startDate??"2026-12-08"),deadline:String(src.deadline??src.end_date??"2027-01-20"),holidays:Array.isArray(src.holidays)?src.holidays:[],color:src.color||projectColors[state.projects.length%projectColors.length],source:"WorkBuddy MCP",tasks:[]};
  state.projects.push(p);
 }else{
  p.name=String(src.name??p.name);p.client=String(src.client??src.brand??p.client);p.type=String(src.type??src.project_type??p.type);p.status=String(src.status??p.status);p.startDate=String(src.start_date??src.startDate??p.startDate);p.deadline=String(src.deadline??src.end_date??p.deadline);p.holidays=Array.isArray(src.holidays)?src.holidays:p.holidays;p.source="WorkBuddy MCP";
 }
 if(Array.isArray(payload.tasks)){
  const incoming=payload.tasks.map((task,index)=>normalizeTask(task,index,p));
  if((payload.mode||"replace")==="append"){
   const ids=new Set(p.tasks.map(t=>t.id));incoming.forEach(t=>{if(!ids.has(t.id)){p.tasks.push(t);ids.add(t.id);}});
  }else p.tasks=incoming;
 }
 recalcProject(p);state.activeProjectId=p.id;state.settingsProjectId=p.id;state.page="calendar";
 const starts=p.tasks.map(t=>t.start).filter(Boolean).sort();if(starts.length){const d=date(starts[0]);state.calendarMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;}
 saveState();render();toast(`MCP 已写入：${p.name} · ${p.tasks.length} 个任务`);
 return {ok:true,project_id:p.id,project_name:p.name,task_count:p.tasks.length};
}
function registerMcp(){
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
 const p={id,name,client:$("#newProjectClient").value.trim(),type:$("#newProjectType").value.trim()||"其他项目",status:"待启动",startDate:$("#newProjectStart").value||"2026-12-08",deadline:$("#newProjectDeadline").value||"2027-01-20",holidays:[],color:projectColors[state.projects.length%projectColors.length],source:"手动创建",tasks:[]};
 state.projects.push(p);state.activeProjectId=id;state.settingsProjectId=id;state.modal=null;state.page="calendar";saveState();render();toast("项目已创建");
}
function readTaskScheduleInputs(task){
 return {
  manualStart:$("#editTaskStart").value||null,
  allowNonWorkdayStart:$("#editTaskWeekend").checked,
  deps:[...document.querySelectorAll("#editTaskDeps input:checked")].map(option=>option.value).filter(id=>id!==task.id),
  role:$("#editTaskRole").value,
  duration:Math.max(1,Number($("#editTaskDuration").value)||1),
  headcount:Math.max(1,Number($("#editTaskHeadcount").value)||1),
 };
}
function previewTaskSchedule(){
 const selection=state.selectedTask;
 if(!selection)return;
 const project=getProject(selection.projectId);
 const tasks=project.tasks.map(task=>({...task}));
 const task=tasks.find(item=>item.id===selection.taskId);
 if(!task)return;
 Object.assign(task,readTaskScheduleInputs(task));
 recalcProject({...project,tasks});
 let reason="";
 if(task.manualStart&&task.start!==task.manualStart){
  reason=task.manualStart<project.startDate
   ?" · 受项目启动日限制"
   :tasks.some(dep=>task.deps.includes(dep.id)&&dep.end>=task.manualStart)
    ?" · 需等待前置任务完成"
    :" · 所选日期为非工作日，已顺延";
 }
 $("#taskScheduleLabel").textContent="预计排期";
 $("#taskScheduleDates").textContent=`${fmt(task.start)} – ${fmt(task.end)}`;
 $("#taskScheduleDuration").textContent=task.duration;
 $("#taskScheduleEffort").textContent=task.personDays.toFixed(1);
 $("#taskScheduleReason").textContent=reason.replace(/^ · /,"");
 $("#taskScheduleReason").hidden=!reason;
}
function onAction(e){
 const el=e.target.closest("[data-action]");if(!el)return;const a=el.dataset.action;
 if(a==="stop"){e.stopPropagation();return;}
 if(a==="select-permission-role"){state.selectedPermissionRole=el.dataset.id;render();return;}
 if(a==="toggle-member-form"){state.showMemberForm=!state.showMemberForm;render();return;}
 if(a==="add-member"){
  const name=$("#newMemberName")?.value.trim(),department=$("#newMemberDepartment")?.value.trim()||"未设置",roleId=$("#newMemberRole")?.value||"viewer";
  if(!name){toast("请填写成员名称");return;}
  state.permissions.users.push({id:"U-"+String(Date.now()).slice(-8),name,department,roleId,status:"启用"});
  state.showMemberForm=false;saveState();render();toast("成员已添加");return;
 }
 if(a==="save-permissions"){saveState();state.permissionsDirty=false;render();toast("正在保存权限设置");return;}
 if(a==="reset-permissions"){
  if(!confirm("确定恢复默认角色权限吗？成员列表会保留，角色权限将恢复初始配置。"))return;
  const users=state.permissions.users||[];
  state.permissions=makeDefaultPermissions();state.permissions.users=users;
  state.selectedPermissionRole="admin";state.permissionsDirty=false;saveState();render();toast("默认权限已恢复");return;
 }
 if(a==="new-project"){state.modal="project";renderOverlay();return;}
 if(a==="close-modal"){state.modal=null;renderOverlay();return;}
 if(a==="create-project"){createProjectFromForm();return;}
 if(a==="select-project"){openProjectTimeline(el.dataset.id);return;}
 if(a==="settings-project"){state.settingsProjectId=el.dataset.id;state.page="settings";saveState();render();return;}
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
 if(a==="add-task-date"){
  const picked=el.dataset.date;
  if(picked){state.calendarFocusDate=picked;state.calendarMonth=picked.slice(0,7);addTask(picked);}
  return;
 }
 if(a==="add-task"){addTask();return;}
 if(a==="open-task"){openTask(el.dataset.project,el.dataset.id);return;}
 if(a==="close-drawer"){state.selectedTask=null;renderOverlay();return;}
 if(a==="save-task"){
  const p=getProject(el.dataset.project),t=p?.tasks.find(x=>x.id===el.dataset.id);if(!t)return;
  t.name=$("#editTaskName").value.trim()||"未命名任务";
  t.phase=$("#editTaskPhase").value;
  Object.assign(t,readTaskScheduleInputs(t));
  t.deliverables=$("#editTaskDeliverables").value.split(/\n/).map(x=>x.trim()).filter(Boolean);t.note=$("#editTaskNote").value.trim();
  state.selectedTask=null;recalcProject(p);saveState();render();toast("任务已更新，项目后续日期已重算");return;
 }
 if(a==="delete-task"){
  const p=getProject(el.dataset.project);if(!p)return;p.tasks=p.tasks.filter(t=>t.id!==el.dataset.id);p.tasks.forEach(t=>t.deps=(t.deps||[]).filter(id=>id!==el.dataset.id));state.selectedTask=null;recalcProject(p);saveState();render();toast("任务已删除");return;
 }
 if(a==="save-settings"){
  const p=getProject(el.dataset.id);if(!p)return;p.name=$("#settingName").value.trim()||"未命名项目";p.client=$("#settingClient").value.trim();p.type=$("#settingType").value.trim();p.status=$("#settingStatus").value;p.startDate=$("#settingStart").value||p.startDate;p.deadline=$("#settingDeadline").value||p.deadline;recalcProject(p);saveState();render();toast("项目设置已保存");return;
 }
 if(a==="delete-project"){
  if(!confirm("确定删除该项目及其全部任务吗？"))return;state.projects=state.projects.filter(p=>p.id!==el.dataset.id);state.activeProjectId="all";state.settingsProjectId=state.projects[0]?.id||"";state.page="projects";saveState();render();toast("项目已删除");return;
 }
 if(a==="add-holiday"){const p=getProject(el.dataset.id);if(p){p.holidays.push("2027-02-01");recalcProject(p);saveState();render();}return;}
 if(a==="remove-holiday"){const p=getProject(el.dataset.id);if(p){p.holidays.splice(Number(el.dataset.index),1);recalcProject(p);saveState();render();}return;}
 if(a==="export"){exportXlsx();return;}
 if(a==="reset-demo"){if(!confirm("恢复演示数据会覆盖数据库中的所有项目和任务，确定继续吗？"))return;state.projects=makeDemoProjects();state.activeProjectId="all";state.settingsProjectId=state.projects[0].id;state.calendarMonth="2026-12";state.page="calendar";saveState();render();toast("演示数据已恢复");return;}
}
function click(e){
 onAction(e);
 const nav=e.target.closest("[data-page]");if(nav){state.page=nav.dataset.page;if(state.page==="settings"&&!getProject(state.settingsProjectId))state.settingsProjectId=state.projects[0]?.id||"";saveState();render();}
}
function change(e){
 if(e.target.matches("#editTaskDeps input"))updateTaskDependencies();
 if(e.target.matches("#editTaskStart,#editTaskWeekend,#editTaskDeps input,#editTaskRole,#editTaskDuration,#editTaskHeadcount"))previewTaskSchedule();
 if(e.target.id==="projectScope"){state.activeProjectId=e.target.value;saveState();render();return;}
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
 if(e.target.id==="settingsProjectSelect"){state.settingsProjectId=e.target.value;saveState();render();}
 const perm=e.target.closest("[data-permission-module]");
 if(perm){
  const role=state.permissions.roles.find(r=>r.id===state.selectedPermissionRole);
  if(role){
   role.permissions=role.permissions||{};
   const moduleId=perm.dataset.permissionModule,actionId=perm.dataset.permissionAction;
   const current=role.permissions[moduleId]||[];
   role.permissions[moduleId]=perm.checked?[...new Set([...current,actionId])]:current.filter(x=>x!==actionId);
   state.permissionsDirty=true;
   const badge=document.querySelector(".panel .panel-head .badge");
   if(badge){badge.classList.replace("teal","gold");badge.textContent="有未保存修改";}
  }
 }
 const userRole=e.target.closest("[data-user-role]");
 if(userRole){
  const user=state.permissions.users.find(u=>u.id===userRole.dataset.userRole);
  if(user){user.roleId=userRole.value;saveState();toast("成员角色已更新");}
 }
 const h=e.target.closest("[data-holiday-project]");if(h){const p=getProject(h.dataset.holidayProject);if(p){if(!h.value){render();return;}p.holidays[Number(h.dataset.holidayIndex)]=h.value;recalcProject(p);saveState();render();}}
}
function input(e){if(e.target.id==="taskDepSearch")updateTaskDependencies();if(e.target.id==="projectSearch"){const pos=e.target.selectionStart;state.projectSearch=e.target.value;view.content=clean(pageProjects());nextTick(()=>{const n=$("#projectSearch");n?.focus();n?.setSelectionRange(pos,pos);});}}
async function start(){
 try{await loadState();render();registerMcp();view.ready=true;}
 catch(error){view.sync="加载失败："+error.message;}
}
return {view,start,click,change,input,exportXlsx,exportPdf,print:printTimeline};
}
