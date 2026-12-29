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

import {serialize} from './public/sync.js'
test('silent extra pledge cannot veto a working group or reset earlier approvals',()=>{
  const {r,act}=setup()
  act('confirm','a')
  act('join','extra',1,[0,0])
  act('confirm','b')
  const state=solve(r)
  assert.equal(state.active,true)
  assert.equal(state.confirmed,2)
  assert.equal(state.ids.length,3)
  act('withdraw','extra')
  assert.equal(solve(r).active,true)
})
test('a silent participant cannot supply a condition for a yes vote',()=>{
  const {r,act}=setup()
  act('join','extra',1,[0,0])
  r.pledges[0].needs=[0,2]
  act('confirm','a')
  act('confirm','b')
  assert.equal(solve(r).ready,true)
  assert.equal(solve(r).active,false)
  assert.deepEqual(solve(r).byRole,[0,0])
  act('confirm','extra')
  assert.equal(solve(r).active,true)
})
test('only the room creator may remove a pledge and the creator key is private',async()=>{
  const store=memory(), host=crypto.randomUUID(), guest=crypto.randomUUID()
  const initial=await (await call(store,host,'new',{title:'Crew',roles:[{name:'A',min:1},{name:'B',min:1}]})).json()
  const {id}=initial
  assert.equal(initial.organizer,undefined)
  const plan=await (await call(store,guest,id,{action:'join',role:1,name:'G',version:0,needs:[0,0]})).json()
  assert.equal(plan.organizer,undefined)
  assert.equal(plan.canRemove,false)
  const remove={action:'remove',target:plan.pledges[0].id,version:1}
  assert.equal((await call(store,guest,id,remove)).ok,false)
  const final=await (await call(store,host,id,remove)).json()
  assert.equal(final.canRemove,true)
  assert.equal(final.pledges.length,0)
})
test('confirm waits for slow poll, preserves reviewed version and runs once',async()=>{
  const gate=Promise.withResolvers()
  const events=[]
  const run=serialize(async action=>{
    events.push(action||'poll')
    if(!action)await gate.promise
  })
  const read=run()
  const write=run({action:'confirm',version:3})
  await run()
  assert.deepEqual(events,['poll'])
  gate.resolve()
  await Promise.all([read,write])
  assert.deepEqual(events,['poll',{action:'confirm',version:3}])
})
test('a rejected poll cannot swallow a queued withdrawal',async()=>{
  const run=serialize(async action=>{
    if(!action)throw Error('offline')
    return action
  })
  const poll=assert.rejects(run(),/offline/)
  const write=run('withdraw')
  await poll
  assert.equal(await write,'withdraw')
})
test('compare eligibility and consent against exhaustive subset search',()=>{
  // Three pledges, two roles, every combination of yes/no and 0..2
  // required members of the opposite role. Includes unsupported cycles.
  for(let code=0;code<216;code++){
    const roles=[{min:1},{min:1}]
    const pledges=[0,1,2].map(id=>{
      const v=Math.floor(code/(6**id))%6
      return {id,role:id%2,needs:id%2?[v%3,0]:[0,v%3],yes:v>=3}
    })
    const state=solve({roles,pledges})
    for(const approved of [false,true]){
      let best=[]
      for(let mask=0;mask<8;mask++){
        const subset=pledges.filter(p=>mask & (1<<p.id))
        const counts=roles.map((_,i)=>subset.filter(p=>p.role===i).length)
        if(subset.length>best.length && subset.every(p=>
          (!approved||p.yes) && p.needs.every((n,i)=>counts[i]>=n)))best=subset
      }
      assert.deepEqual(approved?state.acceptedIds:state.ids,best.map(p=>p.id))
      assert.equal(approved?state.active:state.ready,roles.every((_,i)=>best.some(p=>p.role===i)))
    }
  }
})
