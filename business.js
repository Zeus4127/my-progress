/* "My business": one live map of the whole system. Reads ONE file, feed/my_business.json.
 * Colour = how it is going. A number or a mark always goes with the colour. Tap anything for the few facts behind it.
 * Honesty rules: a reading over an hour old turns grey, and lines only move where a job is really open. */
let BIZ=null,BIZ_ERR=false,BIZ_TAP="";
const bzList=v=>Array.isArray(v)?v.filter(x=>x&&typeof x=="object"):[];
const bzMs=v=>{const t=Date.parse(v||"");return Number.isFinite(t)?t:null};
const bzNum=v=>typeof v=="number"&&Number.isFinite(v)?v:null;
const bzOld=v=>{const t=bzMs(v);return t==null||t-Date.now()>3e5||Date.now()-t>(bzNum(BIZ&&BIZ.stale_minutes)||60)*6e4};
/* health, socials and brains each carry their own "good until" time: past it, missing or unreadable means no reading */
const bzGone=s=>{const u=bzMs(s.good_until),n=Date.now();return u==null||n>=u||u-n>1728e5||(s.checked_at!=null&&!(n-bzMs(s.checked_at)<1728e5))};
const bzFileOld=()=>!BIZ||bzOld(BIZ.made_at);
const bzClock=v=>{
 const t=bzMs(v);if(t==null)return"no reading";
 const f=o=>new Intl.DateTimeFormat("en-AU",{timeZone:SYD_TZ,...o}).format(new Date(t));
 const time=f({hour:"numeric",minute:"2-digit"}).toLowerCase();
 return sydDay(t)==sydDay(Date.now())?time:f({day:"numeric",month:"short"})+", "+time;
};
const bzSpan=v=>{const t=bzMs(v);if(t==null)return"";const m=Math.max(0,Math.floor((Date.now()-t)/6e4)),h=Math.floor(m/60);return m<60?`${m} min`:h<48?`${h} h ${m%60} min`:`${Math.floor(h/24)} days`};
/* A stuck updater can't say so on this page, so the page says it: no new numbers for over an hour, its night rest (2:50 to 7:00 am) not counted. Gone by itself after the next good update. */
const bzLate=()=>{
 const t=BIZ&&bzMs(BIZ.made_at);if(t==null)return"";
 const [h,m]=new Intl.DateTimeFormat("en-GB",{timeZone:SYD_TZ,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date()).split(":").map(Number),now=h*60+m,age=(Date.now()-t)/6e4,rest=Math.max(0,Math.min(now,420)-Math.max(now-age,170));
 return age-rest>60?`No fresh numbers since ${bzClock(BIZ.made_at)}. This page still shows the last good ones.`:"";
};
/* the top of a screen that is not redrawn: its line, its chip and its notice are made fresh, so "waiting" and "Old:" come and go together everywhere */
const bzLateBar=()=>{
 const line=document.querySelector(".wip");if(!line||location.hash=="#business")return;
 const t=document.createElement("template");t.innerHTML=topbar();
 const now=s=>document.querySelector(s),next=s=>t.content.querySelector(s),same=(a,b)=>{if(a&&b&&a.outerHTML!=b.outerHTML){a.className=b.className;a.innerHTML=b.innerHTML}};
 same(line,next(".wip"));same(now(".top .chip"),next(".top .chip"));
 const bar=now(".feed-warn"),say=next(".feed-warn");if(bar&&say)same(bar,say);else if(bar)bar.remove();else if(say)line.after(say);
};
/* jobs for you that are not a yes: a yes is always read from the project cards, so the two can never disagree */
const bzJobs=()=>bzList(BIZ&&BIZ.needs_you).filter(n=>!n.say&&String(n.title||"").trim());
/* the page owns the one list; an older saved page without it still gets a list, never a crash */
const bzYou=()=>typeof forYou=="function"?forYou():bzList(BIZ&&BIZ.needs_you).map(n=>({t:String(n.title||""),say:n.say||""}));
/* a zero is only a real zero when the list behind it could be read */
const bzNeedsRead=()=>!!BIZ&&Array.isArray(BIZ.needs_you)&&BIZ.records_missing===0;
const bzCap=s=>String(s||"").replace(/^the /,"").replace(/^./,c=>c.toUpperCase());

/* ---------- the four colours ---------- */
const TONES={good:["Good","✓"],watch:["Watch","!"],bad:["Bad","✕"],none:["Unknown","?"]};
const bzRate=p=>p==null?"none":p>=80?"good":p>=60?"watch":"bad";
/* a failed check is red, however high it scored */
const bzTone=s=>s.verdict=="pass"?(s.changed_since?"watch":"good"):s.verdict=="fail"?"bad":"none";

/* ---------- icons, drawn as lines ---------- */
const BI={you:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',boss:'<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.500v5M12 12.500l-5.500 4.500M12 12.500l5.500 4.500"/>',
health:'<path d="M3 12h4l2-6 4 13 3-7h5"/>',brains:'<path d="M12 5a3.500 3.500 0 0 0-6.500 1.500A3.500 3.500 0 0 0 4 13a3.500 3.500 0 0 0 4 5.500 3 3 0 0 0 4 .5zM12 5a3.500 3.500 0 0 1 6.500 1.500A3.500 3.500 0 0 1 20 13a3.500 3.500 0 0 1-4 5.500 3 3 0 0 1-4 .5z"/>',business:'<rect x="4" y="13" width="6" height="7" rx="1"/><rect x="14" y="13" width="6" height="7" rx="1"/><rect x="9" y="4" width="6" height="6" rx="1"/>',
main:'<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M2 20h20"/>',second:'<rect x="3" y="5" width="12" height="10" rx="1.500"/><path d="M9 15v4M6 19h6"/><rect x="17" y="5" width="4" height="14" rx="1"/>',third:'<rect x="5" y="6" width="14" height="10" rx="1.500"/><path d="M3 19h18"/>',fourth:'<rect x="5" y="6" width="14" height="10" rx="1.500"/><path d="M3 19h18"/>',
storm:'<path d="M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.500 1.500 3.300 3.300 0 0 1 0 6.500M13 11l-3 5h4l-3 5"/>',music:'<circle cx="7" cy="18" r="2.500"/><circle cx="17" cy="16" r="2.500"/><path d="M9.500 18V6l10-2v12"/>',post:'<path d="M4 11v3l11 5V6zM15 9a4 4 0 0 1 0 7M7 15v4h3"/>',ring:'<path d="M12 4a8 8 0 1 0 8 8M12 8a4 4 0 1 0 4 4M12 12l7-7"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
house:'<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>',cube:'<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',dog:'<path d="M4 20V5M4 5h13l-3 4 3 4H4"/>',chart:'<path d="M4 19V5M4 19h16M8 15l4-5 3 3 5-7"/>',land:'<path d="M3 19l6-10 4 6 3-4 5 8z"/>',phone:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',tag:'<path d="M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01"/>',shield:'<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 8v7M8.500 11.500h7"/>',food:'<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-3 2-3 8 0 9v9"/>',plane:'<path d="M3 13l18-9-6 17-4-7zM11 14l10-10"/>',tent:'<path d="M12 4L3 20h18zM12 11l-4 9M12 11l4 9"/>',fit:'<path d="M3 12h18M6 7v10M18 7v10M3 10v4M21 10v4"/>',page:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M9 9v11"/>'};
const bzIc=k=>`<svg class="bi" viewBox="0 0 24 24" aria-hidden="true">${BI[k]||BI.page}</svg>`;
const BZ_SHORT={"Granite Storms":["Storms","storm"],"Granite Thunder":["Thunder","music"],"Social Manager":["Social app","post"],"My Progress":["Progress","ring"],"Studio Hull":["Studio","house"],"Granite Belt 3D":["3D shop","cube"],"Track Edge":["Track","dog"],"Shares & Crypto":["Shares","chart"],"Acreage Finder":["Acreage","land"],"App Finder":["Apps","phone"],"Bargain Finder":["Bargains","tag"],"Survive Offline":["Survive","shield"],"World Recipe Book":["Recipes","food"],"Travel Hull":["Travel","plane"],"Hill View":["Hill View","tent"],"Pulse Routine":["Pulse","fit"],"Pitch sites":["Pitches","page"],"Private project":["Private","lock"]};

const KIND={build:"building",check:"checking",manage:"looking after"};
/* ---------- who is who: one row for each manager and each AI, all of it from the feed. Nothing is worked out here. ---------- */
const bzIsParked=p=>!bzList(p.jobs).length&&/(^|\s)Parked\b/.test(p.note||"")&&p.id!="socials";
/* the cards he has opened: as many as he likes, and they stay open through the redraw every minute */
const BW_OPEN=new Set();
/* each live check that did not pass, straight from the "last" rows: "at 83", or "Granite Storms at 56" where a manager has several */
const bzFails=p=>bzList(p.last).filter(l=>/live check$/i.test(l.what||"")&&/^did not pass/i.test(l.result||"")).map(l=>`${l.what.replace(/\s*live check$/i,"")} ${l.result.replace(/^did not pass\s*/i,"")}`.trim());
const bzFailLine=(words,tag="p")=>{const t=bzFileOld()?"none":"bad";return `<${tag} class="bw-fail ${t}">${bzMark(t)}<span>${esc(words)}</span></${tag}>`};
const bzPerson=p=>{
 const jobs=bzList(p.jobs),last=bzList(p.last),old=bzFileOld(),main=p.id=="main";
 /* a worker with nothing open is simply free; only an open job can go quiet */
 const [t,state]=old?["none","Old reading"]:p.state=="stuck"?["bad","Needs help"]:!jobs.length&&!main?["none",bzIsParked(p)?"Parked":p.ai?"Free now":"Nothing running"]:p.state=="quiet"?["watch","No word for over an hour"]:["good","Working"];
 const line=(a,b)=>`<div><dt>${a}</dt><dd>${b}</dd></div>`,sub=(l,tag="small")=>{const x=l.filter(Boolean);return x.length?` <${tag}>${esc(x.join(" · "))}</${tag}>`:""};
 const place=j=>{const w=j.where||({main:"Main computer",second:"Desktop (second computer)",third:"Laptop",fourth:"Small laptop"})[p.computer];return !w||/not recorded/.test(w)?"Computer not recorded":w};
 /* say which project only where the row covers more than one */
 const many=p.ai||p.id=="socials",whose=j=>!many||/private/.test(j.for||"")||String(j.what).includes(j.for)?"":` (${esc(j.for)})`;
 const now=jobs.length?jobs.map(j=>`<span>${esc(j.what)}${whose(j)}${sub([p.ai&&p.computer?"":place(j),j.since?bzSpan(j.since)+" so far"+(j.long?", a long one":""):"start time not recorded"])}</span>`).join(""):esc(p.now||"Nothing running");
 const own=jobs.filter(j=>j.checked_by=="This job is the check").length,who=[...new Set(jobs.filter(j=>j.checked_by!="This job is the check").map(j=>j.checked_by))].filter(Boolean).join(" and ");
 const by=!jobs.length?p.checked_by||"No record":!own?who||"No record":who?`${who}. ${own} ${own==1?"job is a check itself":"jobs are checks themselves"}`:"Nobody, this job is the check";
 const done=last.length?last.map(l=>`<span>${esc(l.what)}: <b>${esc(l.result)}</b>${sub([bzClock(l.at),/not recorded/.test(l.where||"")?"computer not recorded":p.ai?"":l.where],"i")}</span>`).join(""):"No finished job on record";
 const em=`<em>${t=="none"?"":bzMark(t)}${state}</em>`,full=`<p>${esc(p.role||"")}</p><dl>${line("Now",now)}${line("Checks it",esc(by))}${line("Last",done)}${line("Next",esc(p.next||"No next step on record"))}${/(^|\s)Parked\b./.test(p.note||"")&&p.note!="Parked."?line("Parked",esc(p.note)):""}</dl>`;
 if(p.ai)return `<article class="bw ${t}"><header><h3>${esc(p.name)}</h3>${em}</header>${full}</article>`;
 /* a manager is a short card: name, state, a failed check, the job now. Tap for the rest. */
 const open=BW_OPEN.has(p.id),fails=bzFails(p),brief=jobs.length?jobs.map(j=>`<span>${esc(j.what)}${whose(j)}</span>`).join(""):main?esc(p.now||""):"";
 return `<article class="bw ${t}${open?"":" shut"}"><h3><button type="button" class="bw-tap" data-bw="${esc(p.id)}" aria-expanded="${open}" aria-controls="bw-${esc(p.id)}"><span>${esc(p.name)} ${em}</span><i aria-hidden="true">${open?"–":"+"}</i></button></h3>${fails.length?bzFailLine(`Last live check did not pass${/^at /.test(fails[0])?" ":": "}${fails.join(", ")}`):""}<div id="bw-${esc(p.id)}">${open?full:brief?`<div class="bw-now">${brief}</div>`:""}</div></article>`;
};
const bzPeople=()=>{
 /* a feed made before this page has no "last" or "next": then the list stays away instead of showing half rows */
 const all=[...bzList(BIZ.managers),...bzList(BIZ.workers)];if(!all.length||all.some(p=>!Array.isArray(p.last)))return"";
 const M=bzList(BIZ.managers),busy=l=>[...l].sort((a,b)=>!!bzList(b.jobs).length-!!bzList(a.jobs).length),W=busy(bzList(BIZ.workers)),idle=p=>p.id!="main"&&!bzList(p.jobs).length,up=M.filter(p=>!idle(p)),free=M.filter(p=>idle(p)&&!bzIsParked(p)),rest=M.filter(bzIsParked),on=W.filter(w=>bzList(w.jobs).length).length;
 const list=l=>`<div class="bw-list">${l.map(bzPerson).join("")}</div>`;
 /* three drawers, opened with the same tap as every box on the map. A failed check inside one is said on the outside. */
 const failed=l=>{const f=l.flatMap(p=>p.ai?[]:bzFails(p).map(x=>/^at /.test(x)?`${String(p.name).replace(/ Manager$/,"")} ${x}`:x));return f.length?bzFailLine(`Did not pass: ${f.join(", ")}`,"small"):""};
 const drawer=(id,h,note,l)=>{const open=BIZ_TAP==id;return l.length?`<button type="button" class="bw-more" data-bm="${id}" aria-expanded="${open}"><span>${h}<small>${note}</small>${failed(l)}</span><i aria-hidden="true">${open?"–":"+"}</i></button>${open?list(l):""}`:""};
 return `<section class="bw-all"><h2>Who is who</h2>${list([...up.filter(p=>p.group=="top"),...busy(up.filter(p=>p.group!="top"))])}${drawer("people-idle","Nothing running",`${free.length} ${free.length==1?"manager":"managers"}`,free)}${drawer("people-ai","The AI workers",`${on} on a job, ${W.length-on} free`,W)}${drawer("people-parked","Parked projects",`${rest.length}, nothing running on them`,rest)}</section>`;
};
document.addEventListener("click",e=>{const b=e.target.closest("[data-bw]");if(!b)return;const id=b.dataset.bw;if(!BW_OPEN.delete(id))BW_OPEN.add(id);bzRedraw()});
/* Escape shuts the card he is on, and only that */
document.addEventListener("keydown",e=>{const b=e.key=="Escape"&&e.target.closest&&e.target.closest("[data-bw]");if(b&&BW_OPEN.delete(b.dataset.bw)){e.stopImmediatePropagation();bzRedraw()}});

/* ---------- pieces ---------- */
const bzMark=t=>`<i class="bm-mark" aria-hidden="true">${TONES[t][1]}</i>`;
const bzRing=(pct,icon,t)=>`<span class="bm-ring" style="--p:${pct==null?0:Math.max(0,Math.min(100,pct))}">${bzIc(icon)}</span>`;
/* one spoken name per box, and a mark on every box that is not good, so colour is never the only sign */
const bzNode=(id,o,said,inner,cls="")=>`<button type="button" class="bm-n ${o.t} ${cls}" data-bm="${esc(id)}" aria-expanded="${BIZ_TAP==id}" aria-label="${esc(`${o.name}, ${said}, ${TONES[o.t][0]}`)}">${o.t=="good"?"":bzMark(o.t)}${inner}</button>`;
/* wires: from the boxes above, into one line, out to the boxes below. Each drop takes the colour of the box it feeds. */
const bzWire=(up,down,label="",pairs="")=>{
 /* small phones: the computers sit two by two, so the lines meet the two boxes of the row they touch, not four boxes side by side */
 const last=up.length%2?[{on:up.some(u=>u.on)}]:[0,1].map(c=>({on:up.some((u,i)=>i%2==c&&u.on)}));
 return `<div class="bm-link${pairs?" pairs":""}">${bzWireSvg(up,down)}${pairs?bzWireSvg(pairs=="up"?last:up,pairs=="down"?down.slice(0,2):down," two"):""}${label?`<span>${label}</span>`:""}</div>`;
};
const bzWireSvg=(up,down,cls="")=>{
 const x=(i,n)=>(i+.5)*300/n,W=[];
 up.forEach((u,i)=>W.push(`<path class="none${u.on&&!bzFileOld()?" on":""}" d="M${x(i,up.length)} 0V13"/>`));
 const xs=[...up.map((_,i)=>x(i,up.length)),...down.map((_,i)=>x(i,down.length))];
 if(xs.length>2||xs[0]!=xs[1])W.push(`<path class="none" d="M${Math.min(...xs)} 13H${Math.max(...xs)}"/>`);
 down.forEach((d,i)=>W.push(`<path class="${d.t}${d.on&&!bzFileOld()?" on":""}" d="M${x(i,down.length)} 13V26"/>`));
 return `<svg class="bm-wire${cls}" viewBox="0 0 300 26" preserveAspectRatio="none" aria-hidden="true">${W.join("")}</svg>`;
};

/* ---------- everything on the map, worked out once ---------- */
const FLOW=["waiting","building","checking","ready","done"];
const bzModel=()=>{
 const old=bzFileOld(),q=t=>old?"none":t,S=bzList(BIZ.scores),by=id=>S.find(s=>s.id==id)||{},M=bzList(BIZ.managers),mg=id=>M.find(m=>m.id==id)||{};
 const W=bzList(BIZ.workers),need=bzYou(),fl=id=>bzList(BIZ.flow).find(f=>f.id==id),F=id=>bzList((fl(id)||{}).items);
 const building=F("building"),checking=F("checking"),done=F("done"),nextUp=F("waiting").filter(i=>/^next main project/i.test(i.what||"")),waiting=F("waiting").filter(i=>!nextUp.includes(i)),ready=need.filter(n=>n.say).map(n=>({for:n.t})),jobs=[...building,...checking];
 /* a zero only counts as good news when every record behind it was really there */
 const whole=Array.isArray(BIZ.needs_you)&&FLOW.every(i=>fl(i)&&Array.isArray(fl(i).items))&&S.length>0&&M.length>0&&W.length>0&&bzList(BIZ.computers).length>0&&BIZ.records_missing===0&&!(!jobs.length&&W.some(w=>bzList(w.jobs).length));
 const N={},put=(id,o)=>N[id]=o,num=n=>n||whole?String(n):"?",tone=(n,t)=>q(n?t:whole?"good":"none"),gap=["Some records could not be read","","none"];
 const list=(l,none)=>[...(l.length?l:whole?[[none,""]]:[]),...(whole?[]:[gap])];
 put("you",{t:tone(need.length,"watch"),name:"You",num:num(need.length),facts:list(need.map(n=>[n.t,n.say?`Type: ${n.say}`:""]),"Nothing is waiting on you")});
 const heard=mg("main").heard_at;
 put("boss",{t:q(!whole||bzOld(heard)?"none":"good"),name:"Coordinator",num:num(jobs.length),on:jobs.length,facts:[["Open jobs",num(jobs.length)],["Last heard",bzClock(heard)]]});
 /* overall scores use the health system's own light, not a rule made up here */
 for(const [id,name] of [["health","Health"],["socials","Socials"]]){const s=by(id),h=bzGone(s)?{...s,score:null}:s;put(id,{t:q(h.score==null||!TONES[h.light]?"none":h.light),name,pct:h.score,num:h.score==null?"?":`${h.score}<small>%</small>`,said:h.score==null?"no score":h.score+" percent",ic:id=="health"?"health":"post",facts:[["Score",h.score==null?"none":`${h.score}%`],["Scored",bzClock(h.checked_at)],...(id=="health"?[["Checked","daily at 7:30 am"]]:[]),...bzList(h.parts).map(p=>[p.name,p.score==null?"no score":`${p.score}%`,bzTone(p)])]})}
 for(const [id,name,unit] of [["brains","Brains","ok"],["business","Structure","ready"]]){const s=by(id),g=s.ring&&s.ring.of&&!(id=="brains"&&bzGone(s))?s.ring:null;
  put(id,{t:q(!g?"none":g.bad?"bad":g.warn?"watch":g.n==g.of?"good":"none"),name,pct:g?Math.round(100*g.n/g.of):null,num:!g?"?":id=="brains"?`${Math.round(100*g.n/g.of)}<small>%</small>`:`${g.n}<small>/${g.of} ${unit}</small>`,read:g&&id=="brains"?bzClock(s.checked_at).split(", ").pop():"",said:!g?"no reading":id=="brains"?`${Math.round(100*g.n/g.of)} percent, ${g.n} of ${g.of} seats good, read ${bzClock(s.checked_at)}`:`${g.n} of ${g.of} ${unit}`,ic:id,
   facts:!g?[["No reading",""]]:id=="brains"?[["Seats that are good",`${g.n} of ${g.of}`,"good"],["With a problem",g.bad+g.warn,g.bad?"bad":g.warn?"watch":""],["Not heard from",g.unknown,g.unknown?"none":""],["Read",bzClock(s.checked_at)],...String(s.note||"").split(/(?=Problem: |Not heard from: )/).slice(1).map(x=>[x.trim(),""])]:[["In place",g.n,"good"],["Partly there",g.warn,g.warn?"watch":""],["Missing",g.bad,g.bad?"bad":""],["This list still needs its own check","","none"]]})}
 for(const [id,name] of [["builder","Builder AI"],["checker","Checker AI"]]){const f=bzList(BIZ.fuel).find(f=>f.id==id)||{},o=f.used==null||bzOld(f.read_at);
  put("fuel-"+id,{t:q(o||!TONES[f.tone]?"none":f.tone),name,pct:f.used,said:f.used==null?"no reading":f.used+" percent used this week",on:W.some(w=>w.ai==id&&w.state!="quiet"&&bzList(w.jobs).length),facts:[["Used this week",f.used==null?"no reading":`${f.used}%`],["Left",f.used==null?"no reading":`${100-f.used}%`],["Read",bzClock(f.read_at)]]})}
 for(const [id,name] of [["main","Main"],["second","Second"],["third","Laptop"],["fourth","Small"]]){
  const c=bzList(BIZ.computers).find(c=>c.id==id)||{},ws=W.filter(w=>w.computer==id),mine=ws.flatMap(w=>bzList(w.jobs)),n=mine.length,o=!!c.heard_at&&bzOld(c.heard_at),blank=c.busy==null||c.memory==null;
  const stuck=ws.some(w=>w.state=="stuck"),quiet=n&&ws.every(w=>w.state=="quiet"||!bzList(w.jobs).length);
  put("pc-"+id,{t:q(!c.id||(blank&&!o)?"none":o||stuck||c.too_busy?"bad":quiet||c.memory>=75||c.busy>=75?"watch":"good"),name,ic:id,c,num:old||!c.id?"?":o?"No word":`${n}<small> ${n==1?"job":"jobs"}</small>`,said:old||!c.id?"no reading":o?"no word":`${n} jobs, ${c.busy??"?"} percent busy, ${c.memory??"?"} percent memory`,on:n&&!quiet&&!o,
   facts:[["Working",c.busy==null?"?":`${c.busy}%`],["Memory",c.memory==null?"?":`${c.memory}%`],c.heard_at||!c.id?["Last heard",bzClock(c.heard_at),o&&c.id?"bad":""]:["Sends no load readings","","none"],...(quiet?[["Its jobs have gone quiet","","watch"]]:[]),...mine.map(j=>[`${bzCap(j.for)}: ${j.what?j.what.charAt(0).toLowerCase()+j.what.slice(1):KIND[j.kind]||"working"}`,bzSpan(j.since),j.long?"watch":""])]})}
 /* today's checks only: a build job that stopped is not a failed check */
 const ct=BIZ.checks_today,day=t=>new Date(t).toLocaleDateString("en-AU",{timeZone:"Australia/Sydney"}),fresh=!old&&ct&&Number.isInteger(ct.passed)&&Number.isInteger(ct.failed)&&day(bzMs(BIZ.made_at))==day(Date.now()),ok=fresh?ct.passed:null,bad=fresh?ct.failed:null;
 const job=l=>l.slice(0,8).map(i=>[bzCap(i.for||i.what),i.since?bzSpan(i.since):i.at?bzClock(i.at):"",i.long?"watch":""]);
 const step=(id,name,l,t)=>put(id,{t,name,num:num(l.length),said:num(l.length),on:l.length,facts:list(job(l),"None right now")});
 step("s-wait","To fix",waiting,tone(waiting.length,waiting.length>8?"bad":"watch"));
 if(nextUp.length)N["s-wait"].facts.push(...nextUp.map(i=>[`Next to start, not a fix: ${bzCap(i.for)}`,""]));
 step("s-build","Build",building,tone(building.length,"good"));
 step("s-check","Check",checking,tone(checking.length,"good"));
 step("s-yes","Your yes",ready,tone(ready.length,"watch"));
 step("s-done","Done",done,tone(done.length,"good"));N["s-done"].facts=list([["Finished today",num(done.length)]],"");
 const P=S.length?[...bzList(by("socials").parts),...S.filter(s=>!["socials","health","brains","business"].includes(s.id))].map(s=>{
  const [short,ic]=BZ_SHORT[s.name]||[s.name,"page"],live=jobs.filter(j=>j.for==s.name||(s.verdict=="private"&&/private/.test(j.for||""))).length,t=q(bzTone(s));
  return Object.assign(put("p-"+s.name,{t,name:short,ic,pct:s.score,num:s.verdict=="private"?"–":s.score==null?"?":`${s.score}<small>%</small>`,said:s.score==null?(s.verdict=="private"?"kept private":"no score"):s.score+" percent"+(live?`, ${live} open`:""),on:live,facts:[[s.name,s.verdict=="private"?"Kept private":s.verdict=="pass"?"Passed":s.verdict=="fail"?"Failed":"Not checked",t],...(s.score==null?[]:[["Score",`${s.score}%`]]),...(s.checked_at?[["Checked",bzClock(s.checked_at)]]:[]),...(s.changed_since?[["Changed since its check","","watch"]]:[]),["Jobs on it now",live]]}),{id:"p-"+s.name});
 }):[];
 const rank={bad:0,watch:1,none:2,good:3};P.sort((a,b)=>rank[a.t]-rank[b.t]||(a.pct??101)-(b.pct??101));
 /* what a number leaves out, and when an answer is due: said where he taps, straight from the data */
 const says=id=>String(by(id).note||""),later=(says("business").match(/Very important, later: [^.]+\. Not done yet\./)||[])[0];
 if(later&&N.business.pct!=null)N.business.facts.push([later,"","watch"]);
 if(/^The system only/.test(says("health"))&&N.health.pct!=null)N.health.facts.push(["The system only. Projects are shown separately.",""]);
 N.you.facts=N.you.facts.map((f,i)=>{const n=need[i];return n&&!n.say&&n.b?[`${n.t}${/[.?!]$/.test(n.t)?"":"."} ${n.b}`,""]:f});
 /* ONE count for the whole page: every box on it. Home shows the same numbers. */
 const count={good:0,watch:0,bad:0,none:0};Object.values(N).forEach(o=>count[o.t]++);
 if(old)Object.values(N).forEach(o=>o.facts=o.facts.map(f=>[f[0],f[1]]));
 return {N,P,old,bad,ok,count,whole};
};
/* the few facts behind a box, opened under its own row */
const bzSheet=(m,ids)=>{
 const o=ids.includes(BIZ_TAP)&&m.N[BIZ_TAP];if(!o)return"";
 return `<div class="bm-sheet ${o.t}" role="status"><b>${esc(o.name)} <em>${TONES[o.t][0]}</em></b><dl>${o.facts.map(f=>`<div class="${f[2]||""}"><dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd></div>`).join("")}</dl></div>`;
};
const bzMap=()=>{
 const m=bzModel(),N=m.N,g=id=>N[id],T=id=>({t:g(id).t,on:g(id).on}),bar=(l,v)=>`<span class="bm-m"><small>${l}</small><small>${v==null?"?":v+"%"}</small><span class="bm-bar"><i style="width:${v||0}%"></i></span></span>`;
 const mg=["health","brains","business","socials"],fu=["fuel-builder","fuel-checker"],pc=["pc-main","pc-second","pc-third","pc-fourth"],st=["s-wait","s-build","s-check","s-yes","s-done"];
 const sick=m.P.filter(p=>p.t!="good"),fine=m.P.filter(p=>p.t=="good"),open=n=>n?`<em>${n} ${n==1?"job":"jobs"} on</em>`:"";
 const rt=m.old||!(m.ok+m.bad)?"none":m.bad?"bad":"good";
 return `<div class="bm-sum">${["bad","watch","good","none"].map(t=>`<span class="${t}">${bzMark(t)}<b>${m.count[t]}</b>${TONES[t][0]}</span>`).join("")}</div>
 ${m.whole||m.old?"":`<p class="bm-gap none">${bzMark("none")} Some records could not be read</p>`}
 <div class="bm">
 <div class="bm-row one">${bzNode("you",g("you"),g("you").num+" to do",`${bzIc("you")}<b>You</b><strong>${g("you").num}<small> to do</small></strong>`,"big")}</div>${bzSheet(m,["you"])}
 ${bzWire([{}],[T("boss")],"your yes ↓ ↑ updates")}
 <div class="bm-row one">${bzNode("boss",g("boss"),g("boss").num+" jobs",`${bzIc("boss")}<b>Coordinator</b><strong>${g("boss").num}<small> jobs</small></strong>`,"big")}</div>${bzSheet(m,["boss"])}
 ${bzWire([{}],mg.map(T),"watches")}
 <div class="bm-row four">${mg.map(k=>bzNode(k,g(k),g(k).said,`${bzRing(g(k).pct,g(k).ic,g(k).t)}<strong>${g(k).num}</strong><b>${g(k).name}</b>${g(k).read?`<small class="bm-at">at ${g(k).read}</small>`:k=="health"?`<small class="bm-at two">system only</small>`:""}`)).join("")}</div>${bzSheet(m,mg)}
 ${bzWire([{on:g("boss").on}],fu.map(T),"jobs go to")}
 <div class="bm-row two">${fu.map(k=>bzNode(k,g(k),g(k).said,`<span class="bm-top"><b>${g(k).name}</b><strong>${g(k).pct==null?"?":g(k).pct+"<small>%</small>"}</strong></span><span class="bm-bar"><i style="width:${g(k).pct||0}%"></i></span><small>used this week</small>`,"fuel")).join("")}</div>${bzSheet(m,fu)}
 ${bzWire(fu.map(k=>({on:g(k).on})),pc.map(T),"work on","down")}
 <div class="bm-row four pcs">${pc.map(k=>{const o=g(k);return bzNode(k,o,o.said,`${bzIc(o.ic)}<strong>${o.num}</strong><b>${o.name}</b>${bar("CPU",o.c.busy)}${bar("Mem",o.c.memory)}`,"pc")}).join("")}</div>${bzSheet(m,pc)}
 ${bzWire(pc.map(k=>({on:g(k).on})),[T("s-build")],"work flows","up")}
 <div class="bm-pipe">${st.map(k=>bzNode(k,g(k),g(k).said,`<strong>${g(k).num}</strong><b>${g(k).name}</b>`,"step")).join("")}</div>
 <div class="bm-back ${rt}"><svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M150 0V12H30V3"/><path class="tip" d="M24 8L30 2L36 8"/></svg><span>${m.ok==null?"No fresh count of today's checks":rt=="none"?"No check results today":`Checks today: <b class="good">${m.ok}</b> passed · <b class="bad">${m.bad}</b> failed, back to fix`}</span></div>${bzSheet(m,st)}
 ${bzWire([{on:g("s-build").on}],[{t:sick[0]?sick[0].t:fine[0]?"good":"none"}],"projects")}
 ${sick.length?`<div class="bm-grid">${sick.map(p=>bzNode(p.id,p,p.said,`${bzRing(p.pct,p.ic,p.t)}<strong>${p.num}</strong><b>${esc(p.name)}</b>${open(p.on)}`,"proj")).join("")}</div>${bzSheet(m,sick.map(p=>p.id))}`:""}
 ${fine.length?`<div class="bm-fine">${fine.map(p=>bzNode(p.id,p,p.said,`<span>${bzIc(p.ic)}<strong>${p.num}</strong></span><b>${esc(p.name)}</b>${open(p.on)}`,"ok")).join("")}</div>${bzSheet(m,fine.map(p=>p.id))}`:""}
 ${m.P.length?"":`<p class="bm-empty">No project scores to show</p>`}
 ${bzPeople()}
 </div>`;
};

/* ---------- the screen, and its card on Home ---------- */
const businessTop=()=>({wipTxt:"MY PROGRESS · my business",chipCls:bzFileOld()||navigator.onLine===false?"stale":"still",chipTxt:!BIZ?"No reading yet":navigator.onLine===false?`Offline · from ${bzClock(BIZ.made_at)}`:bzFileOld()?`Old: ${bzClock(BIZ.made_at)}`:`Live ${bzClock(BIZ.made_at)}`});
function businessCard(){
 if(!BIZ)return"";
 const m=bzModel(),c=m.count;
 return `<div class="bz-home"><button type="button" class="bz-now ${m.old||!m.whole?"none":c.bad?"bad":c.watch?"watch":"good"}" data-go="business"><b>My business</b><small>${m.old?`Old reading · ${bzYou().length||(bzNeedsRead()?0:"?")} for you`:`${c.bad} bad · ${c.watch} watch · ${c.good} good · ${bzYou().length||(bzNeedsRead()?0:"?")} for you`}</small><i aria-hidden="true">›</i></button></div>`;
}
function businessView(){
 return topbar("","","business")+`<div class="cols bz"><section class="full"><h1 class="sr">My business</h1>${BIZ?bzMap():`<p class="bm-empty">${BIZ_ERR?"No reading to show":"Loading"}</p>`}</section></div>`+tabs("business");
}
/* ---------- loading, and redrawing without losing your place ---------- */
/* other screens are not redrawn, but the number on Home in the menu still has to be right */
const bzBadge=()=>{const n=bzYou().length;for(const [sel,tag] of [['.tabs [data-go="home"]',"em"],['.menu [data-go="home"]',"i"]]){const b=document.querySelector(sel);if(!b)continue;const e=b.querySelector(tag);if(!n){if(e)e.remove()}else if(e)e.textContent=n;else b.insertAdjacentHTML("beforeend",`<${tag}>${n}</${tag}>`)}};
const bzRedraw=()=>{
 if(!["#home","#business"].includes(location.hash||"#home")){bzLateBar();return bzBadge()}
 const y=scrollY,el=document.activeElement,can='button,a[href],input,select,summary,[tabindex]',key=e=>[e.tagName,e.dataset.bw||e.dataset.bm||e.dataset.go||"",e.dataset.bw||e.dataset.bm?"":e.className,e.dataset.bw||e.dataset.bm?"":(e.getAttribute("aria-label")||e.textContent.trim())].join("|");
 const held=el&&el!=document.body&&el.dataset?key(el):"",nth=held?[...document.querySelectorAll(can)].filter(e=>key(e)==held).indexOf(el):-1;
 draw();scrollTo(0,y);
 if(held&&!document.contains(el)){const same=[...document.querySelectorAll(can)].filter(e=>key(e)==held),b=same[nth]||same[0];if(b)b.focus({preventScroll:true})}
};
async function bizLoad(){
 if(location.protocol==="file:"){BIZ_ERR=true;return bzRedraw()}
 try{const d=await getJSON("feed/","my_business.json");if(d&&bzMs(d.made_at)!=null){BIZ=d;BIZ_ERR=false}else BIZ_ERR=!BIZ}
 catch(e){BIZ_ERR=!BIZ}
 bzRedraw();
}
document.addEventListener("keydown",e=>{if(e.key=="Escape"&&BIZ_TAP&&location.hash=="#business"){const id=BIZ_TAP;BIZ_TAP="";bzRedraw();const b=[...document.querySelectorAll("[data-bm]")].find(b=>b.dataset.bm==id);if(b)b.focus({preventScroll:true})}});
document.addEventListener("click",e=>{const b=e.target.closest("[data-bm]");if(!b)return;BIZ_TAP=BIZ_TAP==b.dataset.bm?"":b.dataset.bm;bzRedraw();const s=document.querySelector(".bm-sheet");if(s)s.scrollIntoView({block:"nearest"})});
addEventListener("load",()=>{bizLoad();setInterval(bizLoad,5*6e4);setInterval(()=>{if(location.hash=="#business")bzRedraw()},6e4)},{once:true});
