'use strict';
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const PORT=19000+Math.floor(Math.random()*500);
const DATA=fs.mkdtempSync(path.join(os.tmpdir(),'ch-test-'));
const base=`http://127.0.0.1:${PORT}`;
let cookie='',pass=0,fail=0;
function check(name,cond,extra=''){if(cond){pass++;console.log('PASS',name);}else{fail++;console.log('FAIL',name,extra);}}
function req(method,p,body,headers={}){
 return new Promise((resolve,reject)=>{
  const data=body?JSON.stringify(body):null;
  const r=http.request(base+p,{method,headers:{'Content-Type':'application/json',Cookie:cookie,...headers}},res=>{
   let b='';res.on('data',c=>b+=c);res.on('end',()=>{let j=null;try{j=JSON.parse(b);}catch{}resolve({status:res.statusCode,headers:res.headers,body:b,json:j});});
  });r.on('error',reject);if(data)r.write(data);r.end();
 });
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const srv=spawn('node',[path.join(__dirname,'..','server.js')],{env:{...process.env,PORT:String(PORT),DATA_DIR:DATA,SERVICE_HOST:'panel.example.com'},stdio:['ignore','pipe','pipe']});
 srv.stderr.on('data',d=>process.stderr.write('[srv] '+d));
 try{
  for(let i=0;i<50;i++){try{const h=await req('GET','/health');if(h.status===200)break;}catch{}await sleep(200);}
  let h=await req('GET','/health');check('health',h.status===200&&h.json.ok&&h.json.version==='1.0.0',h.body);
  let guard=await req('GET','/api/projects');check('auth guard 401',guard.status===401);
  let st=await req('GET','/api/auth/status');check('needs setup',st.json.needsSetup&&st.json.setupOpen);
  let setup=await req('POST','/api/auth/setup',{username:'admin',password:'secret123'});
  check('setup',setup.status===200,setup.body);
  cookie=(setup.headers['set-cookie']||[''])[0].split(';')[0];
  check('session cookie',cookie.startsWith('ch_session='));
  let login=await req('POST','/api/auth/login',{username:'admin',password:'secret123'});
  check('login',login.status===200);
  cookie=(login.headers['set-cookie']||[''])[0].split(';')[0];
  let bad=await req('POST','/api/auth/login',{username:'admin',password:'wrong'});
  check('bad login 401',bad.status===401);
  // static project
  let c=await req('POST','/api/projects',{name:'My Site',type:'static',envText:'PUBLIC_NAME=HelloWorld\nSECRET_KEY=do-not-leak'});
  check('create static',c.status===201,c.body);
  const site=c.json.project;check('slug',site.slug==='my-site',site.slug);
  let w=await req('POST',`/api/projects/${site.id}/files`,{path:'index.html',content:'<h1>hi static</h1>'});
  check('write file',w.status===200,w.body);
  let page=await req('GET','/s/my-site/');check('serve static',page.status===200&&page.body.includes('hi static'),page.body);
  let envjs=await req('GET','/s/my-site/__env.js');
  check('PUBLIC_ in __env.js',envjs.body.includes('HelloWorld'),envjs.body);
  check('secret NOT leaked',!envjs.body.includes('do-not-leak'),envjs.body);
  let tree=await req('GET',`/api/projects/${site.id}/files/tree`);
  check('file tree',JSON.stringify(tree.json).includes('index.html'));
  let up=await req('POST',`/api/projects/${site.id}/files/upload`,{files:[{path:'up.txt',contentBase64:Buffer.from('uploaded!').toString('base64')}]});
  check('upload',up.status===200,up.body);
  let upPage=await req('GET','/s/my-site/up.txt');check('serve uploaded',upPage.body==='uploaded!');
  let trav=await req('GET',`/api/projects/${site.id}/files?path=${encodeURIComponent('../../db.json')}`);
  check('path traversal blocked',trav.status===404||trav.status===400,String(trav.status));
  // node project with env
  let nc=await req('POST','/api/projects',{name:'Node App',type:'node',env:{GREETING:'from-env-42'}});
  check('create node',nc.status===201,nc.body);
  const node=nc.json.project;
  await req('POST',`/api/projects/${node.id}/files`,{path:'server.js',content:"require('http').createServer((q,s)=>s.end('greeting='+process.env.GREETING)).listen(process.env.PORT,'127.0.0.1');"});
  let start=await req('POST',`/api/projects/${node.id}/start`);
  check('start node',start.status===200&&start.json.project.running,start.body);
  let proxied=null;
  for(let i=0;i<30;i++){proxied=await req('GET','/s/node-app/');if(proxied.body.includes('from-env-42'))break;await sleep(300);}
  check('proxy + env injected',proxied.body.includes('greeting=from-env-42'),proxied.body);
  let logs=await req('GET',`/api/projects/${node.id}/logs`);check('logs',Array.isArray(logs.json.logs));
  let cmd=await req('POST',`/api/projects/${node.id}/command`,{command:'echo cmd-works'});
  check('run command',cmd.json.output.includes('cmd-works'),cmd.body);
  // custom domain
  let dom=await req('POST',`/api/projects/${site.id}/domains`,{domain:'mysite.example.org'});
  check('add domain',dom.status===200&&dom.json.dns.value==='panel.example.com',dom.body);
  let viaDomain=await req('GET','/',null,{Host:'mysite.example.org'});
  check('custom domain serves project',viaDomain.body.includes('hi static'),viaDomain.body);
  let viaWww=await req('GET','/',null,{Host:'www.mysite.example.org'});
  check('www variant serves',viaWww.body.includes('hi static'));
  let dupDom=await req('POST',`/api/projects/${node.id}/domains`,{domain:'mysite.example.org'});
  check('duplicate domain rejected',dupDom.status===400);
  // python template sanity (create only, not start — python3 may exist; try start)
  let pc=await req('POST','/api/projects',{name:'Py App',type:'python'});
  check('create python',pc.status===201);
  // duplicate + delete
  let dup=await req('POST',`/api/projects/${site.id}/duplicate`);
  check('duplicate',dup.status===201&&dup.json.project.slug!==site.slug,dup.body);
  let del=await req('DELETE',`/api/projects/${node.id}`);
  check('delete project',del.status===200);
  let gone=await req('GET','/s/node-app/');check('deleted project 404',gone.status===404);
  let status=await req('GET','/api/status');check('status',status.json.version==='1.0.0'&&status.json.projects>=3,status.body);
  let panel=await req('GET','/');check('panel html',panel.body.includes('Commandor Host'));
 }catch(e){fail++;console.error('ERROR',e);}
 finally{srv.kill('SIGTERM');await sleep(400);try{srv.kill('SIGKILL');}catch{}fs.rmSync(DATA,{recursive:true,force:true});}
 console.log(`\n${pass} passed, ${fail} failed`);
 process.exit(fail?1:0);
})();
