// Run on Sal's host with the path to the existing HC log. Never posts to X.
import {readFileSync} from 'node:fs'
import {fromSal} from './sources.mjs'
import {pathToFileURL} from 'node:url'
export function merge(existing,lines){
  const seen=new Map(existing.map(p=>[p.id,p]))
  if(!existing.length||seen.size!==existing.length)throw Error('Missing or duplicated baseline')
  const latest=existing.reduce((v,p)=>BigInt(p.id)>v?BigInt(p.id):v,0n)
  for(const line of lines.split(/\r?\n/)){
    if(!line.trim())continue
    const p=JSON.parse(line)
    if(p.posted!==true||p.failed||p.skipped||p.dry_run||p.draft||p.deleted)continue
    if(typeof p.id!=='string'||!/^\d{17,20}$/.test(p.id)||BigInt(p.id)<=latest||seen.has(p.id))continue
    if(typeof p.text!=='string'||!p.text.trim())continue
    const [post]=fromSal([{id:p.id,text:p.text}])
    seen.set(p.id,{id:p.id,platform:'x',url:post.url,text:p.text,published_at:new Date(post.time).toISOString(),
      photo:!!p.image,links:p.image?[post.url]:[],images:[]})
  }
  return [...seen.values()]
}
export async function sync(lines,token,send=fetch){
  if(!token)throw Error('Missing BOT_FEED_WRITE_TOKEN')
  const url='https://api.github.com/repos/hellomarcog/bot-feed/contents/data/sal.json'
  const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'}
  for(let attempt=0;attempt<3;attempt++){
    const opts={headers,redirect:'error',signal:AbortSignal.timeout(15000)}
    const res=await send(url+'?ref=main',opts)
    if(!res.ok)throw Error('Feed read failed '+res.status)
    const {content,sha}=await res.json()
    const rows=JSON.parse(Buffer.from(content,'base64').toString('utf8'))
    const next=merge(rows,lines)
    if(next.length===rows.length)return 0
    const body=JSON.stringify({branch:'main',sha,message:'Add published Sal posts',content:Buffer.from(JSON.stringify(next,null,2)+'\n').toString('base64')})
    const put=await send(url,{...opts,method:'PUT',body})
    if(put.ok)return next.length-rows.length
    if(put.status!==409)throw Error('Feed update failed '+put.status)
  }
  throw Error('Feed changed during all retries')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const count=await sync(readFileSync(process.argv[2],'utf8'),process.env.BOT_FEED_WRITE_TOKEN)
    console.log(count+' new posts')
  }catch{console.error('Sal feed update failed. Check the log path, feed file and repository permissions.');process.exitCode=1}
}
