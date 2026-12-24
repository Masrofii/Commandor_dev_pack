'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),url=require('url'),dns=require('dns').promises,net=require('net');
const {spawn,execFile}=require('child_process');
const VERSION='1.0.0';
const PORT=parseInt(process.env.PORT||'10000',10);
const DATA_DIR=path.resolve(process.env.DATA_DIR||path.join(__dirname,'data'));
const PUBLIC_DIR=path.join(__dirname,'public');
const PROJECTS_DIR=path.join(DATA_DIR,'projects');
const DB_FILE=path.join(DATA_DIR,'db.json');
const SETUP_WINDOW_MINUTES=parseInt(process.env.SETUP_WINDOW_MINUTES||'120',10);
const bootTime=Date.now();
fs.mkdirSync(PROJECTS_DIR,{recursive:true});
let db={admin:null,secret:crypto.randomBytes(32).toString('hex'),projects:[]};
try{if(fs.existsSync(DB_FILE)){const p=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));db={...db,...p};if(!db.secret)db.secret=crypto.randomBytes(32).toString('hex');if(!Array.isArray(db.projects))db.projects=[];}}catch(e){console.error('db load',e)}
function saveDb(){fs.mkdirSync(DATA_DIR,{recursive:true});const tmp=DB_FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify(db,null,2));fs.renameSync(tmp,DB_FILE);}
if(!fs.existsSync(DB_FILE))saveDb();
const runtime=new Map(); // id -> {proc,port,startedAt,exitCode,logs:[],installing}
function rt(id){if(!runtime.has(id))runtime.set(id,{proc:null,port:null,startedAt:null,exitCode:null,logs:[],installing:false});return runtime.get(id);}
function logLine(id,line){const r=rt(id);String(line).split(/\r?\n/).forEach(l=>{if(l!==''||true)r.logs.push(`[${new Date().toISOString()}] ${l}`)});if(r.logs.length>500)r.logs=r.logs.slice(-500);}
const MIME={'.html':'text/html; charset=utf-8','.htm':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp','.avif':'image/avif','.txt':'text/plain; charset=utf-8','.md':'text/markdown; charset=utf-8','.xml':'application/xml','.pdf':'application/pdf','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4','.mp3':'audio/mpeg','.wasm':'application/wasm','.map':'application/json'};
function sendJson(res,code,obj){const b=JSON.stringify(obj);res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(b)});res.end(b);}
function err(res,code,msg){sendJson(res,code,{error:msg});}
function security(res){res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','SAMEORIGIN');}
function slugify(s){return String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'project';}
function uniqueSlug(base,excludeId){let s=slugify(base),i=2;while(db.projects.some(p=>p.slug===s&&p.id!==excludeId)){s=slugify(base)+'-'+i++;}return s;}
function projDir(p){return path.join(PROJECTS_DIR,p.slug);}
function safeJoin(base,rel){const clean=String(rel||'').replace(/\\/g,'/').replace(/^\/+/,'');const full=path.resolve(base,clean);const b=path.resolve(base);if(full!==b&&!full.startsWith(b+path.sep))return null;return full;}
function hashPw(pw,salt){return crypto.scryptSync(pw,salt,64).toString('hex');}
function makeToken(username){const payload=Buffer.from(JSON.stringify({u:username,exp:Date.now()+30*864e5})).toString('base64url');const sig=crypto.createHmac('sha256',db.secret).update(payload).digest('base64url');return payload+'.'+sig;}
function parseCookies(req){const o={};(req.headers.cookie||'').split(';').forEach(c=>{const i=c.indexOf('=');if(i>0)o[c.slice(0,i).trim()]=decodeURIComponent(c.slice(i+1).trim());});return o;}
function authUser(req){const t=parseCookies(req).ch_session;if(!t)return null;const [payload,sig]=t.split('.');if(!payload||!sig)return null;const expect=crypto.createHmac('sha256',db.secret).update(payload).digest('base64url');try{if(!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expect)))return null;}catch{return null;}try{const d=JSON.parse(Buffer.from(payload,'base64url').toString());if(d.exp<Date.now())return null;return d.u;}catch{return null;}}
function setSession(res,username){res.setHeader('Set-Cookie',`ch_session=${encodeURIComponent(makeToken(username))}; HttpOnly; Path=/; Max-Age=${30*86400}; SameSite=Lax`);}
const loginAttempts=new Map();
function readBody(req,limit=32*1024*1024){return new Promise((resolve,reject)=>{let size=0;const chunks=[];req.on('data',c=>{size+=c.length;if(size>limit){reject(Object.assign(new Error('Body too large'),{code:413}));req.destroy();}else chunks.push(c);});req.on('end',()=>resolve(Buffer.concat(chunks)));req.on('error',reject);});}
async function readJson(req){const b=await readBody(req);if(!b.length)return{};try{return JSON.parse(b.toString('utf8'));}catch{throw Object.assign(new Error('Invalid JSON'),{code:400});}}
function templates(type,template,name){
 if(template==='blank')return{};
 if(type==='static')return{
  'index.html':`<!DOCTYPE html>\n<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title><link rel="stylesheet" href="style.css"><script src="__env.js"></script></head>\n<body><main><h1>${name}</h1><p>Edit me in Commandor Host → Editor.</p><p id="msg"></p></main><script src="script.js"></script></body></html>\n`,
  'style.css':`body{font-family:system-ui,sans-serif;background:#0b0d10;color:#f3f4f6;display:grid;place-items:center;min-height:100vh;margin:0}main{text-align:center}h1{color:#fb923c}\n`,
  'script.js':`document.getElementById('msg').textContent='Hello from '+(window.__ENV__?.PUBLIC_NAME||'${name}');\n`};
 if(type==='node')return{
  'server.js':`const http=require('http');\nconst port=process.env.PORT||3000;\nhttp.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<h1>${name}</h1><p>Node is running. PUBLIC_NAME='+(process.env.PUBLIC_NAME||'')+'</p>');}).listen(port,'127.0.0.1',()=>console.log('listening',port));\n`,
  'package.json':JSON.stringify({name:slugify(name),version:'1.0.0',scripts:{start:'node server.js'}},null,2)+'\n'};
 if(type==='python')return{
  'main.py':`import os\nfrom http.server import BaseHTTPRequestHandler,HTTPServer\nclass H(BaseHTTPRequestHandler):\n    def do_GET(self):\n        body=f"<h1>${name}</h1><p>Python is running. PUBLIC_NAME={os.environ.get('PUBLIC_NAME','')}</p>".encode()\n        self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)\n    def log_message(self,*a): print(self.address_string(),self.path,flush=True)\nport=int(os.environ.get('PORT','3000'))\nprint('listening',port,flush=True)\nHTTPServer(('127.0.0.1',port),H).serve_forever()\n`,
  'requirements.txt':''};
 return{'README.md':`# ${name}\n\nCustom project. Set a start command in Settings. Your app must listen on process.env.PORT / $PORT.\n`};
}
function defaultsFor(type){return{static:{startCommand:'',installCommand:''},node:{startCommand:'node server.js',installCommand:'npm install'},python:{startCommand:'python3 main.py',installCommand:'pip install -r requirements.txt'},custom:{startCommand:'',installCommand:''}}[type]||{startCommand:'',installCommand:''};}
function createProjectRecord(input){
 const type=['static','node','python','custom'].includes(input.type)?input.type:'static';
 const name=String(input.name||'Untitled').trim().slice(0,100)||'Untitled';
 const slug=uniqueSlug(input.slug||name);
 const d=defaultsFor(type);
 const p={id:crypto.randomUUID(),name,slug,type,description:String(input.description||'').slice(0,500),
  startCommand:input.startCommand!==undefined?String(input.startCommand):d.startCommand,
  installCommand:input.installCommand!==undefined?String(input.installCommand):d.installCommand,
  env:(input.env&&typeof input.env==='object')?sanitizeEnv(input.env):{},
  domains:[],autoStart:!!input.autoStart,spaFallback:!!input.spaFallback,redirectWww:!!input.redirectWww,
  createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 db.projects.push(p);fs.mkdirSync(projDir(p),{recursive:true});
 if(input.template!=='none'){const files=templates(type,input.template,name);for(const [f,c] of Object.entries(files)){const fp=safeJoin(projDir(p),f);fs.mkdirSync(path.dirname(fp),{recursive:true});fs.writeFileSync(fp,c);}}
 saveDb();return p;
}
function sanitizeEnv(obj){const o={};for(const [k,v] of Object.entries(obj)){if(/^[A-Za-z_][A-Za-z0-9_]*$/.test(k))o[k]=String(v);}return o;}
function parseEnvText(text){const o={};String(text||'').split(/\r?\n/).forEach(line=>{line=line.trim();if(!line||line.startsWith('#'))return;if(line.startsWith('export '))line=line.slice(7);const i=line.indexOf('=');if(i<1)return;const k=line.slice(0,i).trim();let v=line.slice(i+1).trim();if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1);if(/^[A-Za-z_][A-Za-z0-9_]*$/.test(k))o[k]=v;});return o;}
function publicProject(p){const r=rt(p.id);return{...p,status:p.type==='static'?'static':(r.proc?'running':(r.exitCode!==null&&r.exitCode!==undefined?'crashed/stopped':'stopped')),running:!!r.proc,pid:r.proc?r.proc.pid:null,port:r.port,startedAt:r.startedAt,exitCode:r.exitCode,installing:r.installing,url:'/s/'+p.slug+'/'};}
function findProject(idOrSlug){return db.projects.find(p=>p.id===idOrSlug||p.slug===idOrSlug);}
function tree(dir,base,depth=0){if(depth>12)return[];let entries=[];try{entries=fs.readdirSync(dir,{withFileTypes:true});}catch{return[];}
 return entries.filter(e=>!['node_modules','.git','__pycache__'].includes(e.name)).sort((a,b)=>(a.isDirectory()===b.isDirectory()?a.name.localeCompare(b.name):a.isDirectory()?-1:1)).map(e=>{const full=path.join(dir,e.name);const rel=path.relative(base,full).replace(/\\/g,'/');if(e.isDirectory())return{name:e.name,path:rel,type:'dir',children:tree(full,base,depth+1)};let size=0;try{size=fs.statSync(full).size;}catch{}return{name:e.name,path:rel,type:'file',size};});}
function dirSize(dir){let total=0,count=0;const walk=d=>{let es=[];try{es=fs.readdirSync(d,{withFileTypes:true});}catch{return;}for(const e of es){if(count>20000)return;const f=path.join(d,e.name);if(e.isDirectory())walk(f);else{try{total+=fs.statSync(f).size;count++;}catch{}}}};walk(dir);return total;}
async function freePort(){for(let i=0;i<200;i++){const port=4100+Math.floor(Math.random()*4000);if([...runtime.values()].some(r=>r.port===port&&r.proc))continue;const ok=await new Promise(res=>{const s=net.createServer();s.once('error',()=>res(false));s.listen(port,'127.0.0.1',()=>s.close(()=>res(true)));});if(ok)return port;}throw new Error('No free port');}
async function startProject(p){
 if(p.type==='static')throw Object.assign(new Error('Static projects do not need starting'),{code:400});
 const r=rt(p.id);if(r.proc)return publicProject(p);
 if(!p.startCommand)throw Object.assign(new Error('No start command set'),{code:400});
 const port=await freePort();r.port=port;r.exitCode=null;r.startedAt=new Date().toISOString();
 const env={...process.env,...p.env,PORT:String(port),HOST:'127.0.0.1',NODE_ENV:process.env.NODE_ENV||'production'};
 const proc=spawn(p.startCommand,{cwd:projDir(p),shell:true,detached:true,env});
 r.proc=proc;logLine(p.id,`$ ${p.startCommand} (PORT=${port})`);
 proc.stdout.on('data',d=>logLine(p.id,d.toString()));
 proc.stderr.on('data',d=>logLine(p.id,d.toString()));
 proc.on('exit',(code,signal)=>{logLine(p.id,`[exited code=${code} signal=${signal||''}]`);if(r.proc===proc){r.proc=null;r.exitCode=code===null?1:code;}});
 proc.on('error',e=>logLine(p.id,'[spawn error] '+e.message));
 return publicProject(p);
}
function stopProject(p){const r=rt(p.id);if(r.proc){try{process.kill(-r.proc.pid,'SIGTERM');}catch{try{r.proc.kill('SIGTERM');}catch{}}const proc=r.proc;setTimeout(()=>{try{process.kill(-proc.pid,'SIGKILL');}catch{}},3000).unref();r.proc=null;r.exitCode=0;logLine(p.id,'[stopped]');}return publicProject(p);}
function runInstall(p){const r=rt(p.id);if(r.installing)throw Object.assign(new Error('Install already running'),{code:400});if(!p.installCommand)throw Object.assign(new Error('No install command set'),{code:400});
 r.installing=true;logLine(p.id,'$ '+p.installCommand);
 const proc=spawn(p.installCommand,{cwd:projDir(p),shell:true,detached:true,env:{...process.env,...p.env}});
 proc.stdout.on('data',d=>logLine(p.id,d.toString()));proc.stderr.on('data',d=>logLine(p.id,d.toString()));
 proc.on('exit',code=>{r.installing=false;logLine(p.id,`[install exited code=${code}]`);});
 proc.on('error',e=>{r.installing=false;logLine(p.id,'[install error] '+e.message);});
 return{ok:true,installing:true};}
function runCommand(p,command){return new Promise(resolve=>{const proc=spawn(command,{cwd:projDir(p),shell:true,detached:true,env:{...process.env,...p.env}});let out='';const timer=setTimeout(()=>{try{process.kill(-proc.pid,'SIGKILL');}catch{}out+='\n[timed out after 120s]';},120000);
 const add=d=>{out+=d.toString();if(out.length>200000)out=out.slice(-200000);};proc.stdout.on('data',add);proc.stderr.on('data',add);
 proc.on('exit',code=>{clearTimeout(timer);logLine(p.id,'$ '+command);logLine(p.id,out);resolve({code,output:out});});
 proc.on('error',e=>{clearTimeout(timer);resolve({code:1,output:out+e.message});});});}
function serveStaticFile(res,file,spaFallback,baseDir){
 let fp=file;
 try{const st=fs.statSync(fp);if(st.isDirectory())fp=path.join(fp,'index.html');}catch{
  if(spaFallback){fp=path.join(baseDir,'index.html');}
 }
 if(!fs.existsSync(fp)||!fs.statSync(fp).isFile()){res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});res.end('<h1>404</h1><p>Not found.</p>');return;}
 const ext=path.extname(fp).toLowerCase();
 res.writeHead(200,{'Content-Type':MIME[ext]||'application/octet-stream','Cache-Control':ext==='.html'?'no-cache':'public, max-age=300'});
 fs.createReadStream(fp).pipe(res);
}
function envJs(p){const pub={};for(const [k,v] of Object.entries(p.env||{}))if(k.startsWith('PUBLIC_'))pub[k]=v;return `window.__ENV__=${JSON.stringify(pub)};\n`;}
function proxy(req,res,p,strippedPath,query){
 const r=rt(p.id);
 if(!r.proc||!r.port){res.writeHead(503,{'Content-Type':'text/html; charset=utf-8'});res.end(`<h1>${p.name} is not running</h1><p>Start it in Commandor Host.</p>`);return;}
 const headers={...req.headers,host:`127.0.0.1:${r.port}`,'x-forwarded-host':req.headers.host||'','x-forwarded-proto':req.headers['x-forwarded-proto']||'http'};
 const preq=http.request({host:'127.0.0.1',port:r.port,path:(strippedPath||'/')+(query||''),method:req.method,headers},pres=>{res.writeHead(pres.statusCode,pres.headers);pres.pipe(res);});
 preq.on('error',e=>{if(!res.headersSent)res.writeHead(502,{'Content-Type':'text/html'});res.end('<h1>502</h1><p>App not responding yet. Check logs.</p>');});
 req.pipe(preq);
}
function serveProject(req,res,p,subPath,query){
 if(subPath==='/__env.js'&&p.type==='static'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'});res.end(envJs(p));return;}
 if(p.type==='static'){const fp=safeJoin(projDir(p),decodeURIComponent(subPath||'/'));if(!fp){err(res,400,'Bad path');return;}serveStaticFile(res,fp,p.spaFallback,projDir(p));return;}
 proxy(req,res,p,subPath||'/',query);
}
function hostOf(req){return String(req.headers.host||'').split(':')[0].toLowerCase();}
function serviceHost(req){return (process.env.SERVICE_HOST||process.env.PUBLIC_HOST||hostOf(req)||'').toLowerCase();}
function projectForHost(host){for(const p of db.projects){for(const d of (p.domains||[])){if(host===d||host==='www.'+d)return{project:p,domain:d,isWww:host==='www.'+d};}}return null;}
function validDomain(d){return/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d);}

async function handleApi(req,res,pathname,query){
 const method=req.method;
 // auth public
 if(pathname==='/api/auth/status'&&method==='GET'){
  const envAdmin=!!(process.env.ADMIN_USERNAME&&process.env.ADMIN_PASSWORD);
  const needsSetup=!envAdmin&&!db.admin;
  return sendJson(res,200,{authenticated:!!authUser(req),username:authUser(req),needsSetup,setupOpen:needsSetup&&(Date.now()-bootTime<SETUP_WINDOW_MINUTES*60000),setupWindowMinutes:SETUP_WINDOW_MINUTES,envAdmin,version:VERSION});
 }
 if(pathname==='/api/auth/setup'&&method==='POST'){
  if(process.env.ADMIN_USERNAME&&process.env.ADMIN_PASSWORD)return err(res,400,'Admin is set by env vars');
  if(db.admin)return err(res,400,'Already set up');
  if(Date.now()-bootTime>=SETUP_WINDOW_MINUTES*60000)return err(res,403,'Setup window closed. Restart the service or set ADMIN_USERNAME/ADMIN_PASSWORD env vars.');
  const b=await readJson(req);const username=String(b.username||'').trim();const password=String(b.password||'');
  if(username.length<2||password.length<6)return err(res,400,'Username min 2 chars, password min 6 chars');
  const salt=crypto.randomBytes(16).toString('hex');db.admin={username,salt,hash:hashPw(password,salt)};saveDb();setSession(res,username);return sendJson(res,200,{ok:true,username});
 }
 if(pathname==='/api/auth/login'&&method==='POST'){
  const ip=req.socket.remoteAddress||'x';const now=Date.now();const arr=(loginAttempts.get(ip)||[]).filter(t=>now-t<15*60000);
  if(arr.length>=20)return err(res,429,'Too many login attempts, wait 15 minutes');
  const b=await readJson(req);const username=String(b.username||'');const password=String(b.password||'');
  let ok=false;
  if(process.env.ADMIN_USERNAME&&process.env.ADMIN_PASSWORD)ok=(username===process.env.ADMIN_USERNAME&&password===process.env.ADMIN_PASSWORD);
  else if(db.admin&&username===db.admin.username)ok=crypto.timingSafeEqual(Buffer.from(hashPw(password,db.admin.salt)),Buffer.from(db.admin.hash));
  if(!ok){arr.push(now);loginAttempts.set(ip,arr);return err(res,401,'Invalid username or password');}
  loginAttempts.delete(ip);setSession(res,username);return sendJson(res,200,{ok:true,username});
 }
 if(pathname==='/api/auth/logout'&&method==='POST'){res.setHeader('Set-Cookie','ch_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');return sendJson(res,200,{ok:true});}
 // all below require auth
 if(!authUser(req))return err(res,401,'Not logged in');
 if(pathname==='/api/auth/change-password'&&method==='POST'){
  if(process.env.ADMIN_USERNAME&&process.env.ADMIN_PASSWORD)return err(res,400,'Password is set by ADMIN_PASSWORD env var — change it in Render');
  const b=await readJson(req);
  if(!db.admin||hashPw(String(b.currentPassword||''),db.admin.salt)!==db.admin.hash)return err(res,401,'Current password wrong');
  if(String(b.newPassword||'').length<6)return err(res,400,'New password min 6 chars');
  db.admin.salt=crypto.randomBytes(16).toString('hex');db.admin.hash=hashPw(String(b.newPassword),db.admin.salt);saveDb();return sendJson(res,200,{ok:true});
 }
 if(pathname==='/api/status'&&method==='GET'){
  return sendJson(res,200,{ok:true,version:VERSION,dataDir:DATA_DIR,serviceHost:serviceHost(req),projects:db.projects.length,running:db.projects.filter(p=>rt(p.id).proc).length,domains:db.projects.reduce((n,p)=>n+(p.domains||[]).length,0),diskBytes:dirSize(DATA_DIR),uptimeSec:Math.floor(process.uptime())});
 }
 if(pathname==='/api/projects'&&method==='GET')return sendJson(res,200,{projects:db.projects.map(publicProject)});
 if(pathname==='/api/projects'&&method==='POST'){const b=await readJson(req);if(b.envText)b.env={...(b.env||{}),...parseEnvText(b.envText)};const p=createProjectRecord(b);return sendJson(res,201,{project:publicProject(p)});}
 if(pathname==='/api/projects/from-git'&&method==='POST'){
  const b=await readJson(req);const repoUrl=String(b.repoUrl||'').trim();
  let u;try{u=new URL(repoUrl);}catch{return err(res,400,'Invalid repo URL');}
  if(u.protocol!=='https:')return err(res,400,'Only https git URLs allowed');
  const p=createProjectRecord({...b,template:'none',env:b.envText?parseEnvText(b.envText):b.env});
  const dest=projDir(p);
  try{await new Promise((resolve,reject)=>{execFile('git',['clone','--depth','1',repoUrl,dest+'.tmp-clone'],{timeout:120000},(e,so,se)=>e?reject(new Error((se||e.message).slice(0,500))):resolve());});
   // move contents in
   for(const entry of fs.readdirSync(dest+'.tmp-clone')){if(entry==='.git')continue;fs.renameSync(path.join(dest+'.tmp-clone',entry),path.join(dest,entry));}
   fs.rmSync(dest+'.tmp-clone',{recursive:true,force:true});
  }catch(e){db.projects=db.projects.filter(x=>x.id!==p.id);fs.rmSync(dest,{recursive:true,force:true});fs.rmSync(dest+'.tmp-clone',{recursive:true,force:true});saveDb();return err(res,400,'Git clone failed: '+e.message);}
  // guess type if not given
  if(!b.type){if(fs.existsSync(path.join(dest,'package.json')))p.type='node';else if(fs.existsSync(path.join(dest,'main.py'))||fs.existsSync(path.join(dest,'requirements.txt')))p.type='python';else p.type='static';const d=defaultsFor(p.type);if(!p.startCommand)p.startCommand=d.startCommand;if(!p.installCommand)p.installCommand=d.installCommand;saveDb();}
  return sendJson(res,201,{project:publicProject(p)});
 }
 const m=pathname.match(/^\/api\/projects\/([^/]+)(\/.*)?$/);
 if(m){
  const p=findProject(decodeURIComponent(m[1]));if(!p)return err(res,404,'Project not found');
  const sub=m[2]||'';
  if(sub===''&&method==='GET')return sendJson(res,200,{project:publicProject(p)});
  if(sub===''&&method==='PATCH'){const b=await readJson(req);
   if(b.name!==undefined)p.name=String(b.name).slice(0,100);
   if(b.description!==undefined)p.description=String(b.description).slice(0,500);
   if(b.type!==undefined&&['static','node','python','custom'].includes(b.type))p.type=b.type;
   if(b.startCommand!==undefined)p.startCommand=String(b.startCommand);
   if(b.installCommand!==undefined)p.installCommand=String(b.installCommand);
   if(b.autoStart!==undefined)p.autoStart=!!b.autoStart;
   if(b.spaFallback!==undefined)p.spaFallback=!!b.spaFallback;
   if(b.redirectWww!==undefined)p.redirectWww=!!b.redirectWww;
   if(b.slug!==undefined){const ns=uniqueSlug(b.slug,p.id);if(ns!==p.slug){stopProject(p);const old=projDir(p);p.slug=ns;const nd=projDir(p);if(fs.existsSync(old))fs.renameSync(old,nd);else fs.mkdirSync(nd,{recursive:true});}}
   p.updatedAt=new Date().toISOString();saveDb();return sendJson(res,200,{project:publicProject(p)});}
  if(sub===''&&method==='DELETE'){stopProject(p);db.projects=db.projects.filter(x=>x.id!==p.id);saveDb();fs.rmSync(projDir(p),{recursive:true,force:true});runtime.delete(p.id);return sendJson(res,200,{ok:true});}
  if(sub==='/duplicate'&&method==='POST'){const copy=createProjectRecord({name:p.name+' copy',type:p.type,description:p.description,startCommand:p.startCommand,installCommand:p.installCommand,env:{...p.env},autoStart:false,spaFallback:p.spaFallback,template:'none'});fs.cpSync(projDir(p),projDir(copy),{recursive:true,filter:s=>!s.includes('node_modules')&&!s.includes(`${path.sep}.git`)});return sendJson(res,201,{project:publicProject(copy)});}
  if(sub==='/start'&&method==='POST')return sendJson(res,200,{project:publicProject(await startProject(p))});
  if(sub==='/stop'&&method==='POST')return sendJson(res,200,{project:publicProject(stopProject(p))});
  if(sub==='/restart'&&method==='POST'){stopProject(p);await new Promise(r=>setTimeout(r,600));return sendJson(res,200,{project:publicProject(await startProject(p))});}
  if(sub==='/install'&&method==='POST')return sendJson(res,200,runInstall(p));
  if(sub==='/logs'&&method==='GET')return sendJson(res,200,{logs:rt(p.id).logs,running:!!rt(p.id).proc,installing:rt(p.id).installing,exitCode:rt(p.id).exitCode});
  if(sub==='/command'&&method==='POST'){const b=await readJson(req);if(!String(b.command||'').trim())return err(res,400,'No command');return sendJson(res,200,await runCommand(p,String(b.command)));}
  if(sub==='/env'&&method==='GET')return sendJson(res,200,{env:p.env});
  if(sub==='/env'&&method==='PUT'){const b=await readJson(req);p.env=sanitizeEnv(b.env||{});p.updatedAt=new Date().toISOString();saveDb();return sendJson(res,200,{env:p.env});}
  if(sub==='/env/bulk'&&method==='POST'){const b=await readJson(req);p.env={...p.env,...parseEnvText(b.text)};saveDb();return sendJson(res,200,{env:p.env});}
  if(sub==='/domains'&&method==='POST'){const b=await readJson(req);let d=String(b.domain||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'');if(d.startsWith('www.'))d=d.slice(4);
   if(!validDomain(d))return err(res,400,'Invalid domain');
   if(db.projects.some(x=>(x.domains||[]).includes(d)))return err(res,400,'Domain already used by another project');
   p.domains.push(d);saveDb();return sendJson(res,200,{domains:p.domains,dns:{type:'CNAME',name:d,value:serviceHost(req)},note:'Also add this domain in Render dashboard (service → Settings → Custom Domains) so SSL works.'});}
  if(sub==='/domains'&&method==='DELETE'){const d=query.get('domain');p.domains=(p.domains||[]).filter(x=>x!==d);saveDb();return sendJson(res,200,{domains:p.domains});}
  if(sub==='/domains/verify'&&method==='GET'){const d=query.get('domain');const target=serviceHost(req);let cname=[],a=[],ok=false,detail='';
   try{cname=await dns.resolveCname(d);}catch{}
   try{a=await dns.resolve4(d);}catch{}
   let targetIps=[];try{targetIps=await dns.resolve4(target);}catch{}
   if(cname.some(c=>c.toLowerCase().replace(/\.$/,'')===target))ok=true;
   if(a.length&&targetIps.length&&a.some(ip=>targetIps.includes(ip)))ok=true;
   detail=ok?'DNS points here ✓':'Not pointing here yet (DNS can take minutes–hours). CNAME found: '+(cname.join(', ')||'none')+', A: '+(a.join(', ')||'none');
   return sendJson(res,200,{domain:d,ok,cname,a,target,detail,dns:{type:'CNAME',name:d,value:target}});}
  // files
  if(sub==='/files/tree'&&method==='GET')return sendJson(res,200,{tree:tree(projDir(p),projDir(p))});
  if(sub==='/files'&&method==='GET'){const rel=query.get('path')||'';const fp=safeJoin(projDir(p),rel);if(!fp||!fs.existsSync(fp))return err(res,404,'File not found');const st=fs.statSync(fp);if(st.isDirectory())return err(res,400,'Is a folder');
   if(st.size>2*1024*1024)return sendJson(res,200,{path:rel,size:st.size,tooBig:true,content:null});
   const buf=fs.readFileSync(fp);if(buf.includes(0))return sendJson(res,200,{path:rel,size:st.size,binary:true,content:null});
   return sendJson(res,200,{path:rel,size:st.size,content:buf.toString('utf8')});}
  if(sub==='/files'&&method==='POST'){const b=await readJson(req);const fp=safeJoin(projDir(p),b.path);if(!fp||fp===projDir(p))return err(res,400,'Bad path');fs.mkdirSync(path.dirname(fp),{recursive:true});fs.writeFileSync(fp,String(b.content??''));p.updatedAt=new Date().toISOString();saveDb();return sendJson(res,200,{ok:true,path:b.path});}
  if(sub==='/files/create'&&method==='POST'){const b=await readJson(req);const fp=safeJoin(projDir(p),b.path);if(!fp||fp===projDir(p))return err(res,400,'Bad path');if(fs.existsSync(fp))return err(res,400,'Already exists');
   if(b.kind==='folder')fs.mkdirSync(fp,{recursive:true});else{fs.mkdirSync(path.dirname(fp),{recursive:true});fs.writeFileSync(fp,'');}return sendJson(res,200,{ok:true});}
  if(sub==='/files/rename'&&method==='POST'){const b=await readJson(req);const from=safeJoin(projDir(p),b.from),to=safeJoin(projDir(p),b.to);if(!from||!to||from===projDir(p))return err(res,400,'Bad path');if(!fs.existsSync(from))return err(res,404,'Not found');if(fs.existsSync(to))return err(res,400,'Target exists');fs.mkdirSync(path.dirname(to),{recursive:true});fs.renameSync(from,to);return sendJson(res,200,{ok:true});}
  if(sub==='/files'&&method==='DELETE'){const rel=query.get('path')||'';const fp=safeJoin(projDir(p),rel);if(!fp||fp===projDir(p))return err(res,400,'Bad path');fs.rmSync(fp,{recursive:true,force:true});return sendJson(res,200,{ok:true});}
  if(sub==='/files/upload'&&method==='POST'){const b=await readJson(req);const files=Array.isArray(b.files)?b.files:[];let total=0;
   for(const f of files){const buf=Buffer.from(String(f.contentBase64||''),'base64');total+=buf.length;if(total>25*1024*1024)return err(res,413,'Upload over 25MB total');}
   for(const f of files){const fp=safeJoin(projDir(p),f.path);if(!fp)continue;fs.mkdirSync(path.dirname(fp),{recursive:true});fs.writeFileSync(fp,Buffer.from(String(f.contentBase64||''),'base64'));}
   return sendJson(res,200,{ok:true,count:files.length});}
  if(sub==='/files/download'&&method==='GET'){const rel=query.get('path')||'';const fp=safeJoin(projDir(p),rel);if(!fp||!fs.existsSync(fp)||fs.statSync(fp).isDirectory())return err(res,404,'Not found');
   res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${path.basename(fp)}"`});fs.createReadStream(fp).pipe(res);return;}
 }
 return err(res,404,'Unknown API route');
}

const server=http.createServer(async(req,res)=>{
 security(res);
 try{
  const parsed=new URL(req.url,'http://x');const pathname=parsed.pathname;
  if(pathname==='/health'||pathname==='/__host_health')return sendJson(res,200,{ok:true,version:VERSION,projects:db.projects.length,running:db.projects.filter(p=>rt(p.id).proc).length});
  // custom domain serving
  const host=hostOf(req);const match=projectForHost(host);
  const panelHost=serviceHost(req);
  if(match&&host!==panelHost){
   if(match.isWww&&match.project.redirectWww){res.writeHead(301,{Location:`https://${match.domain}${req.url}`});res.end();return;}
   return serveProject(req,res,match.project,decodeURIComponent(pathname),parsed.search);
  }
  if(pathname.startsWith('/api/'))return await handleApi(req,res,pathname,parsed.searchParams);
  const sm=pathname.match(/^\/s\/([a-z0-9-]+)(\/.*)?$/);
  if(sm){const p=db.projects.find(x=>x.slug===sm[1]);if(!p){res.writeHead(404,{'Content-Type':'text/html'});res.end('<h1>404</h1><p>No such project.</p>');return;}
   if(!sm[2]){res.writeHead(301,{Location:'/s/'+p.slug+'/'});res.end();return;}
   return serveProject(req,res,p,decodeURIComponent(sm[2]),parsed.search);}
  // panel static
  const file=pathname==='/'?'index.html':pathname.slice(1);
  const fp=safeJoin(PUBLIC_DIR,file);
  if(fp&&fs.existsSync(fp)&&fs.statSync(fp).isFile())return serveStaticFile(res,fp,false,PUBLIC_DIR);
  // SPA fallback for panel routes
  return serveStaticFile(res,path.join(PUBLIC_DIR,'index.html'),false,PUBLIC_DIR);
 }catch(e){console.error(e);if(!res.headersSent)err(res,e.code||500,e.message||'Server error');}
});
server.listen(PORT,()=>{console.log(`Commandor Host v${VERSION} on :${PORT} data=${DATA_DIR}`);
 for(const p of db.projects){if(p.autoStart&&p.type!=='static'){startProject(p).then(()=>console.log('autostart',p.slug)).catch(e=>console.error('autostart fail',p.slug,e.message));}}
});
process.on('SIGTERM',()=>{for(const p of db.projects)stopProject(p);process.exit(0);});
