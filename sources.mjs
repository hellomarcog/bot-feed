import {read} from './feed.mjs'
export function fromSal(posts){
  return read('sal',posts.map(({id,text,photo,images})=>{
    if(typeof id!=='string'||!/^\d{17,20}$/.test(id)) throw Error('Invalid X ID')
    const url='https://x.com/SuburbanDscipln/status/'+id
    // X Snowflakes encode publication time, independent of the bot server's timezone.
    const published_at=new Date(Number(BigInt(id)>>22n)+1288834974657).toISOString()
    return {id,text,platform:'x',published_at,url,images:images||[],links:photo?[url]:[]}
  }))
}
export function fromNotes(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('Expected an array')
  return read('hamilton',rows.map(row=>{
    const url=new URL(row.url)
    const match=/^\/(?:@hamiltondunwoody|profile\/580991102-hamilton-dunwoody)\/note\/c-(\d+)\/?$/.exec(url.pathname)
    if(!match||url.username||url.password||(row.id!==undefined&&row.id!==match[1])||url.origin!=='https://substack.com'||typeof row.text!=='string'||!row.text.trim()) throw Error('Check Note')
    return {platform:'substack',id:match[1],text:row.text,images:row.images||row.image_urls||[],links:row.links||[],published_at:row.published_at,url:url.origin+url.pathname}
  }))
}
export function combine(...sources){
  const result=new Map()
  for(const p of sources.flat())result.set(p.key,p)
  return [...result.values()]
}
