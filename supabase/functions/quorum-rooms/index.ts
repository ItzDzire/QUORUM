import {handle} from './handler.js'

// Only the Edge runtime has these credentials. Never pass a client-supplied
// URL, selector, authorization header or patch to PostgREST.
const url = Deno.env.get('SUPABASE_URL') + '/rest/v1/quorum_rooms'
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
async function run(method:string, query:string, body?:unknown) {
  const response=await fetch(url+query,{
    method, headers:{
      apikey:secret, Authorization:'Bearer '+secret,
      'Content-Type':'application/json', Prefer:'return=representation'
    },
    body:JSON.stringify(body)
  })
  if(!response.ok) throw Error('Storage unavailable')
  return await response.json()
}

const store={
  create:(plan:{id:string})=>run('POST','',{id:plan.id,data:plan}),
  get:async(id:string)=>(await run('GET','?id=eq.'+id+'&select=data,revision'))[0],
  async save(plan:{id:string},revision:number) {
    const rows=await run('PATCH','?id=eq.'+plan.id+'&revision=eq.'+revision,
      {data:plan,revision:revision+1})
    return rows.length===1
  }
}
Deno.serve(req=>handle(req,store))
