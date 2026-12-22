const rss='https://hamiltondunwoody.tumblr.com/rss'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
function reply(body,type='text/plain',status=200){
  return new Response(body,{status,headers:{...headers,'Content-Type':type}})
}
async function latest(key){
  const isBlog=key==='tumblr'
  const file=key==='x'?'sal':'hamilton'
  const url=isBlog?rss:'https://raw.githubusercontent.com/hellomarcog/bot-feed/main/data/'+file+'.json'
  const requestHeaders={'User-Agent':'Bot-Feed/1.0'}
  const res=await fetch(url,{headers:requestHeaders,redirect:'error',signal:AbortSignal.timeout(9500)})
  if(!res.ok)throw Error('Feed unavailable')
  const body=await res.text()
  if(isBlog){
    if(!body.includes('<rss ')||!body.includes('<item>'))throw Error('Invalid RSS')
    // Deliver as plain text so a direct visit cannot render third-party markup.
    return reply(body,'text/plain; charset=utf-8')
  }
  const rows=JSON.parse(body)
  if(!Array.isArray(rows))throw Error('Invalid feed')
  const clean=rows.filter(r=>r.platform===key&&!r.failed&&!r.dry_run&&!r.draft&&r.posted!==false)
    .map(({id,text,url,images,published_at,links,photo})=>({id,text,url,published_at,links,photo,
      images:Array.isArray(images)?images.filter(i=>i&&!i.preview_only).map(i=>typeof i==='string'?i:{url:i.url,alt:i.alt,credit:i.credit}):[]}))
  return reply(JSON.stringify(clean),'application/json')
}
export default {
  async fetch(request,env){
    if(!['GET','HEAD'].includes(request.method))return reply('Read only','text/plain',405)
    const path=new URL(request.url).pathname
    const route=/^\/latest\/(tumblr|x|substack)$/.exec(path)
    if(route){
      try{return await latest(route[1])}
      catch{return reply('Source unavailable','text/plain',502)}
    }
    const asset=assets[path==='/'?'/index.html':path]
    if(!asset)return reply('Missing','text/plain',404)
    const [type,data]=asset
    return reply(type==='image/jpeg'?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data,type)
  }
}
