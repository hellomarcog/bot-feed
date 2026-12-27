// Only cache public gallery media, scoped to this Pages project. Never cache feeds.
const bucket='bot-feed-media-v1'
const root=new URL(self.registration.scope)
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  const r=event.request,u=new URL(r.url)
  if(r.method!=='GET'||r.destination!=='image'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return
  const path=u.pathname.slice(root.pathname.length)
  if(!/^(?:thumbs|media)\/[\w.-]+$/.test(path))return
  event.respondWith((async()=>{
    const cache=await caches.open(bucket)
    const prior=await cache.match(r)
    const ttl=path.startsWith('thumbs/')?604800000:3600000
    if(prior&&Date.now()-Date.parse(prior.headers.get('date'))<ttl)return prior
    const res=await fetch(r)
    if(res.ok&&res.headers.get('content-type')?.startsWith('image/')){
      try{
        await cache.put(r,res.clone())
        const keys=await cache.keys()
        if(keys.length>160)await Promise.all(keys.slice(0,-160).map(k=>cache.delete(k)))
      }catch{}
    }else if(prior)await cache.delete(r)
    return res
  })().catch(()=>fetch(r)))
})
