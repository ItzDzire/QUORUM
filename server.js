import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {solve} from './public/engine.js'

const db = new DatabaseSync(process.env.DB || 'rooms.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, data TEXT)')
const assets = new Map(['index.html','style.css','app.js','engine.js'].map(file =>
  ['/'+file,readFileSync(new URL('./public/'+file,import.meta.url))]))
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
    room.pledges.push({id:randomUUID(),owner,name:label(data.name),role,needs})
  }
  room.version++
  for (const p of room.pledges) p.yes=false
}

export const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  const path=req.url.split('?')[0]
  const file=path==='/'?'/index.html':path
  if (assets.has(file)) {
    res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','css':'text/css'})[file.split('.')[1]]+'; charset=utf-8')
    return res.end(assets.get(file))
  }
  res.setHeader('Content-Type','application/json')
  try {
    check(/^\/api\/(new|[a-f0-9-]{36})$/.test(path),'Room not found')
    const ownerKey=req.headers['x-room-key']
    check(typeof ownerKey==='string' && ownerKey.length===36)
    const owner=createHash('sha256').update(ownerKey).digest('hex')
    let id=path.slice(5), data,room
    if(req.method==='POST'){
      check(req.headers['content-type']==='application/json')
      let raw=''
      req.setEncoding('utf8')
      for await(const part of req){raw+=part;check(raw.length<8192)}
      data=JSON.parse(raw)
    } else check(req.method==='GET')
    // Single process, synchronous read / validate / write after body receipt.
    if(id==='new'){
      check(data && Array.isArray(data.roles) && data.roles.length>=2 && data.roles.length<=6)
      const roles=data.roles.map(r=>{
        check(amount(r.min) && r.min>0)
        return {name:label(r.name,16),min:r.min}
      })
      check(new Set(roles.map(r=>r.name.toLowerCase())).size===roles.length,'Use distinct roles')
      id=randomUUID()
      room={id,title:label(data.title,70),roles,version:0,pledges:[]}
      db.prepare('INSERT INTO rooms VALUES(?,?)').run(id,JSON.stringify(room))
    }else{
      const row=db.prepare('SELECT data FROM rooms WHERE id=?').get(id)
      check(row,'Room not found')
      room=JSON.parse(row.data)
      if(data){
        change(room,data,owner)
        db.prepare('UPDATE rooms SET data=? WHERE id=?').run(JSON.stringify(room),id)
      }
    }
    room.pledges=room.pledges.map(({owner:key,...p})=>({...p,mine:key===owner}))
    res.end(JSON.stringify(room))
  }catch(e){
    res.statusCode=400
    res.end(JSON.stringify({error:/^(Room not found|Use distinct|The plan|Cannot join|Conditions unmet)/.test(e.message)?e.message:'Check your inputs and try again.'}))
  }
})
if(import.meta.main)server.listen(Number(process.env.PORT||3000),process.env.QUORUM_HOST||'127.0.0.1',()=>console.log('QUORUM listening on port',server.address().port))
