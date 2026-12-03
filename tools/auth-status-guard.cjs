const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/lib/useAuthState.ts'),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const cells=[],effects=[],snapshots=[];let cursor=0,pending=[],listener;
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
const react={
 useState(value){const i=cursor++;if(!(i in cells))cells[i]=value;return[cells[i],next=>{cells[i]=typeof next==='function'?next(cells[i]):next;}];},
 useCallback(fn){cursor++;return fn;},
 useEffect(fn,deps){const i=cursor++;if(!same(effects[i]?.deps,deps))pending.push(()=>{effects[i]?.cleanup?.();effects[i]={deps,cleanup:fn()};});}
};
const auth={currentUser:null};let getToken=async()=>({claims:{role:'instructor'}});
const sdk={onIdTokenChanged:(_,fn)=>{listener=fn;return()=>{};},getIdTokenResult:u=>getToken(u)};
const db={doc:(_,collection,uid)=>({collection,uid}),onSnapshot:(ref,success,error)=>{const s={ref,success,error,active:true};snapshots.push(s);return()=>s.active=false;}};
const exportsObject={};
new Function('require','exports','console',code)(name=>name==='react'?react:name==='./firebase'?{auth,db:{}}:name==='firebase/auth'?sdk:db,exportsObject,{error(){}});
function render(){cursor=0;pending=[];const value=exportsObject.useAuthState();pending.forEach(fn=>fn());return value;}
async function event(user){auth.currentUser=user;await listener(user);}
function approve(){snapshots.at(-1).success({exists:()=>true,data:()=>({status:'approved'})});}
(async()=>{
 render();const instructor={uid:'instructor'};await event(instructor);let state=render();assert.equal(state.statusLoading,true);approve();state=render();assert.equal(state.statusLoading,false);assert.equal(state.isApprovedInstructor,true);
 const count=snapshots.length;await event(instructor);state=render();assert.equal(state.statusLoading,true,'refresh waits for its own approval snapshot');assert.equal(snapshots.length,count+1,'same User object and same role resubscribe');approve();assert.equal(render().statusLoading,false,'same-user refresh resolves');
 let resolveOld;const old={uid:'old'},next={uid:'next'};getToken=u=>u===old?new Promise(r=>resolveOld=r):Promise.resolve({claims:{role:'player'}});
 auth.currentUser=old;const slow=listener(old);await event(next);resolveOld({claims:{role:'admin'}});await slow;state=render();assert.equal(state.user,next);assert.equal(state.role,'player','stale token cannot grant old account role');
 getToken=async()=>{throw Error('offline');};await event({uid:'failed'});state=render();assert.equal(state.loading,false,'failed token lookup resolves');assert.equal(state.role,'player');
 console.log('PASS Newsvendor permissions: same-user token refresh resolves, approval readiness waits, stale account token ignored, failed token lookup denies without hanging.');
})().catch(error=>{console.error(error);process.exitCode=1;});
