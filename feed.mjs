export const names = {sal:'Sal',hamilton:'Hamilton Dunwoody'}
export const platforms = {tumblr:'Tumblr',x:'X',substack:'Substack Notes'}
export function safe(value){
  try {
    const u=new URL(value)
    return u.protocol==='https:' && !u.username && !u.password ? u.href : null
  } catch {return null}
}
export function publicImages(items){
  if(!Array.isArray(items)) return []
  const out=new Map()
  for(const item of items){
    if(!item||item.preview_only) continue
    const src=typeof item==='string'?item:item.url
    const url=typeof src==='string' && /^\.\/media\/[0-9]{17,20}\.jpeg$/.test(src) ? src : safe(src)
    if(url) out.set(url,{url,alt:typeof item.alt==='string'?item.alt:'',credit:typeof item.credit==='string'?item.credit:''})
  }
  return [...out.values()]
}
export function read(author, rows){
  if(!Array.isArray(rows)) throw Error('Expected a JSON array')
  const result=new Map()
  for(const p of rows){
    const url=safe(p?.url)
    const time=Date.parse(p?.published_at)
    if(!url || !(author==='sal' ? p.platform==='x' : ['tumblr','substack'].includes(p.platform))
      || typeof p.id!=='string' || !/^\d+$/.test(p.id) || typeof p.text!=='string'
      || !Number.isFinite(time) || !/(Z|[+-]\d\d:\d\d)$/.test(p.published_at))
      throw Error('Invalid public record')
    const host=new URL(url).hostname
    const domain={x:'x.com',tumblr:'tumblr.com',substack:'substack.com'}[p.platform]
    if(host!==domain && !host.endsWith('.'+domain)) throw Error('Wrong source domain')
    const key=p.platform+':'+p.id
    result.set(key,{author,key,time,url,text:p.text,platform:p.platform,
      type:['reblog','reply','restack'].includes(p.type)?p.type:'',
      links:[...new Set([...(p.links||[]),p.parent_url].map(safe).filter(Boolean))],
      card:p.platform==='substack'&&p.card?{title:String(p.card.title||''),description:String(p.card.description||''),thumbnail:safe(p.card.thumbnail)}:undefined,
      ...(p.platform==='tumblr'&&p.rssImages?{rssImages:publicImages(p.rssImages)}:{}),
      images:publicImages(p.images||p.image_urls||[])})
  }
  return [...result.values()]
}
export function select(rows,platform,q,saves,reverse){
  return rows.filter(p=>(platform==='all'||p.platform===platform) &&
    (!saves||saves.has(p.key)) && [p.text,names[p.author],platforms[p.platform],...p.links].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a,b)=>reverse?a.time-b.time:b.time-a.time)
}
