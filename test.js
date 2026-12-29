import test from 'node:test'
import assert from 'node:assert/strict'
import {solve} from './supabase/functions/quorum-rooms/engine.js'
import {change} from './supabase/functions/quorum-rooms/model.js'
import {handle} from './supabase/functions/quorum-rooms/handler.js'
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
function memory(){
  let row
  return {
    create(plan){row={revision:0,data:structuredClone(plan)}},
    get(id){if(id===row?.data.id)return structuredClone(row)},
    save(plan,revision){
      if(revision!==row.revision)return false
      row={data:structuredClone(plan), revision:revision+1}
      return true
    }
  }
}
const call=(store,key,id,data)=>handle(new Request('https://example.org/',{
  method:'POST',headers:{'X-Room-Key':key},body:JSON.stringify({id,data})
}),store)
test('two independent clients can share, confirm concurrently and reopen a room',async ()=>{
  const store=memory()
  const a=crypto.randomUUID(),b=crypto.randomUUID()
  let id='new'
  async function api(key,data){
    const response=await call(store,key,id,data)
    assert.ok(response.ok)
    return response.json()
  }
  id=(await api(a,{title:'Study group',roles:[{name:'Tutor',min:1},{name:'Student',min:1}]})).id
  await api(a,{action:'join',version:0,name:'A',role:0,needs:[0,1]})
  const plan=await api(b,{action:'join',version:1,name:'B',role:1,needs:[1,0]})
  assert.equal(plan.pledges[0].mine,false)
  assert.equal(plan.pledges[1].mine,true)
  assert.equal(plan.pledges[0].owner,undefined)
  await Promise.all([a,b].map(k=>api(k,{action:'confirm',version:2})))
  assert.ok(solve(await api(a)).active)
  await api(a,{action:'withdraw',version:2})
  assert.equal(solve(await api(b)).ready,false)
})
test('malformed keys and oversized payloads fail before accessing storage',async()=>{
  assert.equal((await call(null,'fake','new',{})).status,401)
  assert.equal((await call(null,crypto.randomUUID(),'new',{name:'a'.repeat(9000)})).status,413)
})
test('stale revision cannot silently overwrite another pledge',async()=>{
  const store=memory()
  const a=crypto.randomUUID()
  const res=await call(store,a,'new',{title:'Test',roles:[{name:'Crew',min:1},{name:'Host',min:1}]})
  const {id}=await res.json()
  store.save=()=>false
  assert.equal((await call(store,a,id,{action:'join',name:'A',needs:[0,0],role:0,version:0})).status,409)
  assert.equal(store.get(id).data.pledges.length,0)
})
