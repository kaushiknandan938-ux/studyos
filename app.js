const cfg = window.STUDYOS_CONFIG || {};
let supabaseClient = null;
let currentUser = null;
let profile = { name: "Student", subjects: ["Biology","Physics","Chemistry"], goal: "Study smarter" };
let tasks = [];
let focusMinutes = 0;
let streak = 0;
let xp = 0;
let timer = { total:1500, left:1500, running:false, id:null, preset:25 };

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function toast(msg){ const r=$("#toast-root"), el=document.createElement("div"); el.className="toast"; el.textContent=msg; r.appendChild(el); setTimeout(()=>el.remove(),2800); }
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
async function init(){
  try{
    if(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("PASTE_")){
      await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
      supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
      const {data}=await supabaseClient.auth.getSession();
      if(data.session) await enterApp(data.session.user);
      supabaseClient.auth.onAuthStateChange(async(_e,session)=>{ if(session) await enterApp(session.user); });
    } else {
      // UI preview mode until keys are supplied.
      $("#auth-note").textContent="Preview mode — add Supabase credentials in config.js for real accounts.";
    }
  }catch(e){ console.warn(e); toast("Supabase connection needs attention."); }
  bind();
}
async function enterApp(user){
  currentUser=user; profile.name=user.user_metadata?.name || user.email?.split("@")[0] || "Student";
  $("#auth-screen").classList.add("hidden"); $("#app-screen").classList.remove("hidden");
  $("#user-name").textContent=profile.name; $("#hero-name").textContent=profile.name.split(" ")[0]; $("#avatar").textContent=profile.name[0].toUpperCase(); $("#top-profile").textContent=profile.name[0].toUpperCase(); $("#user-email").textContent=user.email||"student";
  await loadData(); renderAll();
}
async function loadData(){
  if(!supabaseClient || !currentUser) return;
  try{
    const p=await supabaseClient.from("profiles").select("*").eq("id",currentUser.id).maybeSingle();
    if(p.data){profile={...profile,...p.data}; if(typeof p.data.subjects==="string") profile.subjects=p.data.subjects.split(",").map(x=>x.trim()).filter(Boolean)}
    const t=await supabaseClient.from("tasks").select("*").eq("user_id",currentUser.id).order("created_at",{ascending:false});
    if(!t.error) tasks=t.data||[];
    const f=await supabaseClient.from("focus_sessions").select("*").eq("user_id",currentUser.id);
    if(!f.error) focusMinutes=(f.data||[]).reduce((a,x)=>a+Number(x.minutes||x.duration_minutes||0),0);
  }catch(e){console.warn("data load",e)}
}
function renderAll(){renderStats();renderTasks();renderToday();renderSubjects();renderRecent();}
function renderStats(){
  const done=tasks.filter(t=>t.completed).length,total=tasks.length;
  $("#stat-focus").textContent=focusMinutes>=60?`${Math.floor(focusMinutes/60)}h ${focusMinutes%60}m`:`${focusMinutes}m`;
  $("#stat-tasks").textContent=done; $("#task-total").textContent=`${total} total`; $("#task-progress").style.width=total?`${done/total*100}%`:"0%";
  $("#stat-streak").innerHTML=`${streak} <small>days</small>`; $("#stat-level").textContent=String(Math.floor(xp/500)+1).padStart(2,"0"); $("#stat-xp").textContent=`${xp} XP`; $("#xp-progress").style.width=`${(xp%500)/5}%`;
  $("#streak-dots").innerHTML=Array.from({length:7},(_,i)=>`<i class="${i<streak?"on":""}"></i>`).join("");
}
function renderTasks(){
  const list=$("#task-list"); if(!list)return;
  if(!tasks.length){list.innerHTML=`<div class="empty-state" style="border:1px solid var(--line);border-radius:18px;min-height:220px"><span>✓</span><b>No tasks yet</b><small>Add your first task and start building momentum.</small></div>`;return}
  list.innerHTML=tasks.map(t=>`<div class="task-row ${t.completed?"done":""}" data-id="${esc(t.id)}"><button class="task-check" data-complete="${esc(t.id)}">${t.completed?"✓":""}</button><div class="task-info"><b>${esc(t.title||t.task)}</b><small>${esc(t.subject||"General")}</small></div><span class="task-tag">${esc(t.subject||"Study")}</span></div>`).join("");
  $$("[data-complete]").forEach(b=>b.onclick=()=>toggleTask(b.dataset.complete));
}
function renderToday(){const box=$("#today-list"); if(!box)return; const next=tasks.find(t=>!t.completed); box.innerHTML=next?`<div class="task-row" style="width:100%;border:0;background:transparent;padding:0"><button class="task-check">○</button><div class="task-info"><b>${esc(next.title||next.task)}</b><small>${esc(next.subject||"Study")}</small></div></div>`:`<span>✓</span><b>Nothing scheduled yet</b><small>Add a task and it will appear here.</small>`}
function renderSubjects(){const grid=$("#subject-grid"); if(!grid)return; const subs=profile.subjects?.length?profile.subjects:["Biology","Physics","Chemistry"]; grid.innerHTML=subs.map((s,i)=>{const pct=Math.min(100,Math.round(tasks.filter(t=>(t.subject||"").toLowerCase()==s.toLowerCase()&&t.completed).length*12));return `<article class="subject-card"><h3>${esc(s)}</h3><p>Progress from completed study work</p><div class="subject-bar"><i style="width:${pct}%"></i></div><div class="subject-foot"><span>${pct}% activity</span><span>${tasks.filter(t=>(t.subject||"").toLowerCase()==s.toLowerCase()).length} tasks</span></div></article>`}).join("")}
function renderRecent(){const r=$("#recent-chat"); if(!r)return; const history=JSON.parse(localStorage.getItem("studyos_recent")||"[]"); r.innerHTML=history.length?history.slice(0,5).map(x=>`<div>${esc(x)}</div>`).join(""):`<span class="muted">Your questions will appear here.</span>`}
async function toggleTask(id){const t=tasks.find(x=>String(x.id)===String(id));if(!t)return;t.completed=!t.completed;xp+=t.completed?25:-25;if(supabaseClient){try{await supabaseClient.from("tasks").update({completed:t.completed}).eq("id",id).eq("user_id",currentUser.id)}catch(e){}}renderAll();toast(t.completed?"Task completed · +25 XP":"Task reopened");}
async function addTask(title,subject){const row={title,subject,completed:false,user_id:currentUser?.id};if(supabaseClient){const {data,error}=await supabaseClient.from("tasks").insert(row).select().single();if(!error&&data)tasks.unshift(data);else tasks.unshift({...row,id:crypto.randomUUID()})}else tasks.unshift({...row,id:crypto.randomUUID()});renderAll();toast("Task added");}
function navigate(page){$$(".nav-item").forEach(n=>n.classList.toggle("active",n.dataset.page===page));$$(".page").forEach(p=>p.classList.toggle("active",p.id===`page-${page}`));window.scrollTo({top:0,behavior:"smooth"})}
function addMessage(text,type="ai"){const chat=$("#chat");const div=document.createElement("div");div.className=`message ${type==="user"?"user":""}`;div.innerHTML=`<div class="message-badge">${type==="user"?"You":"✦"}</div><div class="bubble">${esc(text)}</div>`;chat.appendChild(div);chat.scrollTop=chat.scrollHeight}
async function askAI(text){
  if(!text.trim())return; addMessage(text,"user"); $("#prompt").value="";
  const loading=document.createElement("div");loading.className="message";loading.innerHTML=`<div class="message-badge">✦</div><div class="bubble">Thinking…</div>`;$("#chat").appendChild(loading);
  try{
    const res=await fetch("/api/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:text,user_id:currentUser?.id,profile})});
    const data=await res.json();loading.remove(); if(!res.ok) throw new Error(data.error||"AI request failed"); addMessage(data.answer||"I couldn't answer that yet.");
    const h=JSON.parse(localStorage.getItem("studyos_recent")||"[]");h.unshift(text);localStorage.setItem("studyos_recent",JSON.stringify(h.slice(0,8)));renderRecent();
  }catch(e){loading.remove();addMessage("I’m ready, but the AI backend is not connected yet. Deploy the /api/ask endpoint and add your OpenAI key in Vercel.");console.warn(e)}
}
function setupTimer(){
  const circumference=2*Math.PI*96;$("#timer-progress").style.strokeDasharray=circumference;
  const update=()=>{const m=Math.floor(timer.left/60),s=timer.left%60;$("#timer").textContent=`${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;$("#timer-progress").style.strokeDashoffset=circumference-(timer.left/timer.total)*circumference};
  update();
  $("#timer-btn").onclick=async()=>{if(timer.running){timer.running=false;clearInterval(timer.id);$("#timer-btn").textContent="Resume session";return}timer.running=true;$("#timer-btn").textContent="Pause session";timer.id=setInterval(async()=>{timer.left--;update();if(timer.left<=0){clearInterval(timer.id);timer.running=false;$("#timer-btn").textContent="Start session";focusMinutes+=timer.preset;xp+=50;if(supabaseClient){try{await supabaseClient.from("focus_sessions").insert({user_id:currentUser.id,minutes:timer.preset,duration_minutes:timer.preset})}catch(e){}}renderStats();toast("Session complete · +50 XP")}},1000)};
  $("#reset-timer").onclick=()=>{timer.running=false;clearInterval(timer.id);timer.left=timer.total;$("#timer-btn").textContent="Start session";update()};
  $$(".focus-preset").forEach(b=>b.onclick=()=>{$$(".focus-preset").forEach(x=>x.classList.remove("active"));b.classList.add("active");timer.preset=Number(b.dataset.min);timer.total=timer.preset*60;timer.left=timer.total;timer.running=false;clearInterval(timer.id);$("#timer-btn").textContent="Start session";update()});
}
function bind(){
  $("#auth-switch").onclick=()=>{const signup=$("#name-wrap").classList.toggle("hidden");$("#auth-title").textContent=signup?"Create your STUDYOS account":"Sign in to STUDYOS";$("#auth-eyebrow").textContent=signup?"GET STARTED":"WELCOME BACK";$("#auth-submit").textContent=signup?"Create account":"Continue";$("#auth-switch").textContent=signup?"Already have an account? Sign in":"New here? Create your account"};
  $("#auth-form").onsubmit=async e=>{e.preventDefault();const email=$("#auth-email").value.trim(),password=$("#auth-password").value,name=$("#auth-name").value.trim(),signup=!$("#name-wrap").classList.contains("hidden");if(!supabaseClient){toast("Add your Supabase publishable key first.");return}try{const result=signup?await supabaseClient.auth.signUp({email,password,options:{data:{name}}}):await supabaseClient.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(signup&&!result.data.session)toast("Check your email to confirm your account.");}catch(err){toast(err.message||"Authentication failed")}};
  $$(".nav-item").forEach(b=>b.onclick=()=>navigate(b.dataset.page)); $$("[data-go]").forEach(b=>b.onclick=()=>navigate(b.dataset.go));
  $("#top-ai").onclick=()=>navigate("ai");$("#top-profile").onclick=()=>toast("Profile settings coming next.");
  $$("#profile-btn").forEach(b=>b.onclick=()=>toast("Profile settings coming next."));
  $$("#add-task-btn,#plus-btn").forEach(b=>b?.addEventListener("click",()=>$("#task-modal").classList.remove("hidden")));
  $("#task-close").onclick=()=>$("#task-modal").classList.add("hidden");
  $("#task-form").onsubmit=e=>{e.preventDefault();addTask($("#task-title").value.trim(),$("#task-subject").value);$("#task-title").value="";$("#task-modal").classList.add("hidden")};
  $$(".suggestions button").forEach(b=>b.onclick=()=>{navigate("ai");$("#prompt").value=b.dataset.prompt;$("#prompt").focus()});
  $("#send-btn").onclick=()=>askAI($("#prompt").value);$("#prompt").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();askAI($("#prompt").value)}});
  $("#attach-btn").onclick=()=>$("#image-input").click();$("#image-input").onchange=()=>toast("Image selected — send it with your question.");
  setupTimer();
}
init();