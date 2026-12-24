'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state={user:null,version:'',projects:[],status:null};
async function api(path,opts={}){
 const r=await fetch(path,{headers:{'Content-Type':'application/json'},...opts,body:opts.body?JSON.stringify(opts.body):undefined});
 let d={};try{d=await r.json();}catch{}
 if(!r.ok)throw new Error(d.error||('HTTP '+r.status));
 return d;
}
function toast(msg,err=false){const t=document.createElement('div');t.className='toast'+(err?' err':'');t.textContent=msg;$('#toasts').appendChild(t);setTimeout(()=>t.remove(),4200);}
function confirmDlg(title,body){return new Promise(res=>{
 $('#modal-root').innerHTML=`<div class="modal-bg"><div class="modal"><h3 style="margin-top:0">${esc(title)}</h3><p class="muted">${esc(body)}</p>
 <div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" id="cf-no">Cancel</button><button class="btn danger" id="cf-yes">Yes, do it</button></div></div></div>`;
 $('#cf-no').onclick=()=>{$('#modal-root').innerHTML='';res(false);};
 $('#cf-yes').onclick=()=>{$('#modal-root').innerHTML='';res(true);};
});}
function promptDlg(title,label,val=''){return new Promise(res=>{
 $('#modal-root').innerHTML=`<div class="modal-bg"><div class="modal"><h3 style="margin-top:0">${esc(title)}</h3>
 <label class="lbl">${esc(label)}</label><input class="input" id="pr-in" value="${esc(val)}">
 <div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" id="pr-no">Cancel</button><button class="btn primary" id="pr-yes">OK</button></div></div></div>`;
 const inp=$('#pr-in');inp.focus();inp.select();
 inp.onkeydown=e=>{if(e.key==='Enter')$('#pr-yes').click();};
 $('#pr-no').onclick=()=>{$('#modal-root').innerHTML='';res(null);};
 $('#pr-yes').onclick=()=>{$('#modal-root').innerHTML='';res(inp.value.trim());};
});}
function fmtBytes(n){if(!n)return'0 B';const u=['B','KB','MB','GB'];let i=0;while(n>=1024&&i<3){n/=1024;i++;}return n.toFixed(i?1:0)+' '+u[i];}
function statusBadge(p){
 if(p.type==='static')return'<span class="dot static"></span> <span class="badge">static · live</span>';
 if(p.running)return'<span class="dot on"></span> <span class="badge green">running</span>';
 return'<span class="dot"></span> <span class="badge gray">'+esc(p.status)+'</span>';
}
function shell(title,active,inner){
 $('#app').innerHTML=`<div class="layout">
 <aside class="sidebar">
  <div class="logo"><div class="logo-badge">C</div><div><b>Commandor</b><small>Host panel</small></div></div>
  <nav class="nav">
   <a href="#/" class="${active==='dash'?'active':''}">▦ <span>Dashboard</span></a>
   <a href="#/projects" class="${active==='projects'?'active':''}">▤ <span>Projects</span></a>
   <a href="#/new" class="${active==='new'?'active':''}">＋ <span>New project</span></a>
   <a href="#/domains" class="${active==='domains'?'active':''}">◎ <span>Domains</span></a>
   <a href="#/settings" class="${active==='settings'?'active':''}">⚙ <span>Settings / Help</span></a>
  </nav><div class="spacer"></div>
  <div class="sidebar-foot">${esc(state.user||'')}<br>Commandor Host v${esc(state.version)}<br><a href="#" id="logout">Log out</a></div>
 </aside>
 <div class="main"><div class="topbar"><h1>${esc(title)}</h1><a class="btn primary small" href="#/new">+ New project</a></div>
 <div class="content">${inner}</div></div></div>`;
 $('#logout').onclick=async e=>{e.preventDefault();await api('/api/auth/logout',{method:'POST'});location.hash='#/login';route();};
}
async function loadProjects(){const d=await api('/api/projects');state.projects=d.projects;return d.projects;}
function projCard(p){
 return`<div class="card proj-card">
  <div class="row"><h3 class="grow">${esc(p.name)}</h3><span class="badge gray">${esc(p.type)}</span></div>
  <p class="muted small" style="margin:8px 0">${esc(p.description||'No description')}</p>
  <div>${statusBadge(p)}</div>
  <p class="url" style="margin:10px 0"><a href="${esc(p.url)}" target="_blank">${location.origin}${esc(p.url)}</a>
  ${(p.domains||[]).map(d=>`<br><a href="https://${esc(d)}" target="_blank">https://${esc(d)}</a>`).join('')}</p>
  <div class="row">
   <a class="btn small" href="${esc(p.url)}" target="_blank">Open ↗</a>
   <a class="btn small primary" href="#/editor/${p.id}">Editor</a>
   ${p.type!=='static'?(p.running?`<button class="btn small" onclick="toggleRun('${p.id}','stop')">Stop</button>`:`<button class="btn small" onclick="toggleRun('${p.id}','start')">Start</button>`):''}
   <a class="btn small ghost" href="#/project/${p.id}">Settings</a>
  </div></div>`;
}
window.toggleRun=async(id,action)=>{try{await api(`/api/projects/${id}/${action}`,{method:'POST'});toast(action==='start'?'Started':'Stopped');route();}catch(e){toast(e.message,true);}};

async function viewDashboard(){
 shell('Dashboard','dash','<p class="muted">Loading…</p>');
 const [st]=await Promise.all([api('/api/status'),loadProjects()]);
 state.status=st;
 const recent=[...state.projects].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,6);
 shell('Dashboard','dash',`
 <div class="grid stats">
  <div class="card"><div class="stat-num">${st.projects}</div><div class="stat-label">Projects</div></div>
  <div class="card"><div class="stat-num">${st.running}</div><div class="stat-label">Apps running</div></div>
  <div class="card"><div class="stat-num">${st.domains}</div><div class="stat-label">Custom domains</div></div>
  <div class="card"><div class="stat-num">${fmtBytes(st.diskBytes)}</div><div class="stat-label">Disk used (data)</div></div>
 </div>
 <div class="row" style="margin-bottom:16px"><h2 class="grow" style="margin:0">Recent projects</h2><a class="btn" href="#/projects">All projects</a></div>
 ${recent.length?`<div class="grid projects">${recent.map(projCard).join('')}</div>`:`<div class="card"><h3>No projects yet</h3><p class="muted">Create a static site, a Node app, a Python app — or import from Git / upload a zip.</p><a class="btn primary" href="#/new">+ Create your first project</a></div>`}`);
}
async function viewProjects(){
 shell('Projects','projects','<p class="muted">Loading…</p>');
 await loadProjects();
 shell('Projects','projects',`
 <div class="row" style="margin-bottom:16px">
  <input class="input grow" id="q" placeholder="Search projects…" style="max-width:340px">
  <select class="input" id="ftype" style="width:auto"><option value="">All types</option><option>static</option><option>node</option><option>python</option><option>custom</option></select>
  <select class="input" id="fstatus" style="width:auto"><option value="">All status</option><option value="running">Running</option><option value="stopped">Stopped</option><option value="static">Static</option></select>
 </div><div class="grid projects" id="plist"></div>`);
 const render=()=>{
  const q=$('#q').value.toLowerCase(),t=$('#ftype').value,s=$('#fstatus').value;
  const list=state.projects.filter(p=>(!q||p.name.toLowerCase().includes(q)||p.slug.includes(q))&&(!t||p.type===t)&&(!s||(s==='running'?p.running:s==='static'?p.type==='static':(!p.running&&p.type!=='static'))));
  $('#plist').innerHTML=list.length?list.map(projCard).join(''):'<p class="muted">No projects match.</p>';
 };
 ['q','ftype','fstatus'].forEach(id=>$('#'+id).oninput=render);render();
}
function viewNew(){
 let selType='static',mode='template';
 shell('New project','new',`
 <div class="tabs">
  <button data-mode="template" class="active">From template</button>
  <button data-mode="upload">Upload zip / files</button>
  <button data-mode="git">Import from Git</button>
 </div>
 <div class="card" style="max-width:760px">
  <label class="lbl">Project name</label><input class="input" id="np-name" placeholder="My awesome site">
  <div id="mode-template">
   <label class="lbl">Type</label>
   <div class="type-picker" id="type-picker">
    <div class="type-card sel" data-t="static"><div class="ic">🌐</div><b>Static</b><span>HTML / CSS / JS</span></div>
    <div class="type-card" data-t="node"><div class="ic">⬢</div><b>Node</b><span>server.js</span></div>
    <div class="type-card" data-t="python"><div class="ic">🐍</div><b>Python</b><span>main.py</span></div>
    <div class="type-card" data-t="custom"><div class="ic">⚙</div><b>Custom</b><span>any language / command</span></div>
   </div>
   <label class="lbl">Start command <span class="muted">(node/python/custom — app must listen on $PORT)</span></label>
   <input class="input" id="np-start" placeholder="auto by type">
   <label class="lbl">Install command</label><input class="input" id="np-install" placeholder="auto by type">
  </div>
  <div id="mode-upload" style="display:none">
   <label class="lbl">Zip file or files</label><input class="input" type="file" id="np-files" multiple accept=".zip,.html,.css,.js,.json,.py,.txt,.md,.png,.jpg,.svg">
   <p class="muted small">Zip is unzipped in your browser. Type is guessed: package.json → node, main.py → python, else static. You can change it later in Settings.</p>
  </div>
  <div id="mode-git" style="display:none">
   <label class="lbl">Git repo URL (https)</label><input class="input" id="np-git" placeholder="https://github.com/user/repo">
   <p class="muted small">Cloned with depth 1. Type is guessed from files.</p>
  </div>
  <label class="lbl">Description</label><input class="input" id="np-desc" placeholder="Optional">
  <label class="lbl">Env vars <span class="muted">(one KEY=value per line — static sites only expose PUBLIC_* to visitors)</span></label>
  <textarea class="input" id="np-env" rows="4" placeholder="PUBLIC_NAME=Hello&#10;API_KEY=secret"></textarea>
  <div class="switch-row"><input type="checkbox" id="np-auto"><label for="np-auto">Auto-start on server boot (node/python/custom)</label></div>
  <div style="margin-top:22px"><button class="btn primary" id="np-create">Create project</button></div>
 </div>`);
 document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{
  mode=b.dataset.mode;document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x===b));
  ['template','upload','git'].forEach(m=>$('#mode-'+m).style.display=m===mode?'':'none');
 });
 document.querySelectorAll('.type-card').forEach(c=>c.onclick=()=>{selType=c.dataset.t;document.querySelectorAll('.type-card').forEach(x=>x.classList.toggle('sel',x===c));});
 $('#np-create').onclick=async()=>{
  const name=$('#np-name').value.trim();if(!name)return toast('Give it a name',true);
  const btn=$('#np-create');btn.disabled=true;btn.textContent='Creating…';
  try{
   let project;
   const common={name,description:$('#np-desc').value,envText:$('#np-env').value,autoStart:$('#np-auto').checked};
   if(mode==='git'){
    const d=await api('/api/projects/from-git',{method:'POST',body:{...common,repoUrl:$('#np-git').value.trim()}});project=d.project;
   }else if(mode==='upload'){
    const files=[...$('#np-files').files];if(!files.length)throw new Error('Pick a zip or files first');
    const payload=[];
    for(const f of files){
     if(f.name.toLowerCase().endsWith('.zip')){
      if(!window.JSZip)throw new Error('JSZip CDN failed to load — try again');
      const zip=await JSZip.loadAsync(f);
      for(const [path,entry] of Object.entries(zip.files)){if(entry.dir)continue;const buf=await entry.async('uint8array');payload.push({path,buf});}
     }else payload.push({path:f.name,buf:new Uint8Array(await f.arrayBuffer())});
    }
    // strip common top folder from zips
    const paths=payload.map(p=>p.path);const first=paths[0]?.split('/')[0];
    if(first&&paths.every(p=>p.startsWith(first+'/')))payload.forEach(p=>p.path=p.path.slice(first.length+1));
    const type=payload.some(p=>p.path==='package.json')?'node':payload.some(p=>p.path==='main.py'||p.path==='requirements.txt')?'python':'static';
    const d=await api('/api/projects',{method:'POST',body:{...common,type,template:'blank'}});project=d.project;
    const b64=buf=>{let s='';for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode(...buf.subarray(i,i+0x8000));return btoa(s);};
    await api(`/api/projects/${project.id}/files/upload`,{method:'POST',body:{files:payload.map(p=>({path:p.path,contentBase64:b64(p.buf)}))}});
   }else{
    const body={...common,type:selType};
    if($('#np-start').value.trim())body.startCommand=$('#np-start').value.trim();
    if($('#np-install').value.trim())body.installCommand=$('#np-install').value.trim();
    const d=await api('/api/projects',{method:'POST',body});project=d.project;
   }
   toast('Project created 🎉');location.hash='#/editor/'+project.id;
  }catch(e){toast(e.message,true);btn.disabled=false;btn.textContent='Create project';}
 };
}
async function viewDomains(){
 shell('Domains','domains','<p class="muted">Loading…</p>');
 const [st]=await Promise.all([api('/api/status'),loadProjects()]);
 const rows=state.projects.flatMap(p=>(p.domains||[]).map(d=>({p,d})));
 shell('Domains','domains',`
 <div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">How custom domains work</h3>
 <ol class="muted" style="line-height:1.8">
 <li>Add the domain to a project (below or in project Settings).</li>
 <li>At your DNS provider create: <b>Type</b> <code>CNAME</code> · <b>Name</b> your domain/subdomain · <b>Value</b> <code>${esc(st.serviceHost)}</code></li>
 <li>Also add the domain in <b>Render dashboard → this service → Settings → Custom Domains</b> so SSL/HTTPS works (or ask Muse to do it).</li>
 <li>Wait for DNS, then hit Verify.</li></ol></div>
 ${rows.length?`<div class="card"><table><tr><th>Domain</th><th>Project</th><th>DNS record</th><th></th></tr>
 ${rows.map(({p,d})=>`<tr><td><a href="https://${esc(d)}" target="_blank">${esc(d)}</a></td><td>${esc(p.name)}</td>
 <td><code>CNAME ${esc(d)} → ${esc(st.serviceHost)}</code></td>
 <td><button class="btn small" onclick="verifyDomain('${p.id}','${esc(d)}')">Verify</button>
 <button class="btn small danger" onclick="removeDomain('${p.id}','${esc(d)}')">Remove</button></td></tr>`).join('')}</table></div>`
 :'<div class="card"><p class="muted">No custom domains yet. Open a project → Settings → Domains to add one.</p></div>'}`);
}
window.verifyDomain=async(id,d)=>{try{toast('Checking DNS…');const r=await api(`/api/projects/${id}/domains/verify?domain=${encodeURIComponent(d)}`);toast(r.detail,!r.ok);}catch(e){toast(e.message,true);}};
window.removeDomain=async(id,d)=>{if(!await confirmDlg('Remove domain?',d+' will stop serving this project.'))return;await api(`/api/projects/${id}/domains?domain=${encodeURIComponent(d)}`,{method:'DELETE'});toast('Removed');route();};

async function viewSettings(){
 shell('Settings / Help','settings','<p class="muted">Loading…</p>');
 const st=await api('/api/status');state.status=st;
 shell('Settings / Help','settings',`
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
 <div class="card"><h3 style="margin-top:0">Panel</h3>
  <p class="muted">Version <code>v${esc(st.version)}</code><br>Service host <code>${esc(st.serviceHost)}</code><br>
  Data dir <code>${esc(st.dataDir)}</code><br>Disk used ${fmtBytes(st.diskBytes)} · Uptime ${Math.floor(st.uptimeSec/60)} min</p>
  <label class="lbl">Current password</label><input class="input" type="password" id="pw-cur">
  <label class="lbl">New password</label><input class="input" type="password" id="pw-new">
  <div style="margin-top:16px"><button class="btn primary" id="pw-btn">Change password</button></div>
  <p class="muted small">If ADMIN_PASSWORD env is set on Render, change it there instead.</p></div>
 <div class="card"><h3 style="margin-top:0">How it works</h3><div class="muted" style="line-height:1.75">
  <p><b style="color:#f3f4f6">Static</b> — HTML/CSS/JS served instantly at <code>/s/&lt;slug&gt;/</code>. Env vars starting <code>PUBLIC_</code> are exposed to visitors via <code>window.__ENV__</code> (script <code>__env.js</code>); other vars stay secret.</p>
  <p><b style="color:#f3f4f6">Node / Python / Custom</b> — your start command runs on an internal port; the panel proxies <code>/s/&lt;slug&gt;/</code> to it. Your app <b>must listen on $PORT</b>. All env vars are injected. Restart after changing env.</p>
  <p><b style="color:#f3f4f6">Install</b> — runs your install command (npm install / pip install…) in the project folder. Watch Logs.</p>
  <p><b style="color:#f3f4f6">Domains</b> — CNAME your domain to <code>${esc(st.serviceHost)}</code>, add it in Render for SSL, then add it to the project. The project then serves at the domain root.</p>
  <p><b style="color:#f3f4f6">Limits</b> — one Render instance, apps share its CPU/RAM, HTTP proxy (websockets not proxied yet). Keep auto-start on for apps that must survive restarts.</p>
 </div></div></div>`);
 $('#pw-btn').onclick=async()=>{try{await api('/api/auth/change-password',{method:'POST',body:{currentPassword:$('#pw-cur').value,newPassword:$('#pw-new').value}});toast('Password changed');}catch(e){toast(e.message,true);}};
}

// ---------- Project settings ----------
async function viewProject(id,tab='settings'){
 shell('Project','projects','<p class="muted">Loading…</p>');
 const {project:p}=await api('/api/projects/'+id);
 const st=await api('/api/status');
 shell(p.name,'projects',`
 <div class="row" style="margin-bottom:14px">${statusBadge(p)}<span class="badge gray">${esc(p.type)}</span>
 <a href="${esc(p.url)}" target="_blank">${location.origin}${esc(p.url)} ↗</a><span class="grow"></span>
 <a class="btn small primary" href="#/editor/${p.id}">Open editor</a></div>
 <div class="tabs">
  ${['settings','env','domains','logs'].map(t=>`<button data-t="${t}" class="${tab===t?'active':''}">${{settings:'Settings',env:'Env vars',domains:'Domains',logs:'Logs & terminal'}[t]}</button>`).join('')}
 </div><div id="tab-body"></div>`);
 document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>viewProject(id,b.dataset.t));
 const body=$('#tab-body');
 if(tab==='settings'){
  body.innerHTML=`<div class="card" style="max-width:760px">
   <label class="lbl">Name</label><input class="input" id="s-name" value="${esc(p.name)}">
   <label class="lbl">Slug (URL: /s/&lt;slug&gt;/)</label><input class="input" id="s-slug" value="${esc(p.slug)}">
   <label class="lbl">Description</label><input class="input" id="s-desc" value="${esc(p.description||'')}">
   <label class="lbl">Type</label><select class="input" id="s-type">${['static','node','python','custom'].map(t=>`<option ${t===p.type?'selected':''}>${t}</option>`).join('')}</select>
   <label class="lbl">Start command</label><input class="input" id="s-start" value="${esc(p.startCommand||'')}" placeholder="node server.js">
   <label class="lbl">Install command</label><input class="input" id="s-install" value="${esc(p.installCommand||'')}" placeholder="npm install">
   <div class="switch-row"><input type="checkbox" id="s-auto" ${p.autoStart?'checked':''}><label for="s-auto">Auto-start on server boot</label></div>
   <div class="switch-row"><input type="checkbox" id="s-spa" ${p.spaFallback?'checked':''}><label for="s-spa">SPA fallback (static: unknown paths → index.html)</label></div>
   <div class="switch-row"><input type="checkbox" id="s-www" ${p.redirectWww?'checked':''}><label for="s-www">Redirect www → apex domain</label></div>
   <div class="row" style="margin-top:22px"><button class="btn primary" id="s-save">Save settings</button>
   ${p.type!=='static'?`<button class="btn" id="s-install-btn">Run install</button>
   ${p.running?'<button class="btn" onclick="toggleRun(\''+p.id+'\',\'stop\')">Stop</button><button class="btn" onclick="toggleRun(\''+p.id+'\',\'restart\')">Restart</button>':'<button class="btn" onclick="toggleRun(\''+p.id+'\',\'start\')">Start</button>'}`:''}
   <span class="grow"></span><button class="btn" id="s-dup">Duplicate</button>
   <button class="btn danger" id="s-del">Delete project</button></div></div>`;
  $('#s-save').onclick=async()=>{try{await api('/api/projects/'+id,{method:'PATCH',body:{name:$('#s-name').value,slug:$('#s-slug').value,description:$('#s-desc').value,type:$('#s-type').value,startCommand:$('#s-start').value,installCommand:$('#s-install').value,autoStart:$('#s-auto').checked,spaFallback:$('#s-spa').checked,redirectWww:$('#s-www').checked}});toast('Saved');viewProject(id);}catch(e){toast(e.message,true);}};
  const ib=$('#s-install-btn');if(ib)ib.onclick=async()=>{try{await api(`/api/projects/${id}/install`,{method:'POST'});toast('Installing… watch Logs');viewProject(id,'logs');}catch(e){toast(e.message,true);}};
  $('#s-dup').onclick=async()=>{const d=await api(`/api/projects/${id}/duplicate`,{method:'POST'});toast('Duplicated');location.hash='#/project/'+d.project.id;};
  $('#s-del').onclick=async()=>{if(!await confirmDlg('Delete project?','"'+p.name+'" and ALL its files will be deleted forever.'))return;await api('/api/projects/'+id,{method:'DELETE'});toast('Deleted');location.hash='#/projects';};
 }
 if(tab==='env')renderEnv(body,p);
 if(tab==='domains'){
  body.innerHTML=`<div class="card" style="max-width:860px"><h3 style="margin-top:0">Custom domains</h3>
  ${(p.domains||[]).map(d=>`<div class="row" style="margin-bottom:12px"><a href="https://${esc(d)}" target="_blank"><b>${esc(d)}</b></a>
   <code>CNAME ${esc(d)} → ${esc(st.serviceHost)}</code>
   <button class="btn small" onclick="verifyDomain('${p.id}','${esc(d)}')">Verify DNS</button>
   <button class="btn small danger" onclick="removeDomain('${p.id}','${esc(d)}')">Remove</button></div>`).join('')||'<p class="muted">None yet.</p>'}
  <label class="lbl">Add domain</label><div class="row"><input class="input grow" id="d-in" placeholder="app.example.com"><button class="btn primary" id="d-add">Add</button></div>
  <p class="muted small" style="line-height:1.7">Then: 1) create the CNAME record above at your DNS provider, 2) add the domain in Render dashboard → this service → Settings → Custom Domains for SSL (or ask Muse), 3) Verify. www.${'domain'} works too; enable www→apex redirect in Settings if you want.</p></div>`;
  $('#d-add').onclick=async()=>{try{const r=await api(`/api/projects/${id}/domains`,{method:'POST',body:{domain:$('#d-in').value}});toast('Added. Create CNAME → '+r.dns.value);viewProject(id,'domains');}catch(e){toast(e.message,true);}};
 }
 if(tab==='logs')renderLogs(body,p);
}
function renderEnv(body,p){
 body.innerHTML=`<div class="card" style="max-width:860px"><h3 style="margin-top:0">Environment variables</h3>
 <p class="muted small">Injected into node/python/custom processes (restart to apply). For static sites only <code>PUBLIC_*</code> vars are exposed to visitors via <code>window.__ENV__</code> — secrets never leak.</p>
 <div id="env-rows"></div>
 <div class="row" style="margin-top:12px"><button class="btn" id="env-add">+ Add var</button><button class="btn primary" id="env-save">Save env</button></div>
 <label class="lbl">Bulk paste .env</label><textarea class="input" id="env-bulk" rows="5" placeholder="KEY=value&#10;OTHER=thing"></textarea>
 <div style="margin-top:10px"><button class="btn" id="env-bulk-btn">Import .env text</button></div></div>`;
 const rows=$('#env-rows');
 const addRow=(k='',v='')=>{const div=document.createElement('div');div.className='env-row';
  div.innerHTML=`<input class="input ek" placeholder="KEY" value="${esc(k)}"><input class="input ev" type="password" placeholder="value" value="${esc(v)}">
  <button class="btn small ghost" title="show/hide">👁</button><button class="btn small danger">✕</button>`;
  div.children[2].onclick=()=>{const i=div.children[1];i.type=i.type==='password'?'text':'password';};
  div.children[3].onclick=()=>div.remove();rows.appendChild(div);};
 Object.entries(p.env||{}).forEach(([k,v])=>addRow(k,v));if(!Object.keys(p.env||{}).length)addRow();
 $('#env-add').onclick=()=>addRow();
 $('#env-save').onclick=async()=>{const env={};rows.querySelectorAll('.env-row').forEach(r=>{const k=r.querySelector('.ek').value.trim();if(k)env[k]=r.querySelector('.ev').value;});
  try{await api(`/api/projects/${p.id}/env`,{method:'PUT',body:{env}});toast('Env saved — restart app to apply');}catch(e){toast(e.message,true);}};
 $('#env-bulk-btn').onclick=async()=>{try{await api(`/api/projects/${p.id}/env/bulk`,{method:'POST',body:{text:$('#env-bulk').value}});toast('Imported');viewProject(p.id,'env');}catch(e){toast(e.message,true);}};
}
function renderLogs(body,p){
 body.innerHTML=`<div class="card"><div class="row"><h3 class="grow" style="margin:0">Logs</h3>
 <button class="btn small" id="log-refresh">Refresh</button>
 ${p.type!=='static'?`<button class="btn small" id="log-install">Run install</button>`:' '}</div>
 <pre class="log" id="log-pre" style="margin-top:14px">Loading…</pre>
 <label class="lbl">Run a command in project folder</label>
 <div class="row"><input class="input grow" id="cmd-in" placeholder="ls -la   ·   npm run build   ·   pip list"><button class="btn primary" id="cmd-run">Run</button></div>
 <pre class="log" id="cmd-out" style="margin-top:12px;display:none"></pre></div>`;
 const load=async()=>{try{const d=await api(`/api/projects/${p.id}/logs`);const pre=$('#log-pre');if(pre){pre.textContent=d.logs.join('\n')||'(no logs yet — start the app)';pre.scrollTop=pre.scrollHeight;}}catch{}};
 load();const iv=setInterval(()=>{if(!document.body.contains($('#log-pre'))){clearInterval(iv);return;}load();},3000);
 $('#log-refresh').onclick=load;
 const ib=$('#log-install');if(ib)ib.onclick=async()=>{try{await api(`/api/projects/${p.id}/install`,{method:'POST'});toast('Installing…');}catch(e){toast(e.message,true);}};
 const run=async()=>{const c=$('#cmd-in').value.trim();if(!c)return;const out=$('#cmd-out');out.style.display='';out.textContent='Running…';
  try{const d=await api(`/api/projects/${p.id}/command`,{method:'POST',body:{command:c}});out.textContent=d.output+'\n[exit '+d.code+']';load();}catch(e){out.textContent=e.message;}};
 $('#cmd-run').onclick=run;$('#cmd-in').onkeydown=e=>{if(e.key==='Enter')run();};
}

// ---------- Editor ----------
let monacoReady=null;
function loadMonaco(){
 if(monacoReady)return monacoReady;
 monacoReady=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js';
  s.onload=()=>{window.require.config({paths:{vs:'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs'}});
   window.require(['vs/editor/editor.main'],()=>resolve(window.monaco),reject);};
  s.onerror=reject;document.head.appendChild(s);
 });
 return monacoReady;
}
function langFor(path){const ext=path.split('.').pop().toLowerCase();
 return{js:'javascript',mjs:'javascript',ts:'typescript',html:'html',css:'css',json:'json',py:'python',md:'markdown',sh:'shell',yml:'yaml',yaml:'yaml',xml:'xml',sql:'sql',php:'php',rb:'ruby',go:'go',rs:'rust',java:'java',c:'c',cpp:'cpp'}[ext]||'plaintext';}
async function viewEditor(id){
 $('#app').innerHTML='<p class="muted" style="padding:24px">Loading editor…</p>';
 const {project:p}=await api('/api/projects/'+id);
 const openFiles=new Map();let activePath=null,editor=null,monaco=null,previewOn=false,logsOn=false;
 $('#app').innerHTML=`<div class="layout"><div class="main">
  <div class="topbar"><a href="#/projects" class="btn small ghost">← Projects</a><h1>${esc(p.name)}</h1>
   <span id="ed-status">${statusBadge(p)}</span>
   <a class="btn small" href="${esc(p.url)}" target="_blank">Open live ↗</a>
   <a class="btn small ghost" href="#/project/${p.id}">Settings</a></div>
  <div class="editor-layout">
   <div class="filetree">
    <div class="ft-head">
     <button class="btn small" id="ft-newfile" title="New file">+ File</button>
     <button class="btn small" id="ft-newfolder" title="New folder">+ Folder</button>
     <button class="btn small" id="ft-upload" title="Upload">⬆</button>
     <button class="btn small ghost" id="ft-refresh" title="Refresh">↻</button>
     <input type="file" id="ft-fileinput" multiple style="display:none">
    </div><div id="tree"></div>
    <p class="muted small">Right-click a file for rename / delete / download.</p>
   </div>
   <div class="editor-main">
    <div class="editor-bar">
     <button class="btn small primary" id="ed-save">Save (Ctrl+S)</button>
     <button class="btn small" id="ed-preview">Preview</button>
     ${p.type!=='static'?`<button class="btn small" id="ed-start">▶ Start</button><button class="btn small" id="ed-stop">■ Stop</button><button class="btn small" id="ed-restart">↻ Restart</button><button class="btn small" id="ed-install">Install</button>`:''}
     <button class="btn small" id="ed-logs">Logs / Terminal</button>
     <a class="btn small ghost" href="#/project/${p.id}/env">Env</a>
     <a class="btn small ghost" href="#/project/${p.id}/domains">Domains</a>
     <span class="muted small" id="ed-file-label"></span>
    </div>
    <div class="file-tabs" id="file-tabs"></div>
    <div style="flex:1;display:flex;min-height:0">
     <div id="monaco-wrap" style="flex:1;display:flex;min-width:0"><div id="monaco" style="flex:1"></div></div>
     <div class="preview-pane" id="preview-pane" style="display:none">
      <div class="row" style="padding:8px"><b class="grow small">Preview</b><button class="btn small" id="pv-refresh">↻ Refresh</button></div>
      <iframe id="pv-frame"></iframe>
     </div>
    </div>
    <div class="drawer" id="logs-drawer" style="display:none"></div>
   </div>
  </div></div></div>`;
 const treeEl=$('#tree');
 function renderTree(nodes,container){
  container.innerHTML='';
  for(const n of nodes){
   const div=document.createElement('div');div.className='tree-item'+(n.path===activePath?' active':'');
   div.textContent=(n.type==='dir'?'📁 ':'📄 ')+n.name;div.title=n.path+(n.size!==undefined?' · '+fmtBytes(n.size):'');
   div.onclick=()=>{if(n.type==='file')openFile(n.path);};
   div.oncontextmenu=async e=>{e.preventDefault();
    const action=await promptDlg(n.path,'Type: rename / delete / download','rename');if(!action)return;
    try{
     if(action==='delete'){if(await confirmDlg('Delete?',n.path+' will be deleted.')){await api(`/api/projects/${id}/files?path=${encodeURIComponent(n.path)}`,{method:'DELETE'});openFiles.delete(n.path);toast('Deleted');refreshTree();}}
     else if(action==='download'){window.open(`/api/projects/${id}/files/download?path=${encodeURIComponent(n.path)}`);}
     else{const to=await promptDlg('Rename / move','New path',n.path);if(to&&to!==n.path){await api(`/api/projects/${id}/files/rename`,{method:'POST',body:{from:n.path,to}});toast('Renamed');refreshTree();}}
    }catch(err){toast(err.message,true);}
   };
   container.appendChild(div);
   if(n.children&&n.children.length){const kids=document.createElement('div');kids.className='tree-kids';renderTree(n.children,kids);container.appendChild(kids);}
  }
 }
 async function refreshTree(){const d=await api(`/api/projects/${id}/files/tree`);renderTree(d.tree,treeEl);}
 function renderTabs(){
  $('#file-tabs').innerHTML=[...openFiles.keys()].map(path=>`<div class="file-tab ${path===activePath?'active':''}" data-p="${esc(path)}">${esc(path.split('/').pop())}${openFiles.get(path).dirty?' ●':''} <span data-close="${esc(path)}">✕</span></div>`).join('');
  document.querySelectorAll('.file-tab').forEach(t=>t.onclick=e=>{
   const close=e.target.dataset.close;
   if(close){openFiles.delete(close);if(activePath===close){activePath=[...openFiles.keys()][0]||null;if(activePath)showFile(activePath);}renderTabs();return;}
   showFile(t.dataset.p);
  });
 }
 function currentContent(){
  if(editor)return editor.getValue();
  const ta=$('#fallback-editor');return ta?ta.value:'';
 }
 async function openFile(path){
  if(openFiles.has(path))return showFile(path);
  try{
   const d=await api(`/api/projects/${id}/files?path=${encodeURIComponent(path)}`);
   if(d.binary||d.tooBig){toast(d.binary?'Binary file — download it instead':'File too big to edit (>2MB)',true);return;}
   openFiles.set(path,{content:d.content,dirty:false});showFile(path);
  }catch(e){toast(e.message,true);}
 }
 async function showFile(path){
  // save current buffer state
  if(activePath&&openFiles.has(activePath))openFiles.get(activePath).content=currentContent();
  activePath=path;renderTabs();refreshTree();
  $('#ed-file-label').textContent=path;
  const f=openFiles.get(path);
  try{
   monaco=await loadMonaco();
   if(!editor){
    editor=monaco.editor.create($('#monaco'),{value:f.content,language:langFor(path),theme:'vs-dark',automaticLayout:true,minimap:{enabled:true},fontSize:14});
    editor.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyS,()=>saveFile());
    editor.onDidChangeModelContent(()=>{const cur=openFiles.get(activePath);if(cur&&!cur.dirty){cur.dirty=true;renderTabs();}});
   }else{
    const old=editor.getModel();
    editor.setModel(monaco.editor.createModel(f.content,langFor(path)));
    if(old)old.dispose();
   }
  }catch(e){
   $('#monaco-wrap').innerHTML=`<textarea id="fallback-editor" spellcheck="false">${esc(f.content)}</textarea>`;
   $('#fallback-editor').oninput=()=>{f.dirty=true;renderTabs();};
  }
 }
 async function saveFile(){
  if(!activePath)return toast('Open a file first',true);
  const content=currentContent();
  try{await api(`/api/projects/${id}/files`,{method:'POST',body:{path:activePath,content}});
   const f=openFiles.get(activePath);f.content=content;f.dirty=false;renderTabs();toast('Saved '+activePath);
   if(previewOn)$('#pv-frame').src=p.url+'?t='+Date.now();
  }catch(e){toast(e.message,true);}
 }
 document.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='s'&&location.hash.startsWith('#/editor/')){e.preventDefault();saveFile();}};
 $('#ed-save').onclick=saveFile;
 $('#ed-preview').onclick=()=>{previewOn=!previewOn;$('#preview-pane').style.display=previewOn?'flex':'none';if(previewOn)$('#pv-frame').src=p.url;if(editor)editor.layout();};
 $('#pv-refresh').onclick=()=>{$('#pv-frame').src=p.url+'?t='+Date.now();};
 const runBtn=(btnId,action)=>{const b=$(btnId);if(b)b.onclick=async()=>{try{await api(`/api/projects/${id}/${action}`,{method:'POST'});toast(action+' ✓');const d=await api('/api/projects/'+id);$('#ed-status').innerHTML=statusBadge(d.project);}catch(e){toast(e.message,true);}};};
 runBtn('#ed-start','start');runBtn('#ed-stop','stop');runBtn('#ed-restart','restart');runBtn('#ed-install','install');
 $('#ed-logs').onclick=()=>{logsOn=!logsOn;const dr=$('#logs-drawer');dr.style.display=logsOn?'':'none';if(logsOn)renderLogs(dr,p);};
 $('#ft-refresh').onclick=refreshTree;
 $('#ft-newfile').onclick=async()=>{const path=await promptDlg('New file','Path (e.g. pages/about.html)');if(!path)return;
  try{await api(`/api/projects/${id}/files/create`,{method:'POST',body:{path,kind:'file'}});await refreshTree();openFile(path);}catch(e){toast(e.message,true);}};
 $('#ft-newfolder').onclick=async()=>{const path=await promptDlg('New folder','Path');if(!path)return;
  try{await api(`/api/projects/${id}/files/create`,{method:'POST',body:{path,kind:'folder'}});refreshTree();}catch(e){toast(e.message,true);}};
 $('#ft-upload').onclick=()=>$('#ft-fileinput').click();
 $('#ft-fileinput').onchange=async e=>{
  const files=[...e.target.files];const payload=[];
  for(const f of files){const buf=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode(...buf.subarray(i,i+0x8000));payload.push({path:f.name,contentBase64:btoa(s)});}
  try{await api(`/api/projects/${id}/files/upload`,{method:'POST',body:{files:payload}});toast('Uploaded '+payload.length+' file(s)');refreshTree();}catch(err){toast(err.message,true);}
 };
 await refreshTree();
 const first=p.type==='static'?'index.html':p.type==='python'?'main.py':p.type==='node'?'server.js':null;
 if(first){try{await openFile(first);}catch{}}
}
function viewAuth(setup){
 $('#app').innerHTML=`<div class="auth-wrap"><div class="card auth-card">
 <div class="logo" style="padding-bottom:10px"><div class="logo-badge">C</div><div><b>Commandor Host</b><small>${setup?'First-run setup':'Welcome back'}</small></div></div>
 ${setup?'<p class="muted">Create your admin account. Do this now — setup closes after the setup window, then only env-var admin works.</p>':''}
 <label class="lbl">Username</label><input class="input" id="a-user" autocomplete="username">
 <label class="lbl">Password</label><input class="input" type="password" id="a-pass" autocomplete="${setup?'new-password':'current-password'}">
 <button class="btn primary" id="a-btn" style="width:100%;justify-content:center;margin-top:22px">${setup?'Create admin & enter':'Log in'}</button>
 <p class="muted small" style="text-align:center">Commandor Host v${esc(state.version)}</p></div></div>`;
 const go=async()=>{try{
   await api(setup?'/api/auth/setup':'/api/auth/login',{method:'POST',body:{username:$('#a-user').value.trim(),password:$('#a-pass').value}});
   location.hash='#/';route();
  }catch(e){toast(e.message,true);}};
 $('#a-btn').onclick=go;$('#a-pass').onkeydown=e=>{if(e.key==='Enter')go();};
}
async function route(){
 try{
  const st=await api('/api/auth/status');state.version=st.version;state.user=st.username;
  const hash=location.hash||'#/';
  if(st.needsSetup&&st.setupOpen)return viewAuth(true);
  if(!st.authenticated)return viewAuth(false);
  const parts=hash.replace(/^#\//,'').split('/');
  if(parts[0]===''||parts[0]==='login')return viewDashboard();
  if(parts[0]==='projects')return viewProjects();
  if(parts[0]==='new')return viewNew();
  if(parts[0]==='domains')return viewDomains();
  if(parts[0]==='settings')return viewSettings();
  if(parts[0]==='project'&&parts[1])return viewProject(parts[1],parts[2]||'settings');
  if(parts[0]==='editor'&&parts[1])return viewEditor(parts[1]);
  return viewDashboard();
 }catch(e){toast(e.message,true);}
}
window.addEventListener('hashchange',route);
route();
