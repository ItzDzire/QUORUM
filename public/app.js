import {serialize} from './sync.js'
import {endpoint} from './config.js'
import {solve} from './engine.js'
const $ = s=>document.querySelector(s)
const esc = value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const dialog=$('dialog')
const demo=!location.hash.slice(1)
let room, simulation, timer, saving=0
const id=location.hash.slice(1)
onhashchange=()=>location.reload()

function sample(){
  const roles=['Students','Instructor','Society','Venue'].map((name,i)=>({name,min:i?1:30}))
  const pledges=[]
  function add(name,role,needs){pledges.push({id:pledges.length,name,role,needs})}
  for(let i=1;i<=29;i++)add('Student '+i,0,[0,0,1,0])
  add('Professor',1,[30,0,0,0])
  add('Certificate team',2,[0,1,0,0])
  add('Room coordinator',3,[25,0,0,0])
  return {title:'Cybersecurity workshop',roles,pledges}
}

function notify(message){
  $('#notice').textContent=message
  clearTimeout(timer)
  timer=setTimeout(()=>$('#notice').textContent='',3500)
}
async function api(path,data){
  if(!endpoint)throw Error('Shared rooms are not connected yet.')
  if(path!=='new' && !/^[a-f0-9-]{36}$/.test(path))throw Error('Invalid room link')
  const key='quorum-'+path
  const deviceKey=path==='new'?crypto.randomUUID():(localStorage.getItem(key)||crypto.randomUUID())
  if(path!=='new')localStorage.setItem(key,deviceKey)
  const res=await fetch(endpoint,{
    method:'POST',
    headers:{'Content-Type':'application/json','X-Room-Key':deviceKey},
    body:JSON.stringify({id:path,data}),
    signal:AbortSignal.timeout(18000)
  })
  const result=await res.json()
  if(!res.ok)throw Error(result.error||'Cannot access this room. Try again.')
  if(path==='new')localStorage.setItem('quorum-'+result.id,deviceKey)
  return result
}
const sync=serialize(async data=>{
  try{
    const next=await api(id,data)
    if(simulation)return
    if(JSON.stringify(next)!==JSON.stringify(room)){room=next;render()}
    $('#sync').textContent='Shared room · Syncing every 3s'
  }catch(e){
    if(!room)$('#app').textContent=e.message
    else $('#sync').textContent='Sync interrupted · Retrying'
    if(data)throw e
  }
})
async function refresh(data){
  if(simulation)return
  if(data)saving++
  try { await sync(data) }
  finally { if(data)saving-- }
}
function modal(title,html,action,save){
  $('#fields').innerHTML='<h2>'+esc(title)+'</h2>'+html
  $('#error').textContent=''
  $('#submit').hidden=!action
  $('#submit').textContent=action||''
  $('form').onsubmit=async e=>{
    e.preventDefault()
    if(!action)return
    $('#submit').disabled=true
    try{await save(new FormData(e.target));dialog.close()}
    catch(err){$('#error').textContent=err.message}
    finally{$('#submit').disabled=false}
  }
  dialog.showModal()
}
$('#cancel').onclick=()=>dialog.close()
$('#help').onclick=()=>modal('Nobody has to go first.',`
<p>Choose a role and say what you need from the group. An arrow points to a role you depend on. Select a node to inspect the pledges.</p>
<h3>Can we do this together?</h3><p>QUORUM starts with everyone and repeatedly removes pledges with unmet conditions. A loop can survive when all its members can act together.</p>
<h3>Who gives the final yes?</h3><p>Only people who confirm count towards the final plan. Their group must satisfy its own terms and every role minimum. An extra person can stay silent. Your approval stays valid unless your conditions become impossible. The room creator can remove a pledge.</p>`)
if(!endpoint)$('#create').hidden=true
$('#create').onclick=()=>{
  const pair=()=>'<div class="pair"><input required name="role" maxlength="16" aria-label="Role" placeholder="Role name"><input required aria-label="Minimum" type="number" min="1" max="500" name="min" value="1"></div>'
  modal('New initiative',`<label>Title<input required maxlength="70" name="title" placeholder="Saturday study circle"></label>
  <p>Roles and minimum people per role</p><div id="roles">${pair()+pair()}</div>
  <button type="button" id="add">＋ Role</button><button type="button" id="less">− Role</button>
  <p>Anyone with the room link can see the pledges. Use aliases and avoid sensitive details.</p>`,'Create room',async f=>{
    const roles=f.getAll('role').map((name,i)=>({name,min:+f.getAll('min')[i]}))
    location.hash=(await api('new',{title:f.get('title'),roles})).id
  })
  $('#add').onclick=()=>{if($('#roles').children.length<6)$('#roles').insertAdjacentHTML('beforeend',pair())}
  $('#less').onclick=()=>{if($('#roles').children.length>2)$('#roles').lastChild.remove()}
}
function join(){
  const version=room.version
  modal('Your commitment',`<label>Display alias<input name="alias" required maxlength="24"></label>
  <label>My role<select name="role">${room.roles.map((r,i)=>`<option value="${i}">${esc(r.name)}</option>`).join('')}</select></label>
  <p>I’ll join if these minimums are met, including myself. Zero means no condition.</p>
  ${room.roles.map(r=>`<div class="pair"><label>${esc(r.name)}</label><input aria-label="${esc(r.name).replaceAll('"','&quot;')}" type="number" name="need" min="0" max="500" required value="0"></div>`).join('')}
  <p>Your approval depends on role counts. New volunteers can join without resetting it. Your alias and terms are visible to everyone with this link.</p>`,'Pledge',f=>refresh({action:'join',version,name:f.get('alias'),role:+f.get('role'),needs:f.getAll('need').map(Number)}))
}
function graph(roles,s){
  const positions=roles.map((_,i)=>{
    const angle=i*2*Math.PI/roles.length
    return [300-205*Math.cos(angle),175-130*Math.sin(angle)]
  })
  let lines='',nodes=''
  roles.forEach((r,i)=>{
    const [x,y]=positions[i]
    s.edges[i].forEach((n,j)=>{
      if(!n)return
      const [u,v]=positions[j]
      const d=Math.hypot(u-x,v-y)||1
      const cx=(x+u)/2+44*(v-y)/d,cy=(y+v)/2-44*(u-x)/d
      const t=1/Math.max(Math.abs(cx-u)/89,Math.abs(cy-v)/38)
      const path=i===j?`M${x-45} ${y} c-120 95 120 95 95 36`:
        `M${x} ${y} Q${cx} ${cy} ${u+(cx-u)*t} ${v+(cy-v)*t}`
      lines+=`<path class="flow" d="${path}" stroke="${s.total[j]<n?'#ffd188':'#ac94ff'}" stroke-width="2.5" fill="none" marker-end="url(#arrow)"/>`
    })
    const color=s.gaps[i]?'#ffd188':s.eligible[i]>=r.min?'#73e2c1':'#bfaaff'
    nodes+=`<g class="node" role="button" tabindex="0" data-index="${i}" transform="translate(${x} ${y})">
      <rect x="-84" y="-33" width="168" height="66" rx="14" fill="#222032" stroke="${color}" stroke-width="1.7"/>
      <text fill="white" text-anchor="middle" font-size="${r.name.length>12?14:18}" font-weight="600" y="-4">${esc(r.name)}</text>
      <text fill="${color}" text-anchor="middle" font-size="16" y="20">${s.total[i]} / ${r.min} pledged</text></g>`
  })
  return `<svg viewBox="0 0 600 370"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#ded6ff"/></marker></defs>${lines+nodes}</svg>`
}
function render(){
  const plan=simulation||room
  const {roles,pledges}=plan
  const s=solve(plan)
  const me=pledges.find(p=>p.mine)
  const gaps=roles.flatMap((r,i)=>s.gaps[i]?[esc(r.name)+' +'+s.gaps[i]]:[])
  const loop=roles.filter((_,i)=>s.cycle[i]).map(r=>esc(r.name))
  const button=(key,label,primary=false)=>`<button id="${key}" class="${primary?'primary':''}">${label}</button>`
  const action=simulation?'':demo?
    (s.ready?(s.active?'':button('approve','Simulate all confirmations',true)+' '+button('silent','Try one silent extra student')):button('last','Add the 30th student →',true)):
    !me&&!s.active?button('join','Make a commitment',true):
    me&&s.ready&&s.ids.includes(me.id)&&!me.yes?button('confirm','Confirm my pledge',true):''
  const needs=p=>p.needs.flatMap((n,j)=>n?[n+' × '+esc(roles[j].name)]:[]).join(' + ')||'No conditions'
  const item=p=>`<div class="entry row"><div><strong>${esc(p.name)}${p.mine?' (you)':''}</strong> · ${esc(roles[p.role].name)}<p>${needs(p)}</p></div>
    <small>${s.acceptedIds.includes(p.id)?'✓ Confirmed':p.yes?'Yes · awaiting others':s.ids.includes(p.id)?'Eligible':'Waiting'}</small>
    ${plan.canRemove&&!simulation&&!p.mine?'<button data-remove="'+p.id+'">Remove</button>':''}</div>`
  $('#app').innerHTML=`
    <div class="row"><b id="sync">${simulation?'Simulation · Changes are temporary':demo?(endpoint?'Interactive demo · Sample data':'Workshop demo · Shared rooms offline'):'Shared room · Syncing every 3s'}</b>
    <div>${simulation?button('exit','Exit simulation'):button('simulate','What if?')+' '+(demo?button('reset','↻ Reset'):button('invite','Copy invite link'))}</div></div>
    <h1>${esc(plan.title)}</h1>
    <p>${demo?'Students want certificates. The society needs an instructor. The instructor needs 30 students.':'The people who confirm must meet each role minimum and their own conditions together.'}</p>
    <div class="grid"><section class="map">
    <div class="row"><h2>Dependency map</h2><span class="badge">${loop.length?'Circular dependency':'No cycles'}</span></div>
    ${graph(roles,s)}
    <small>Arrows point to required roles. Select a role to see its terms.</small></section>
    <section class="panel"><b>Agreement status</b>
    <h2 class="${s.ready?'good':'wait'}">${s.active?'Plan confirmed':s.ready?'Ready to confirm':'Waiting for pledges'}</h2>
    <p>${s.active?'The confirmed group meets every requirement.':s.ready?'The pledges can work together. Only a group that meets its own conditions counts as confirmed.': 'Extra volunteers needed to include everyone'}</p>
    ${!s.ready&&gaps.length?'<strong class="wait">'+gaps.join(' · ')+'</strong>':''}
    ${roles.map((r,i)=>`<div class="entry row"><strong>${esc(r.name)}</strong><div class="row">${simulation?`<button data-minus="${i}" aria-label="Remove one from role ${i+1}">−</button>`:''}<span>${s.byRole[i]} confirmed · ${s.eligible[i]} eligible</span>${simulation?`<button data-plus="${i}" aria-label="Add one to role ${i+1}">+</button>`:''}</div></div>`).join('')}
    <p aria-live="polite">${s.confirmed} confirmed · ${pledges.length} pledged</p>
    ${s.active&&s.confirmed<pledges.length?'<p class="good">The plan can go ahead without the remaining pledges.</p>':''}
    ${demo&&s.ready&&!s.active&&!simulation?'<small>Try adding a 31st student who never replies. The other 30 still meet the minimum.</small>':''}
    ${simulation?'<small>+ adds an unconditional pledge. − removes the latest pledge in that role.</small>':action}
    ${me&&!simulation?button('withdraw','Withdraw'):''}</section></div>
    <section><div class="row"><h2>Commitments</h2><span class="badge">${pledges.length} pledges</span></div>
    ${pledges.length?'':'<p>Make the first pledge, then share the room link.</p>'}
    ${[...pledges].reverse().slice(0,4).map(item).join('')}
    ${pledges.length>4?`<details><summary>View ${pledges.length-4} earlier pledges</summary>${pledges.slice(0,-4).map(item).join('')}</details>`:''}
    </section><footer class="row"><a href="/">Workshop demo</a><a href="https://github.com/ItzDzire/QUORUM">Source on GitHub ↗</a></footer>`
  function on(key,fn){
    const el=$('#'+key)
    if(el)el.onclick=async()=>{try{await fn()}catch(e){notify(e.message)}}
  }
  on('simulate',()=>{if(saving)return notify('Saving your change…');simulation=structuredClone(room);render()})
  on('exit',()=>{simulation=null;render();if(!demo)refresh()})
  on('reset',()=>{room=sample();render()})
  on('last',()=>{room.pledges.push({...room.pledges[0],id:32,name:'Student 30'});render()})
  on('approve',()=>{pledges.forEach(p=>p.yes=true);render()})
  on('silent',()=>{
    pledges.forEach(p=>p.yes=true)
    pledges.push({...pledges[0],id:33,name:'Student 31 (no reply)',yes:false})
    render()
  })
  on('join',join)
  on('invite',async()=>{try{await navigator.clipboard.writeText(location.href);notify('Invite link copied')}catch{prompt('Copy this room link',location.href)}})
  on('confirm',()=>refresh({action:'confirm',version:plan.version}))
  on('withdraw',()=>{if(window.confirm('Withdraw your pledge and recalculate the plan?'))return refresh({action:'withdraw',version:plan.version})})
  for(const node of document.querySelectorAll('.node')){
    const i=+node.dataset.index
    node.onclick=()=>modal(roles[i].name,`<p>Minimum ${roles[i].min} · ${s.eligible[i]} eligible</p>${s.cycle[i]?'<p>This role is in a dependency loop.</p>':''}`+pledges.filter(p=>p.role===i).map(item).join(''))
    node.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();node.onclick()}}
  }
  for(const el of document.querySelectorAll('[data-plus],[data-minus]'))el.onclick=()=>{
    if(el.dataset.plus!==undefined)pledges.push({id:crypto.randomUUID(),role:+el.dataset.plus,name:'Extra volunteer',needs:roles.map(()=>0)})
    else{
      const i=pledges.findLastIndex(p=>p.role===+el.dataset.minus)
      if(i<0)return
      pledges.splice(i,1)
    }
    const eligible=new Set(solve(plan).ids)
    for(const p of pledges)if(!eligible.has(p.id))p.yes=false
    render()
  }
}
document.addEventListener('click',async e=>{
  const target=e.target.closest('[data-remove]')?.dataset.remove
  if(!target||simulation||!room.canRemove)return
  const pledge=room.pledges.find(p=>p.id===target)
  if(!pledge||!window.confirm('Remove the pledge from '+pledge.name+'?'))return
  dialog.close()
  try{await refresh({action:'remove',target,version:room.version})}
  catch(err){notify(err.message)}
})
if(demo){room=sample();render()}
else{
  refresh()
  if(endpoint)setInterval(()=>{if(!dialog.open&&!document.hidden)refresh()},3000)
}
