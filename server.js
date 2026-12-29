// Local development only. This uses the same room handler as Supabase,
// with a SQLite adapter for testing without a cloud account.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {handle} from './supabase/functions/quorum-rooms/handler.js'

const db = new DatabaseSync(process.env.DB || 'quorum-local.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS local_rooms(id TEXT PRIMARY KEY, data TEXT, revision INTEGER)')
const storage={
  create(plan){
    db.prepare('INSERT INTO local_rooms VALUES(?,?,0)').run(plan.id,JSON.stringify(plan))
  },
  get(id){
    const row=db.prepare('SELECT data,revision FROM local_rooms WHERE id=?').get(id)
    if(row)return {data:JSON.parse(row.data),revision:row.revision}
  },
  save(plan,revision){
    return db.prepare('UPDATE local_rooms SET data=?,revision=revision+1 WHERE id=? AND revision=?')
      .run(JSON.stringify(plan),plan.id,revision).changes===1
  }
}
const assets=new Map(['index.html','app.js','style.css','sync.js'].map(name=>
  ['/'+name,readFileSync(new URL('./public/'+name,import.meta.url))]))
assets.set('/engine.js',readFileSync(new URL('./supabase/functions/quorum-rooms/engine.js',import.meta.url)))
assets.set('/config.js',"export const endpoint='/api/room'")

const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  const path=req.url.split('?')[0]
  const file=path==='/'?'/index.html':path
  if(assets.has(file)){
    const type={'html':'text/html','js':'text/javascript','css':'text/css'}[file.split('.')[1]]
    res.setHeader('Content-Type',type+'; charset=utf-8')
    return res.end(assets.get(file))
  }
  if(path!=='/api/room'||req.method!=='POST'){
    res.writeHead(404)
    return res.end()
  }
  try {
    const request=new Request('http://localhost/api/room',{
      method:'POST', headers:req.headers, body:req, duplex:'half'
    })
    const out=await handle(request,storage)
    res.writeHead(out.status,{'Content-Type':'application/json'})
    res.end(await out.text())
  } catch {
    res.writeHead(500)
    res.end()
  }
})
server.listen(Number(process.env.PORT||3000),process.env.QUORUM_HOST||'127.0.0.1',
  ()=>console.log('QUORUM local port',server.address().port))
