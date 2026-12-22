// Run locally alongside HC_Bot. Only emit approved public fields.
import {readFileSync} from 'node:fs'
import {fromSal} from './sources.mjs'
const [log,ids,media]=process.argv.slice(2)
if(!log||!ids) throw Error('Expected HC log and approved ID list')
const read=path=>readFileSync(path,'utf8').trim()
const approved=new Set(read(ids).split(/\s+/).filter(Boolean))
if(!approved.size||[...approved].some(id=>!/^\d{17,20}$/.test(id)))throw Error('Check approved IDs')
const photos=media?JSON.parse(read(media)):{}
const posts=[]
for(const line of read(log).split(/\r?\n/)){
  if(!line.trim())continue
  let row
  try{row=JSON.parse(line)}catch{throw Error('Invalid log record')}
  if(row.posted!==true||row.dry_run||row.failed||row.skipped||!approved.has(row.id))continue
  posts.push({id:row.id,text:row.text,photo:!!row.image,images:photos[row.id]||[]})
}
const output=fromSal(posts).map(p=>({
  platform:'x',id:p.key.slice(2),text:p.text,url:p.url,
  published_at:new Date(p.time).toISOString(),images:p.images,links:p.images.length?[]:p.links
}))
if(output.length!==approved.size)throw Error('Some approved IDs had no matching published record')
console.log(JSON.stringify(output,null,2))
