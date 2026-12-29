import {createRoom, change} from './model.js'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const headers = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'content-type, x-room-key, apikey, authorization',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'no-store'
}
const result = (data,status=200)=> Response.json(data,{status,headers})

export async function handle(req,store) {
  if(req.method==='OPTIONS') return new Response(null,{headers,status:204})
  if(req.method!=='POST') return result({error:'POST required'},405)
  const key=req.headers.get('X-Room-Key')
  if(!key || !uuid.test(key)) return result({error:'Invalid device key'},401)
  try {
    let raw=''
    for await(const chunk of req.body.pipeThrough(new TextDecoderStream())){
      raw+=chunk
      if(raw.length>8192) return result({error:'Request too large'},413)
    }
    const {id,data}=JSON.parse(raw)
    async function device(roomId){
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(roomId+'|'+key))
      return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
    }
    if(id==='new'){
      const plan=createRoom(data)
      await store.create({...plan,organizer:await device(plan.id)})
      return result(plan,201)
    }
    if(typeof id!=='string'||!uuid.test(id)) return result({error:'Invalid link'},400)
    const owner=await device(id)
    for(let attempt=0;attempt<3;attempt++){
      const row=await store.get(id)
      if(!row) return result({error:'Room not found'},404)
      const plan=row.data
      if(data){
        change(plan,data,owner)
        // Compare-and-swap on every write, including confirmations.
        if(!await store.save(plan,row.revision))continue
      }
      const pledges=plan.pledges.map(({owner:sender,...p})=>({...p,mine:sender===owner}))
      const {organizer,...visible}=plan
      return result({...visible,pledges,canRemove:organizer===owner})
    }
    return result({error:'Room busy. Please retry.'},409)
  }catch(e){
    if(e.message==='Storage unavailable')return result({error:e.message},503)
    const safe=/^(Use distinct|The plan|Cannot join|Conditions unmet|Organizer only|No pledge)/.test(e.message)
    return result({error:safe?e.message:'Check your inputs and try again.'},400)
  }
}
