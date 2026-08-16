const CONFIG = window.STUDYOS_CONFIG || {};
const configured = CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY && !CONFIG.SUPABASE_URL.includes('PASTE_') && !CONFIG.SUPABASE_ANON_KEY.includes('PASTE_');
const sb = configured && window.supabase ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY) : null;
const $ = s => document.querySelector(s);
const app = $('#app');
const authScreen = $('#authScreen');
const appShell = $('#appShell');
const toast = $('#toast');
let authMode='login', currentView='dashboard', currentUser=null, profile=null, tasks=[], sessions=[];
let messages=[{role:'assistant',text:'Hey! I’m your STUDYOS tutor. Ask me anything — I’ll explain it step by step, not just give you the answer.'}];
let selectedImage=null;
let timer=1500,timerRunning=false,timerStartedAt=null;

function escapeHTML(s=''){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toastMsg(t){toast.textContent=t;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),2200)}
function setAuthMessage(t,error=false){const x=$('#authMessage');x.textContent=t;x.className='auth-message '+(error?'error':'success')}
function userName(){return profile?.name || currentUser?.user_metadata?.name || currentUser?.email?.split('@')[0] || 'Student'}
function subjects(){return Array.isArray(profile?.subjects)&&profile.subjects.length?profile.subjects:['Biology','Physics','Chemistry']}

function setAuthMode(mode){
 authMode=mode; document.querySelectorAll('.auth-tab').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
 const signup=mode==='signup'; ['nameField','gradeField','streamField','goalField','subjectsField'].forEach(id=>$('#'+id)?.classList.toggle('hidden',!signup));
 $('#authTitle').textContent=signup?'Create your student account.':'Welcome back.';
 $('#authSubtitle').textContent=signup?'Build your academic command center in minutes.':'Your tasks, progress and AI tutor are waiting.';
 $('#authSubmit').textContent=signup?'Create account →':'Log in →'; $('#forgotBtn').classList.toggle('hidden',signup); setAuthMessage('');
}
document.querySelectorAll('.auth-tab').forEach(b=>b.onclick=()=>setAuthMode(b.dataset.mode));

$('#authForm').addEventListener('submit',async e=>{
 e.preventDefault(); if(!sb){setAuthMessage('Connect Supabase first. Follow README.md.',true);return}
 const email=$('#emailInput').value.trim(),password=$('#passwordInput').value; $('#authSubmit').disabled=true;
 try{
  if(authMode==='signup'){
   const name=$('#nameInput').value.trim(),grade=$('#gradeInput').value,stream=$('#streamInput').value,goal=$('#goalInput').value;
   const subs=$('#subjectsInput').value.split(',').map(x=>x.trim()).filter(Boolean);
   const {data,error}=await sb.auth.signUp({email,password,options:{data:{name,grade,stream,goal,subjects:subs}}}); if(error)throw error;
   if(data.user){if(data.session){await showApp(data.user)}else setAuthMessage('Account created. Check your email to confirm, then log in.')}
  }else{const {data,error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;await showApp(data.user)}
 }catch(err){setAuthMessage(err.message||'Authentication failed.',true)} finally{$('#authSubmit').disabled=false}
});
$('#forgotBtn').onclick=async()=>{if(!sb){setAuthMessage('Connect Supabase first.',true);return}const email=$('#emailInput').value.trim();if(!email){setAuthMessage('Enter your email first.',true);return}const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin});setAuthMessage(error?error.message:'Password reset email sent. Check your inbox.',!!error)};
$('#logoutBtn').onclick=async()=>{if(sb)await sb.auth.signOut();hideApp()};
function hideApp(){appShell.classList.add('hidden');authScreen.classList.remove('hidden');currentUser=null;profile=null;tasks=[];sessions=[];setAuthMode('login')}

async function ensureProfile(user){
 const meta=user.user_metadata||{};
 let {data,error}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle(); if(error)throw error;
 if(!data){
  const row={id:user.id,name:meta.name||user.email?.split('@')[0]||'Student',grade:meta.grade||'Class 11',stream:meta.stream||'General',goal:meta.goal||'School exams',subjects:meta.subjects||['Biology','Physics','Chemistry']};
  const r=await sb.from('profiles').insert(row).select().single();if(r.error)throw r.error;data=r.data;
 }
 return data;
}
async function loadData(){
 const [tr,sr,ar]=await Promise.all([
  sb.from('tasks').select('*').eq('user_id',currentUser.id).order('created_at',{ascending:false}),
  sb.from('study_sessions').select('*').eq('user_id',currentUser.id).order('started_at',{ascending:false}),
  sb.from('ai_messages').select('*').eq('user_id',currentUser.id).order('created_at',{ascending:true}).limit(60)
 ]);
 if(tr.error)throw tr.error;if(sr.error)throw sr.error;
 tasks=tr.data||[];sessions=sr.data||[];
 if(!ar.error && ar.data?.length) messages=ar.data.map(x=>({role:x.role,text:x.content}));
}
async function showApp(user){
 currentUser=user;authScreen.classList.add('hidden');appShell.classList.remove('hidden');
 try{profile=await ensureProfile(user);await loadData();updateIdentity();render('dashboard')}catch(e){console.error(e);toastMsg('Database setup is incomplete. Run setup.sql in Supabase.');render('dashboard')}
}
function updateIdentity(){const n=userName(),letter=n[0]?.toUpperCase()||'S';$('#sideName').textContent=n;$('#sideEmail').textContent=currentUser.email||'';$('#topName').textContent=n;$('#sideAvatar').textContent=letter;$('#topAvatar').textContent=letter}
async function boot(){if(!configured){setAuthMessage('Preview mode: add your Supabase keys to config.js to enable student accounts.');return}const {data}=await sb.auth.getSession();if(data.session)await showApp(data.session.user);sb.auth.onAuthStateChange(async(_e,s)=>{if(s&&!currentUser)await showApp(s.user)})}
boot();

function completed(){return tasks.filter(t=>t.done).length}
function xp(){return completed()*20 + sessions.reduce((a,s)=>a+Math.floor((s.duration_seconds||0)/60),0)}
function level(){return 1+Math.floor(xp()/500)}
function focusMinutes(){return Math.floor(sessions.reduce((a,s)=>a+(s.duration_seconds||0),0)/60)}
function streak(){const dates=new Set(sessions.map(s=>new Date(s.started_at).toISOString().slice(0,10)));let d=new Date();let count=0;while(dates.has(d.toISOString().slice(0,10))){count++;d.setDate(d.getDate()-1)}return count}
function taskHTML(t){return `<div class="task"><button class="check ${t.done?'done':''}" onclick="toggleTask('${t.id}',${!t.done})">${t.done?'✓':''}</button><div class="task-main"><div class="task-title" style="${t.done?'text-decoration:line-through;color:#727b8d':''}">${escapeHTML(t.title)}</div><div class="task-meta">${escapeHTML(t.subject||'General')} · ${escapeHTML(t.time||'25 min')}</div></div><span class="tag">${escapeHTML(t.priority||'Medium')}</span></div>`}
async function toggleTask(id,done){const {error}=await sb.from('tasks').update({done}).eq('id',id).eq('user_id',currentUser.id);if(error){toastMsg(error.message);return}await loadData();toastMsg(done?'+20 XP · Task completed':'Task reopened');render(currentView)}
function subjectMini(n,p){return `<div class="subject"><div class="subject-top"><strong>${escapeHTML(n)}</strong><span class="pct">${p}%</span></div><div class="progress"><i style="width:${p}%"></i></div></div>`}

function render(v){currentView=v;$('#viewName').textContent=v==='doubts'?'AI Doubt Solver':v[0].toUpperCase()+v.slice(1);document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===v));({dashboard,doubts,subjects:subjectsPage,tasks:tasksPage,calendar,focus:focusPage,progress,achievements}[v]||dashboard)();$('#sidebar').classList.remove('open')}
function layout(title,body){$('#viewName').textContent=title;app.innerHTML=body}

function dashboard(){const done=completed(),total=tasks.length,p=total?Math.round(done/total*100):0;layout('Dashboard',`<div class="hero"><div><div class="eyebrow">YOUR ACADEMIC COMMAND CENTER</div><h1>Good morning 👋</h1><p>${escapeHTML(profile?.goal||'Your study journey')} · ${escapeHTML(profile?.grade||'Student')}</p></div><div class="hero-actions"><button class="btn primary" onclick="render('doubts')">✦ Ask AI a doubt</button><button class="btn" onclick="openAddTask()">+ Add task</button></div></div><div class="grid stats"><div class="card stat"><div class="label">TODAY'S PROGRESS</div><div class="num">${p}%</div><div class="delta">${done} of ${total} tasks done</div></div><div class="card stat"><div class="label">FOCUS TIME</div><div class="num">${focusMinutes()}m</div><div class="delta">Saved to your account</div></div><div class="card stat"><div class="label">STREAK</div><div class="num">🔥 ${streak()} days</div><div class="delta">Based on real focus sessions</div></div><div class="card stat"><div class="label">LEVEL</div><div class="num">${level()}</div><div class="delta">${xp()} XP</div></div></div><div class="grid dashboard-grid"><div class="card"><div class="card-head"><h3>Today's priorities</h3><button class="link" onclick="render('tasks')">View all →</button></div>${tasks.length?tasks.slice(0,6).map(taskHTML).join(''):'<p class="muted">No tasks yet. Add your first study task.</p>'}</div><div class="card"><div class="card-head"><h3>Subjects</h3><span class="tag">${subjects().length} selected</span></div>${subjects().map((s,i)=>subjectMini(s,0)).join('')}</div></div><div class="grid dashboard-grid" style="margin-top:14px"><div class="card"><div class="card-head"><h3>AI Tutor</h3><span class="tag">Ready</span></div><h2 style="margin:5px 0 7px">Stuck on something?</h2><p class="muted">Ask a doubt and turn it into understanding + practice.</p><button class="btn primary" onclick="render('doubts')">Open AI Tutor →</button></div><div class="card"><div class="card-head"><h3>Your profile</h3></div><p class="muted">${escapeHTML(profile?.grade||'')} · ${escapeHTML(profile?.stream||'')} · ${escapeHTML(profile?.goal||'')}</p></div></div>`)}

function messageHTML(m){
 const cls=m.role==='assistant'?'ai':'user';
 return `<div class="bubble ${cls}">${escapeHTML(m.text||'').replace(/\n/g,'<br>')}</div>`;
}
function doubts(){
 layout('AI Doubt Solver',`<div class="hero"><div><div class="eyebrow">YOUR AI TUTOR</div><h1>Clear the doubt. Understand the concept.</h1><p>Real AI, personalized to ${escapeHTML(profile?.grade||'your level')} and ${escapeHTML(profile?.goal||'your goal')}.</p></div></div><div class="ai-shell"><div class="card chat"><div class="card-head"><h3>✦ AI Tutor <span class="tag">LIVE AI</span></h3><span class="muted">GPT-5.6 Luna</span></div><div class="mode-row"><button class="active" onclick="setTutorMode('school')">School level</button><button onclick="setTutorMode('exam')">Exam level</button><button onclick="setTutorMode('neet')">NEET level</button><button onclick="setTutorMode('deep')">Deep dive</button></div><div class="chat-messages">${messages.map(messageHTML).join('')}</div><div class="quick"><button onclick="quickAsk('Explain this like I am 10')">Explain simply</button><button onclick="quickAsk('Give me an example')">Give example</button><button onclick="quickAsk('Quiz me on this')">Quiz me</button><button onclick="quickAsk('Show the key points')">Key points</button></div><div class="attachment-row"><label class="attach-btn" for="imageInput">📎 Add image</label><input id="imageInput" type="file" accept="image/png,image/jpeg,image/webp" hidden onchange="handleImage(event)"><span id="imageName" class="muted">No image selected</span><button class="clear-attach" onclick="clearImage()" type="button">×</button></div><div class="chat-input"><textarea id="doubtInput" placeholder="Ask your doubt…"></textarea><button class="btn primary" id="askBtn" onclick="sendDoubt()">Ask ✦</button></div></div><div class="card"><div class="card-head"><h3>AI features</h3></div><div class="feature-list"><div class="feature"><b>📸 Image doubts</b><p>Upload textbook questions or handwritten work and ask the tutor to solve them.</p></div><div class="feature"><b>🧠 Teach, don't dump</b><p>Hints → concept → example → practice, instead of a one-line answer.</p></div><div class="feature"><b>🎓 Exam-aware</b><p>Responses adapt to ${escapeHTML(profile?.goal||'your goal')} and ${escapeHTML(profile?.grade||'your level')}.</p></div><div class="feature"><b>💬 Conversation memory</b><p>Your tutor chat is saved to your student account.</p></div></div></div></div>`);
}
let tutorMode='school';
function setTutorMode(mode){tutorMode=mode;render('doubts')}
function handleImage(e){
 const file=e.target.files?.[0]; if(!file)return;
 if(file.size>2.5*1024*1024){toastMsg('Image must be under 2.5 MB');e.target.value='';return}
 selectedImage=file; const n=$('#imageName'); if(n)n.textContent=file.name;
}
function clearImage(){selectedImage=null;const input=$('#imageInput');if(input)input.value='';const n=$('#imageName');if(n)n.textContent='No image selected'}
function fileToDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)})}
async function saveAIMessage(role,content){if(!sb||!currentUser)return;const {error}=await sb.from('ai_messages').insert({user_id:currentUser.id,role,content});if(error)console.warn('Could not save AI message:',error.message)}
function tutorInstructions(){
 const modeText={school:'Explain for the student level, using simple language first.',exam:'Prioritize exam-relevant concepts, common traps, and a concise answer.',neet:'Teach at NEET level with NCERT-aligned biology/chemistry/physics framing when relevant. Never invent NCERT wording.',deep:'Give a deeper conceptual explanation, including why the result is true.'}[tutorMode]||'Explain clearly.';
 return `You are STUDYOS, a patient academic tutor for a student. ${modeText}
Student profile: ${profile?.grade||'unknown grade'}, stream ${profile?.stream||'unknown'}, goal ${profile?.goal||'general'}, subjects ${(profile?.subjects||[]).join(', ')||'not specified'}.
Teaching rules:
- Answer the student's actual question first.
- Explain reasoning step by step, but do not reveal private chain-of-thought.
- Use short sections, examples, formulas when useful, and a final takeaway.
- If the student seems confused, simplify and use an analogy.
- For calculations, show the necessary working.
- If a question is ambiguous, ask one concise clarifying question.
- Never pretend to have seen an image if none was provided.
- For medical/science topics, be educational and encourage a teacher or professional for high-stakes decisions.
- When useful, finish with one practice question rather than automatically giving a long quiz.`;
}
async function sendDoubt(){
 const input=$('#doubtInput'),q=input?.value.trim();
 if(!q && !selectedImage)return;
 if(!sb||!currentUser){toastMsg('Please log in first');return}
 const btn=$('#askBtn');if(btn){btn.disabled=true;btn.textContent='Thinking…'}
 const userText=q || 'Please solve this question from the attached image.';
 messages.push({role:'user',text:userText}); render('doubts');
 const thinking={role:'assistant',text:'Thinking…'}; messages.push(thinking); render('doubts');
 try{
   const {data:{session}}=await sb.auth.getSession();
   if(!session)throw new Error('Your session expired. Please log in again.');
   let imageData=null;if(selectedImage)imageData=await fileToDataURL(selectedImage);
   const history=messages.filter(m=>m!==thinking).slice(-20).map(m=>({role:m.role==='assistant'?'assistant':'user',content:m.text}));
   const response=await fetch('/api/ask',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${session.access_token}`},body:JSON.stringify({message:userText,history,instructions:tutorInstructions(),image:imageData})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'AI request failed');
   const answer=data.answer||'I could not generate an answer.';
   messages=messages.filter(m=>m!==thinking);messages.push({role:'assistant',text:answer});
   await saveAIMessage('user',userText);await saveAIMessage('assistant',answer);selectedImage=null;render('doubts');
 }catch(err){messages=messages.filter(m=>m!==thinking);messages.push({role:'assistant',text:`I couldn't reach the AI right now.\n\n${err.message}`});render('doubts');
 }finally{const b=$('#askBtn');if(b){b.disabled=false;b.textContent='Ask ✦'}}
}
function quickAsk(x){const input=$('#doubtInput');if(input){input.value=x;input.focus()}}
function subjectsPage(){layout('Subjects',`<div class="page-title"><div class="eyebrow">KNOWLEDGE</div><h1>Your subjects</h1><p>${escapeHTML(profile?.grade||'')} · ${escapeHTML(profile?.stream||'')} · ${escapeHTML(profile?.goal||'')}</p></div><div class="grid subject-grid">${subjects().map(s=>`<div class="card big-subject"><h3>${escapeHTML(s)}</h3><span class="muted">No mastery data yet</span><div class="score">0%</div><div class="progress"><i style="width:0%"></i></div><div class="task-meta" style="margin-top:12px">Complete quizzes and study sessions to build mastery.</div></div>`).join('')}</div>`)}
function tasksPage(){layout('Tasks',`<div class="page-title"><div class="eyebrow">EXECUTION</div><h1>Tasks</h1><p>These tasks belong to your account and are stored in Supabase.</p></div><div class="grid dashboard-grid"><div class="card"><div class="card-head"><h3>Your tasks</h3><button class="btn primary" onclick="openAddTask()">+ Add task</button></div><div class="task-list">${tasks.length?tasks.map(taskHTML).join(''):'<p class="muted">No tasks yet.</p>'}</div></div><div class="card"><div class="card-head"><h3>Smart planning</h3></div><div class="feature-list"><div class="feature"><b>Real data</b><p>Tasks are linked to your logged-in account.</p></div><div class="feature"><b>AI recovery plan</b><p>Coming next: automatically rebalance missed work.</p></div></div></div></div>`)}
function calendar(){layout('Calendar',`<div class="page-title"><div class="eyebrow">SCHEDULE</div><h1>Your study calendar</h1><p>Real events will be added when we build the planner.</p></div><div class="card"><h3>Coming next</h3><p class="muted">AI-generated study blocks, deadlines and exam countdowns will appear here.</p></div>`)}
function focusPage(){layout('Focus Mode',`<div class="page-title" style="text-align:center"><div class="eyebrow">DEEP WORK</div><h1>One task. No distractions.</h1><p>Start a session and its duration will be saved to your account.</p></div><div class="card timer"><div class="timer-ring"><div class="eyebrow">CURRENT SESSION</div><h1 id="timer">${formatTime(timer)}</h1><p class="muted">25-minute focus session</p><button class="btn primary" onclick="toggleTimer()">${timerRunning?'Pause':'Start focus'}</button> <button class="btn" onclick="resetTimer()">Reset</button></div></div>`)}
function formatTime(s){return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`}
async function toggleTimer(){if(!timerRunning){timerRunning=true;timerStartedAt=new Date();render('focus');return}timerRunning=false;const elapsed=Math.max(0,1500-timer);if(elapsed>=10){const {error}=await sb.from('study_sessions').insert({user_id:currentUser.id,started_at:timerStartedAt?.toISOString()||new Date().toISOString(),duration_seconds:elapsed});if(error)toastMsg(error.message);else{await loadData();toastMsg(`Saved ${Math.floor(elapsed/60)}m focus session`)}}timerStartedAt=null}
function resetTimer(){timer=1500;timerRunning=false;timerStartedAt=null;render('focus')}
setInterval(()=>{if(timerRunning&&timer>0){timer--;const el=$('#timer');if(el)el.textContent=formatTime(timer);if(timer===0)toggleTimer()}},1000)
function progress(){layout('Progress',`<div class="page-title"><div class="eyebrow">INSIGHTS</div><h1>Your progress</h1><p>Only data from your account is shown.</p></div><div class="grid dashboard-grid"><div class="card"><div class="card-head"><h3>Focus time</h3><span class="tag">${focusMinutes()} min total</span></div><p class="muted">Every saved focus session is counted here.</p></div><div class="card"><div class="card-head"><h3>Task completion</h3><span class="tag">${completed()}/${tasks.length}</span></div><div class="progress"><i style="width:${tasks.length?completed()/tasks.length*100:0}%"></i></div></div></div>`)}
function achievements(){layout('Achievements',`<div class="page-title"><div class="eyebrow">MOMENTUM</div><h1>Your achievements</h1><p>Achievements will unlock from real activity.</p></div><div class="grid achievement-grid">${[['🌱','First Task',tasks.length>=1],['✓','First Completion',completed()>=1],['⏱️','First Focus Session',sessions.length>=1],['🔥','3 Day Streak',streak()>=3],['🏆','500 XP',xp()>=500],['🚀','1000 XP',xp()>=1000],['📚','10 Tasks',completed()>=10],['💪','10 Focus Sessions',sessions.length>=10]].map(x=>`<div class="card badge"><div><div class="emoji">${x[0]}</div><h3>${x[1]}</h3><p>${x[2]?'Achievement unlocked':'Locked'}</p></div></div>`).join('')}</div>`)}
function openAddTask(){openModal(`<h2>Add a task</h2><div class="form"><div class="field"><label>Task</label><input id="newTitle" placeholder="What needs to be done?"></div><div class="field"><label>Subject</label><input id="newSubject" placeholder="Biology"></div><div class="field"><label>Estimated time</label><input id="newTime" placeholder="30 min"></div><div class="field"><label>Priority</label><select id="newPriority"><option>Low</option><option selected>Medium</option><option>High</option></select></div><button class="btn primary" onclick="addTask()">Create task</button></div>`)}
async function addTask(){const title=$('#newTitle').value.trim();if(!title)return;const {error}=await sb.from('tasks').insert({user_id:currentUser.id,title,subject:$('#newSubject').value||'General',time:$('#newTime').value||'25 min',priority:$('#newPriority').value,done:false});if(error){toastMsg(error.message);return}closeModal();await loadData();toastMsg('Task created');render('tasks')}
function openModal(x){$('#modalContent').innerHTML=x;$('#modal').classList.add('show')}function closeModal(){$('#modal').classList.remove('show')}
document.querySelectorAll('.nav-item').forEach(b=>b.onclick=()=>render(b.dataset.view));$('#openSidebar').onclick=()=>$('#sidebar').classList.add('open');$('#closeSidebar').onclick=()=>$('#sidebar').classList.remove('open');$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()};
