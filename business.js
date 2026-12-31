/* "My business" screen. Reads ONE file, feed/my_business.json, and shows it. Loaded before the page's own
 * script, whose helpers (esc, topbar, tabs, getJSON, sydDay, draw) are only used once that has run.
 * Honesty rules: nothing moves by itself, and any reading over an hour old says "Not heard from since ...". */
let BIZ=null,BIZ_ERR=false;
const BIZ_OPEN={},BIZ_ALL={};
const bzList=v=>Array.isArray(v)?v.filter(x=>x&&typeof x=="object"):[];
const bzMs=v=>{const t=Date.parse(v||"");return Number.isFinite(t)?t:null};
const bzNum=v=>typeof v=="number"&&Number.isFinite(v)?v:null;
const bzLimit=()=>(bzNum(BIZ&&BIZ.stale_minutes)||60)*6e4;
const bzOld=v=>{const t=bzMs(v);return t==null||Date.now()-t>bzLimit()};
const bzFileOld=()=>!BIZ||bzOld(BIZ.made_at);
const bzClock=v=>{
 const t=bzMs(v);if(t==null)return"no time recorded";
 const f=o=>new Intl.DateTimeFormat("en-AU",{timeZone:SYD_TZ,...o}).format(new Date(t));
 const time=f({hour:"numeric",minute:"2-digit"}).toLowerCase();
 return sydDay(t)==sydDay(Date.now())?time:f({day:"numeric",month:"short"})+", "+time;
};
const bzSpan=v=>{
 const t=bzMs(v);if(t==null)return"";
 const m=Math.max(0,Math.floor((Date.now()-t)/6e4)),h=Math.floor(m/60);
 return m<1?"under a minute":m<60?`${m} min`:h<48?`${h} h${m%60?` ${m%60} min`:""}`:`${Math.floor(h/24)} days`;
};
const bzPlural=(n,one,many)=>`${n} ${n==1?one:many}`;
/* ---------- states: always a word and a shape, never colour alone ---------- */
const BZ_STATE={working:["Working","●"],waiting:["Waiting","◷"],stuck:["Stuck","▲"],quiet:["Not heard from","○"]};
const bzState=(x,isTurn)=>{
 const s=BZ_STATE[x.state]?x.state:"quiet";
 if(bzFileOld())return"quiet";
 if(s=="stuck"||s=="quiet"||(s=="waiting"&&isTurn))return s;
 return bzOld(x.heard_at)?"quiet":s;
};
const bzPill=(s,quiet="")=>`<span class="bz-pill ${s}"><i aria-hidden="true">${BZ_STATE[s][1]}</i>${s=="quiet"&&quiet&&!bzFileOld()?quiet:BZ_STATE[s][0]}</span>`;
const bzHeard=(x,s,who="")=>x.heard_at?`${s=="quiet"?(who&&!bzFileOld()?who+" quiet since":"Not heard from since"):"Last heard"} ${esc(bzClock(x.heard_at))}`:"No reading yet";
/* ---------- company chart ---------- */
const bzTime=j=>j.since?(bzFileOld()?`Opened ${esc(bzClock(j.since))}`:`On it for ${esc(bzSpan(j.since))}`):"Start time not recorded";
const bzChecked=j=>j.kind=="check"?"this job is the check":`checked by ${esc(j.checked_by)}`;
const bzOn=j=>`${esc(j.by||"AI worker")}, ${esc(String(j.where||"computer not recorded").toLowerCase())}`;
/* a department: the manager on one side, each worker that has a job there on the other */
const bzManager=m=>{
 const proj=m.group=="project",main=m.id=="main",s=bzState(m,proj),jobs=bzList(m.jobs);
 return `<li class="bz-card ${s}${main?" boss":" dept"}"><div class="bz-lead"><div class="bz-hd"><h4>${esc(m.name)}</h4>${bzPill(s,!main&&jobs.length?"Quiet":"")}</div>
 ${proj?"":`<p>${esc(m.role)}</p>`}${m.note?`<p class="bz-flag">${esc(m.note)}</p>`:""}
 <div class="bz-meta"><span>${bzHeard(m,s,main?"":"Manager")}</span>${main?"<span>Answers to you</span>":""}</div></div>
 ${main?"":`<ul class="bz-jobs">${jobs.length?jobs.map(j=>`<li><small class="bz-by">${bzOn(j)}</small><b>${esc(j.what)}</b><small>${bzTime(j)}${j.long?" (<em>open over 3 hours</em>)":""}, ${bzChecked(j)}</small></li>`).join(""):`<li class="bz-nobody${m.note?" said":""}">No worker on it right now.</li>`}</ul>`}</li>`;
};
/* The jobs are written out once, under their department. Here each worker only gets a count and the names. */
const bzTags=jobs=>{
 const n={};jobs.forEach(j=>{const k=String(j.for||"Other work").replace(/^(the|a) /,"");n[k]=(n[k]||0)+1});
 return Object.entries(n).map(([k,c])=>esc(k.charAt(0).toUpperCase()+k.slice(1))+(c>1?` (${c})`:"")).join(", ");
};
const bzWorker=w=>{
 const s=bzState(w),jobs=bzList(w.jobs),p=bzNum(w.problems)||0;
 return `<li class="bz-roll"><div class="bz-hd"><h5>${esc(w.name)}</h5>${bzPill(s)}</div>
 <small>${jobs.length?`<b>${bzPlural(jobs.length,"job","jobs")}:</b> ${bzTags(jobs)}`:s=="waiting"?"No job, ready for the next one":"No job right now"}</small>
 <small>${bzHeard(w,s)}${p?`. <em>${bzPlural(p,"problem","problems")} reported</em>`:""}</small></li>`;
};
const bzComputer=c=>{
 const old=bzFileOld()||bzOld(c.heard_at),busy=bzNum(c.busy),mem=bzNum(c.memory);
 return `<li class="bz-card"><h4>${esc(c.name)}</h4><small>${old?`Not heard from since ${esc(bzClock(c.heard_at))}`:`${c.too_busy?"<em>Too busy: </em>":""}${busy==null?"Not measured":`${busy}% busy`}${mem==null?"":`, memory ${mem}% full`} at ${esc(bzClock(c.heard_at))}`}</small>
 <ul>${bzList(BIZ.workers).filter(w=>w.computer==c.id).map(bzWorker).join("")}</ul></li>`;
};
const bzFold=(key,open,head,body,cls="")=>`<details class="bz-fold ${cls}" data-bz-fold="${key}"${(key in BIZ_OPEN?BIZ_OPEN[key]:open)?" open":""}><summary>${head}<i class="bz-chev" aria-hidden="true"></i></summary>${body}</details>`;
const bzChart=()=>{
 const M=bzList(BIZ.managers),boss=M.filter(m=>m.id=="main"),idle=m=>m.group=="project"&&m.state=="waiting"&&!bzList(m.jobs).length;
 const on=M.filter(m=>m.id!="main"&&!idle(m)),off=M.filter(idle);
 const W=bzList(BIZ.workers),pcs=`<ul class="bz-list pcs">${bzList(BIZ.computers).map(bzComputer).join("")}</ul>`;
 return `<div class="bz-you"><b>You</b><small>The boss. You make the final call.</small></div>
 <ul class="bz-tier bz-boss">${boss.map(bzManager).join("")}</ul>
 <ul class="bz-list depts">${on.map(bzManager).join("")}</ul>
 ${off.length?bzFold("turn",false,`<span><b>${bzPlural(off.length,"more project manager is","more project managers are")} waiting their turn</b><small>No worker on these right now. Tap to see each one</small></span>`,`<ul class="bz-turn">${off.map(m=>`<li><b>${esc(m.name)}</b>${bzPill(bzState(m,true))}<small>${m.heard_at?`${bzOld(m.heard_at)?"Not heard from since":"Last heard"} ${esc(bzClock(m.heard_at))}`:"No reading yet"}</small></li>`).join("")}</ul>`):""}
 <div id="bz-workers">${MQ_WIDE.matches?`<h4 class="bz-tname">The workers, by computer</h4>${pcs}`:bzFold("pcs",false,`<span><b>The workers, by computer</b><small>${W.filter(w=>bzState(w)=="working").length} of ${W.length} working. Tap to see each one</small></span>`,pcs)}</div>
 <p class="bz-foot">This page is public, so the two AIs go by their usual job: one mostly builds, the other mostly checks. They can swap, but nobody checks their own work.</p>`;
};
/* ---------- the row of big numbers: each is a plain count of what is on this screen ---------- */
const bzBig=()=>{
 const W=bzList(BIZ.workers),F=id=>bzList((bzList(BIZ.flow).find(f=>f.id==id)||{}).items).length,S=bzList(BIZ.scores).filter(s=>s.live===true).concat(bzList((bzList(BIZ.scores).find(s=>s.id=="socials")||{}).parts));
 const n=[["bz-need",bzList(BIZ.needs_you).length,"waiting on you",bzList(BIZ.needs_you).length?"hot":""],["bz-workers",`${W.filter(w=>bzState(w)=="working").length}<small> of ${W.length}</small>`,"workers working",""],["bz-flow",F("building")+F("checking"),F("building")+F("checking")==1?"active job":"active jobs",""],["bz-scores",`${S.filter(s=>s.verdict=="pass").length}<small> of ${S.length}</small>`,"live checks passed",""]];
 return `<nav class="bz-big" aria-label="Big numbers. Tap one to go to it">${n.map(x=>`<button type="button" class="${x[3]}" data-sc="${x[0]}"><b>${x[1]}</b><span>${x[2]}</span></button>`).join("")}</nav>`;
};
/* ---------- scores ---------- */
const BZ_VERDICT={pass:["Passed","pass"],fail:["Did not pass","fail"],none:["Not scored yet","none"],private:["Kept private","none"]};
const bzChange=s=>{const c=bzNum(s.change);return !s.checked_at?"":c==null?"first score":c==0?"no change":`${c>0?"▲ up":"▼ down"} ${Math.abs(c)}`};
const bzMark=()=>bzNum(BIZ.pass_mark)||85;
const bzFlags=s=>`${s.verdict=="fail"&&bzNum(s.score)>=bzMark()?`<p class="bz-flag">Over the line, but a serious fault means it did not pass.</p>`:""}${s.changed_since?`<p class="bz-flag">Changed since this check, so it needs another.</p>`:""}`;
const bzFacts=s=>{const w=(BZ_VERDICT[s.verdict]||BZ_VERDICT.none)[0];return `<div class="bz-meta"><span class="bz-word">${w}</span>${s.checked_at?`<span>Checked ${esc(bzClock(s.checked_at))}</span><span>${bzChange(s)}</span>`:""}</div>`};
const bzBar=(v,mark)=>v==null?"":`<div class="bz-bar" role="img" aria-label="${v} out of 100. The pass line is ${mark}."><i style="width:${Math.max(0,Math.min(100,v))}%"></i><u style="left:${mark}%"></u></div>`;
/* one line of the score table. A part (one channel, one brain) is the same line, set in a little */
const bzScore=(s,part)=>{
 const v=bzNum(s.score),t=part===true?"h5":"h4";
 return `<li class="bz-score ${(BZ_VERDICT[s.verdict]||BZ_VERDICT.none)[1]}${part===true?" part":""}"><${t}>${esc(s.name)}</${t}><span class="bz-num">${v==null?"–":`${v}<small>/100</small>`}</span>
 <div class="bz-mid">${bzBar(v,bzMark())}${bzFlags(s)}${s.note?`<p>${esc(s.note)}</p>`:""}</div>${bzFacts(s)}</li>${bzList(s.parts).map(p=>bzScore(p,true)).join("")}`;
};
const bzScores=()=>{
 const all=bzList(BIZ.scores),cut=all.findIndex(s=>s.id=="studio-hull")+1||7,main=all.slice(0,cut),rest=all.slice(cut),bad=rest.filter(s=>s.verdict!="pass");
 return `<ul class="bz-scores">${main.map(s=>bzScore(s)).join("")}</ul>${rest.length?bzFold("rest",MQ_WIDE.matches,`<span><b>The other ${rest.length} projects</b><small>${rest.length-bad.length} passed${bad.length?`. Not passed: ${esc(bad.map(s=>`${s.name}${bzNum(s.score)==null?"":` ${s.score}`}`).join(", "))}`:""}</small></span>`,`<ul class="bz-scores rest">${rest.map(s=>bzScore(s)).join("")}</ul>`):""}`;
};
/* ---------- today's flow ---------- */
const bzItem=(it,f)=>`<li><b>${esc(it.what)}</b><small>${it.for?`${esc(it.for.charAt(0).toUpperCase()+it.for.slice(1))}`:""}${it.by?` · ${esc(it.by)}`:""}</small>${it.since?`<small>${bzTime(it)}, ${bzChecked(it)}</small>`:""}${it.result?`<small><em class="${/not pass/.test(it.result)?"bad":/Part/.test(it.result)?"mid":""}">${esc(it.result)}</em>, ${esc(bzClock(it.at))}</small>`:it.at?`<small>${f=="waiting"?"Last checked":"Checked"} ${esc(bzClock(it.at))}</small>`:""}</li>`;
const bzFlow=()=>`<div class="bz-flow">${bzList(BIZ.flow).map(f=>{
 const L=bzList(f.items),all=BIZ_ALL[f.id],show=all?L:L.slice(0,6);
 return bzFold("flow-"+f.id,false,`<span class="bz-count"><b>${L.length}</b><span>${esc(f.name)}</span></span>`,
  L.length?`<ul class="bz-items">${show.map(i=>bzItem(i,f.id)).join("")}</ul>${L.length>6?`<button type="button" class="bz-more" data-bz-all="${esc(f.id)}">${all?"Show fewer":`Show all ${L.length}`}</button>`:""}`:`<p class="bz-none">Nothing here right now.</p>`,"bz-step");
}).join("")}</div>`;
/* ---------- the screen, and its card on Home ---------- */
const bzHead=()=>{
 if(!BIZ)return{tone:"watch",title:BIZ_ERR?"No reading to show":"Getting the latest reading",detail:BIZ_ERR?"The business file could not be opened. Nothing here is being guessed.":"One moment."};
 const h=BIZ.headline&&typeof BIZ.headline=="object"?BIZ.headline:{};
 if(bzFileOld())return{tone:"quiet",title:`Not heard from since ${bzClock(BIZ.made_at)}`,detail:"This is the last reading. It may have changed since, so treat nothing below as live."};
 return{tone:["good","watch","bad"].includes(h.tone)?h.tone:"watch",title:h.title||"",detail:h.detail||""};
};
const bzUpdated=()=>BIZ?`Last updated ${esc(bzClock(BIZ.made_at))} Sydney time, ${esc(bzSpan(BIZ.made_at))} ago${navigator.onLine===false?". You are offline, so this is your saved copy":""}`:"";
/* The app's own header talks about the project cards. On this screen it must talk about this reading instead. */
const businessTop=()=>({wipTxt:"MY PROGRESS · my business",chipCls:bzFileOld()?"stale":"still",chipTxt:!BIZ?"No reading yet":bzFileOld()?"Not live":`Updated ${bzClock(BIZ.made_at)}`});
function businessCard(){
 const h=bzHead();
 return `<div class="bz-home"><button type="button" class="bz-now ${h.tone}" data-go="business"><span class="bz-eye">My business</span><b>${esc(h.title)}</b><small>${BIZ&&!bzFileOld()?`${bzPlural(bzList(BIZ.needs_you).length,"thing needs","things need")} you · updated ${esc(bzSpan(BIZ.made_at))} ago`:"Tap to open"}</small><i aria-hidden="true">›</i></button></div>`;
}
function businessView(){
 const h=bzHead(),need=BIZ?bzList(BIZ.needs_you):[],miss=BIZ?bzNum(BIZ.records_missing)||0:0;
 const top=topbar("","","business")+`<div class="cols bz"><section class="full"><h1 class="bz-h1">My business</h1>
 <div class="bz-now ${h.tone}"><b>${esc(h.title)}</b><p>${esc(h.detail)}</p><small>${bzUpdated()}</small>${miss?`<small>${bzPlural(miss,"record","records")} could not be read this time, so something may be missing.</small>`:""}</div>`;
 if(!BIZ)return top+`</section></div>`+tabs("business");
 return top+`${bzBig()}</section>
 <section class="full"><div class="sec" id="bz-need"><h3>Needs you</h3></div>
 ${need.length?`<ul class="bz-needs">${need.map(n=>`<li><b>${esc(n.title)}</b><p>${esc(n.why)}</p>${n.say?`<span class="act-cmd sel">Type: ${esc(n.say)}</span>`:""}</li>`).join("")}</ul><p class="bz-foot">Answer in your chat with the Main Coordinator.</p>`:`<div class="empty-ok">Nothing is waiting on you right now.</div>`}</section>
 <section class="full"><div class="sec" id="bz-chart"><h3>Who is on what</h3></div>${bzChart()}</section>
 <section class="full"><div class="sec" id="bz-scores"><h3>Scores out of 100</h3></div><p class="bz-foot lead">The line on each bar is the pass mark, ${bzNum(BIZ.pass_mark)||85}. Scores come from separate checks and are never averaged or guessed.</p>${bzScores()}</section>
 <section class="full"><div class="sec" id="bz-flow"><h3>Today's flow</h3></div><p class="bz-foot lead">Tap a number to see what is in it.</p>${bzFlow()}</section></div>`+tabs("business");
}
/* ---------- loading, and redrawing without losing your place ---------- */
const bzShowing=()=>["#home","#business"].includes(location.hash||"#home");
const bzRedraw=()=>{
 if(!bzShowing())return;
 const y=scrollY,f=document.activeElement,all=()=>[...document.querySelectorAll("#app button,#app summary,#app a")],i=all().indexOf(f);
 draw();
 scrollTo(0,y);
 if(i>=0&&all()[i])all()[i].focus({preventScroll:true});
};
async function bizLoad(){
 if(location.protocol==="file:"){BIZ_ERR=true;return bzRedraw()}
 try{const d=await getJSON("feed/","my_business.json");if(d&&bzMs(d.made_at)!=null){BIZ=d;BIZ_ERR=false}else BIZ_ERR=!BIZ}
 catch(e){BIZ_ERR=!BIZ}
 bzRedraw();
}
document.addEventListener("toggle",e=>{const k=e.target.dataset&&e.target.dataset.bzFold;if(k)BIZ_OPEN[k]=e.target.open},true);
/* the "workers working" number also opens the list it jumps to */
document.addEventListener("click",e=>{if(e.target.closest('[data-sc="bz-workers"]')){const d=document.querySelector("#bz-workers details");if(d)d.open=true}
 const b=e.target.closest("[data-bz-all]");if(b){BIZ_ALL[b.dataset.bzAll]=!BIZ_ALL[b.dataset.bzAll];bzRedraw()}});
addEventListener("load",()=>{bizLoad();setInterval(bizLoad,5*6e4);setInterval(()=>{if(location.hash=="#business")bzRedraw()},6e4)},{once:true});
