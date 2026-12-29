import test from 'node:test'
import assert from 'node:assert/strict'
import {solve} from './public/engine.js'
process.env.DB=':memory:'
const {change}=await import('./server.js')
function setup(){
  const r={roles:[{min:1},{min:1}],pledges:[],version:0}
  const act=(action,owner,role,needs)=>change(r,{version:r.version,action,name:owner,role,needs},owner)
  act('join','a',0,[0,1])
  act('join','b',1,[1,0])
  return {r,act}
}
test('a mutual agreement is feasible before confirmation',()=>{
  const {r}=setup()
  assert.deepEqual(solve(r).cycle,[true,true])
  assert.equal(solve(r).ready,true)
  assert.equal(solve(r).active,false)
})
test('shortfalls propagate through a loop',()=>{
  const {r}=setup()
  r.pledges[0].needs[1]=2
  assert.deepEqual(solve(r).eligible,[0,0])
  assert.deepEqual(solve(r).gaps,[0,1])
})
test('withdrawal revokes consent',()=>{
  const {r,act}=setup()
  act('confirm','a')
  assert.equal(solve(r).active,false)
  act('confirm','b')
  assert.equal(solve(r).active,true)
  act('withdraw','b')
  assert.equal(solve(r).confirmed,0)
  assert.throws(()=>act('confirm','a'))
})
test('reject impersonation, duplicate, stale and invalid pledges',()=>{
  const {r,act}=setup()
  assert.throws(()=>act('confirm','x'))
  assert.throws(()=>act('join','a',0,[0,0]))
  assert.throws(()=>act('join','c',0,[-1,0]))
  assert.throws(()=>change(r,{action:'withdraw',version:1},'a'))
})
test('a waiting volunteer does not block a feasible subset',()=>{
  const {r,act}=setup()
  act('join','c',1,[5,0])
  assert.equal(solve(r).ready,true)
  assert.throws(()=>act('confirm','c'))
})
test('two independent clients can share, confirm and reopen a room',async t=>{
  const {server}=await import('./server.js')
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  for(const file of ['/','/style.css','/app.js','/engine.js']){
    const response=await fetch(origin+file)
    assert.equal(response.status,200)
    await response.text()
  }
  const a=crypto.randomUUID(),b=crypto.randomUUID()
  let id='new'
  async function api(key,data){
    const response=await fetch(origin+'/api/'+id,{
      method:data?'POST':'GET',headers:{'Content-Type':'application/json','X-Room-Key':key},
      body:JSON.stringify(data)})
    assert.equal(response.status,200)
    return response.json()
  }
  id=(await api(a,{title:'Study group',roles:[{name:'Tutor',min:1},{name:'Student',min:1}]})).id
  await api(a,{action:'join',version:0,name:'A',role:0,needs:[0,1]})
  const plan=await api(b,{action:'join',version:1,name:'B',role:1,needs:[1,0]})
  assert.equal(plan.pledges[0].mine,false)
  assert.equal(plan.pledges[1].mine,true)
  assert.equal(plan.pledges[0].owner,undefined)
  await api(a,{action:'confirm',version:2})
  await api(b,{action:'confirm',version:2})
  assert.ok(solve(await api(a)).active)
  await api(a,{action:'withdraw',version:2})
  assert.equal(solve(await api(b)).ready,false)
})
