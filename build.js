import { mkdirSync, copyFileSync } from 'node:fs'
mkdirSync('dist', {recursive:true})
for (const file of ['index.html','style.css','app.js','sync.js']) {
  copyFileSync('public/'+file,'dist/'+file)
}
copyFileSync('supabase/functions/quorum-rooms/engine.js','dist/engine.js')
import {writeFileSync} from 'node:fs'
const origin=(process.env.SUPABASE_URL||'').replace(/\/$/,'')
if(origin && !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin)){
  throw Error('Expected a public Supabase project URL')
}
writeFileSync('dist/config.js','export const endpoint='+JSON.stringify(
  origin ? origin+'/functions/v1/quorum-rooms' : ''
)+'\n')
