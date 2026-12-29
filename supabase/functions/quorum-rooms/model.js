import {solve} from './engine.js'

function check(value, message='Invalid input') {
  if (!value) throw new Error(message)
}
function label(value,max=24) {
  check(typeof value==='string' && value.trim() && value.length<=max)
  return value.trim()
}
const amount = n => Number.isInteger(n) && n>=0 && n<=500

export function change(room, data, owner) {
  const mine = room.pledges.find(p=>p.owner===owner)
  check(room.version===data.version,'The plan changed. Review it again.')
  if (data.action==='confirm') {
    const state=solve(room)
    check(mine && state.ready && state.ids.includes(mine.id),'Conditions unmet')
    mine.yes=true
    return
  }
  if (data.action==='withdraw') {
    check(mine,'No pledge found')
    room.pledges=room.pledges.filter(p=>p!==mine)
  } else {
    check(data.action==='join' && !mine && room.pledges.length<500 && !solve(room).active,'Cannot join this plan')
    const {role, needs}=data
    check(Number.isInteger(role) && room.roles[role] && Array.isArray(needs)
      && needs.length===room.roles.length && needs.every(amount))
    room.pledges.push({id:crypto.randomUUID(),owner,name:label(data.name),role,needs})
  }
  room.version++
  for (const p of room.pledges) p.yes=false
}

export function createRoom(data) {
  check(data && Array.isArray(data.roles) && data.roles.length>=2 && data.roles.length<=6)
  const roles=data.roles.map(r=>{
    check(amount(r.min) && r.min>0)
    return {name:label(r.name,16),min:r.min}
  })
  check(new Set(roles.map(r=>r.name.toLowerCase())).size===roles.length,'Use distinct roles')
  const id=crypto.randomUUID()
  return {id,title:label(data.title,70),roles,version:0,pledges:[]}
}
