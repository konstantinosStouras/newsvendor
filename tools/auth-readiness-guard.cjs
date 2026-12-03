const fs=require('node:fs'),assert=require('node:assert/strict');
const ts=require('typescript');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/lib/useEnsureAuth.ts'),'utf8');
let calls=0,release,callback;
const auth={currentUser:null,authStateReady:()=>Promise.resolve()};
const sdk={browserSessionPersistence:{},setPersistence:async()=>{},onAuthStateChanged:(_,fn)=>{callback=fn;return()=>{};},signInAnonymously:async()=>{calls++;await new Promise(r=>release=r);auth.currentUser={uid:'anon'};return {user:auth.currentUser};}};
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const result={};new Function('require','exports',compiled)(name=>name==='react'?{useEffect:fn=>fn()}:name==='./firebase'?{auth}:sdk,result);
(async()=>{
  result.useEnsureAuth();callback(null);
  const joins=Array.from({length:100},()=>result.ensureAuth());
  await new Promise(r=>setImmediate(r));assert.equal(calls,1);
  const login=result.ensureAuth().then(()=>{auth.currentUser={uid:'instructor'};});
  release();await Promise.all([...joins,login]);assert.equal(auth.currentUser.uid,'instructor');
  assert.equal((await result.ensureAuth()).uid,'instructor');assert.equal(calls,1);
  assert.ok(source.includes('persistenceReady = null'));
  console.log('PASS Newsvendor auth: 100 simultaneous calls share one anonymous login; instructor login follows it and stays active; existing identity preserved.');
})().catch(error=>{console.error(error);process.exitCode=1;});
