import {sources,pull} from './updates.mjs'
import {combine,fromNotes} from './sources.mjs'
import {read,select,names,platforms,safe,publicImages} from './feed.mjs'
const $=id=>document.getElementById(id)
const demo=new URLSearchParams(location.search).get('demo')==='1'
const records=new Map(), updates=new Map()
let lastCheck=0
let platform='all', reverse=false, savedOnly=false, busy=false, saved=new Set()
try{saved=new Set(JSON.parse(localStorage.getItem('bot-feed:saved')||'[]'))}catch{}
function add(parent,tag,className='',text=''){
  const el=document.createElement(tag)
  el.className=className
  el.textContent=text
  parent.append(el)
  return el
}
function icon(parent,id,label){
  parent.setAttribute('aria-label',label)
  parent.title=label
  parent.innerHTML='<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
}
function external(parent,url,cls){
  const a=add(parent,'a',cls)
  a.href=url
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
const viewer=$('viewer')
function showPhoto(item, original){
  $('large').src=item.url
  $('large').alt=item.alt||''
  $('caption').textContent=item.credit||''
  if(original) external($('caption'),original,'').textContent='View source ↗'
  viewer.showModal()
}
$('dismiss').onclick=()=>viewer.close()
viewer.onclick=e=>{if(e.target===viewer)viewer.close()}
$('zoom').onclick=()=>{
  const zoomed=viewer.classList.toggle('zoomed')
  $('zoom').setAttribute('aria-label',zoomed?'Zoom out':'Zoom in')
  if(zoomed){
    $('zoom').scrollLeft=($('zoom').scrollWidth-$('zoom').clientWidth)/2
    $('zoom').scrollTop=($('zoom').scrollHeight-$('zoom').clientHeight)/2
  }
}
viewer.onclose=()=>{
  viewer.classList.remove('zoomed')
  $('zoom').setAttribute('aria-label','Zoom in')
  $('large').removeAttribute('src')
}
let artwork={}
const masked='tumblr:836630922252156928'
function photosFor(p){
  if(p.key===masked)return []
  const curated=publicImages(artwork[p.key]?.images)
  return p.images.length?p.images:curated.length?curated:(p.rssImages||[])
}
function fallback(post,p){
  if(p.example||p.key===masked||p.platform==='x')return
  if(p.platform==='tumblr'){
    const frame=add(post,'iframe','post-embed')
    frame.title='Original post on Tumblr'
    frame.style.height='min(740px,85vh)'
    frame.style.marginTop='16px'
    frame.src='https://embed.tumblr.com/embed/post/t:IXTUJ9GXXJUm11rIIigVZw/'+p.key.split(':')[1]+'/v2?width='+Math.max(280,Math.min(post.clientWidth,540))+'&language=en_US'

  }
}
// Same-origin media can be checked before display. Never read third-party pixels.
function blank(img){
  if(!img.naturalWidth||!img.naturalHeight)return true
  if(new URL(img.src).origin!==location.origin)return false
  try{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=48
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,48,48)
    const data=ctx.getImageData(0,0,48,48).data
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]>10&&Math.min(data[i],data[i+1],data[i+2])<247)return false
    }
    return true
  }catch{return false}
}
function linkCard(post,url,meta={}){
  const dest=new URL(url)
  const domain=dest.hostname.replace(/^www\./,'')
  const card=external(post,url,'link-card')
  const copy=add(card,'span','card-copy')
  add(copy,'span','card-domain',domain)
  let slug=dest.pathname.split('/').filter(Boolean).pop()||''
  try{slug=decodeURIComponent(slug)}catch{}
  slug=slug.replace(/[-_]+/g,' ').replace(/\.(html?|php)$/i,'').trim()
  add(copy,'strong','',meta.title||slug.charAt(0).toUpperCase()+slug.slice(1)||'Open link')
  if(meta.description)add(copy,'span','card-description',meta.description)
  const thumb=meta.thumbnail
  if(thumb&&(/^\.\/media\/[a-z0-9_-]+\.(gif|png|jpe?g|webp)$/i.test(thumb)||safe(thumb))){
    const img=add(card,'img')
    img.alt=''
    img.referrerPolicy='no-referrer'
    img.onerror=()=>{card.dataset.failed='true';img.remove()}
    img.onload=()=>{if(blank(img))img.onerror()}
    img.src=thumb
  }
}
function renderPost(parent,p,date){
  const post=add(parent,'article')
  post.dataset.key=p.key||'example'
  const row=add(post,'div','row')
  const avatar=p.example?add(row,'div','avatar'):external(row,p.url,'avatar')
  const label=names[p.author]+' on '+platforms[p.platform]
  avatar.setAttribute('aria-label','Open post by '+label)
  avatar.textContent=names[p.author][0]
  const portrait=add(avatar,'img')
  portrait.alt=''
  portrait.onerror=()=>portrait.remove()
  portrait.src='./media/'+({x:'x.jpg',tumblr:'tumblr.png',substack:'substack.jpg'})[p.platform]
  const author=add(row,'div','author',names[p.author])
  const time=p.linkOnly?'Note link':date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
  const meta=add(author,'div','meta')
  const badge=p.example?add(meta,'span','platform '+p.platform):external(meta,p.url,'platform '+p.platform)
  if(!p.example)badge.title='Open original on '+platforms[p.platform]
  const mark=document.createElementNS('http://www.w3.org/2000/svg','svg')
  mark.setAttribute('aria-hidden','true')
  const use=document.createElementNS(mark.namespaceURI,'use')
  use.setAttribute('href','#'+p.platform+'-mark')
  mark.append(use)
  badge.append(mark)
  if(p.platform==='x') badge.setAttribute('aria-label',p.example?'X':'Open original on X')
  else badge.append(platforms[p.platform])
  add(meta,'span','',[p.type,time,p.example?'EXAMPLE':''].filter(Boolean).join(' · '))
  const actions=add(row,'div','actions')
  if(!p.example){
    const save=add(actions,'button')
    function sync(){
      icon(save,'save',saved.has(p.key)?'Remove bookmark':'Bookmark post')
      save.setAttribute('aria-pressed',saved.has(p.key))
    }
    sync()
    save.onclick=()=>{
      if(saved.has(p.key)) saved.delete(p.key); else saved.add(p.key)
      try{localStorage.setItem('bot-feed:saved',JSON.stringify([...saved]))}
      catch{add($('notice'),'div','','Bookmarks are temporary in this browser.')}
      if(savedOnly) render(); else sync()
    }

  }
  const preview=artwork[p.key]
  const previewLink=safe(preview?.source)
  const images=photosFor(p)
  if(!images.length)fallback(post,p)
  for(const item of images){
    if(item.preview_only) continue
    const fig=add(post,'figure')
    const open=add(fig,'button','photo')
    open.setAttribute('aria-label','Enlarge photo: '+(item.alt||item.credit||names[p.author]))
    const [network,id]=(p.key||'').split(':')
    const path=preview?.local
    const matched=path==='./media/'+id+'.jpeg'||['jpeg','png','webp'].some(ext=>path==='./media/'+network+'-'+id+'.'+ext)
    const local=matched&&images.length===1&&(!p.images.length||network==='tumblr'&&id==='836549892105175040')?path:null
    open.onclick=()=>showPhoto({...item,url:img.src},(!p.images.length&&previewLink)||p.links[0]||p.url)
    const img=add(open,'img')
    img.alt=item.alt||''
    img.loading=local||p.platform==='tumblr'?'eager':'lazy'
    img.referrerPolicy='no-referrer'
    img.onload=()=>{if(blank(img))img.onerror()}
    img.onerror=()=>{
      if(local&&img.getAttribute('src')===local){img.src=item.url;return}
      fig.dataset.failed='true'
      fig.replaceChildren()
      const retry=add(fig,'button','retry','Retry image')
      retry.onclick=()=>{
        delete fig.dataset.failed
        fig.replaceChildren(open)
        img.src=local||item.url
      }
      external(fig,p.url,'source').textContent='View image on '+platforms[p.platform]+' ↗'
    }
    img.src=local||item.url
    if(item.credit){
      const caption=add(fig,'figcaption')
      if(!p.images.length&&previewLink)external(caption,previewLink,'credit').textContent=item.credit+' ↗'
      else caption.textContent=item.credit
    }
  }
  if(p.linkOnly){
    external(post,p.url,'note-link').textContent=p.text+' ↗'
  }else if(p.text){
    const text=previewLink?p.text.replace(/\n+https:\/\/\S+\s*$/,''):p.text
    add(post,'p','',text)
  }
  if(p.platform==='substack'&&!images.length&&!p.linkOnly){
    for(const [i,url] of p.links.entries())linkCard(post,url,i===0?(preview?.card||p.card||{}):{})
    return
  }
  for(const url of p.links){
    const link=external(post,url,'source')
    link.textContent=url===p.url?'View photo on X ↗':new URL(url).hostname.replace(/^www\./,'')+' ↗'
  }
}
function tumblrRows(){
  return combine(cachedTumblr,updates.get('tumblr')||[],updates.get('live')||[])
}
function render(){
  const all=combine(noteLinks,tumblrRows(),...records.values(),localNotes)
  $('x-live').hidden=platform!=='x'||savedOnly||!!$('q').value||demo||all.some(p=>p.platform==='x')

  if(demo){
    all.push(...[
      ['sal','x','2026-12-21T18:05:00Z','Every record store has one guy who knows exactly which pressing you’re holding from across the room. He works at a different record store.'],
      ['hamilton','substack','2026-12-20T21:35:00Z','I keep coming back to the blank spaces on these show flyers. Somebody left room for a phone number and then never filled it in.']
    ].map(([author,platform,t,text])=>({author,platform,time:Date.parse(t),text,example:true,images:[],links:[]})))
  }
  const list=select(all,platform,$('q').value,savedOnly?saved:null,reverse).filter(p=>{
    if(filters.account&&p.author!==filters.account)return false
    if(filters.kind==='shared'&&!['reblog','restack'].includes(p.type))return false
    if(filters.kind==='original'&&(p.linkOnly||p.type))return false
    if(filters.kind==='links'&&!p.linkOnly)return false
    return !filters.photos||photosFor(p).length>0
  })
  $('feed').replaceChildren()
  let prev,group
  for(const p of list){
    const d=new Date(p.day?p.day+'T12:00:00':p.time)
    if(prev!==d.toDateString()){
      prev=d.toDateString()
      const day=add($('feed'),'section','day')
      const h=add(day,'h2','date')
      add(h,'b','',d.toLocaleDateString('en-US',{month:'short',day:'numeric'}))
      h.append(d.toLocaleDateString('en-US',{weekday:'short'})+' '+d.getFullYear())
      group=add(day,'div','posts')
    }
    renderPost(group,p,d)
  }
  if(!list.length && $('x-live').hidden) add($('feed'),'div','empty',$('q').value?'No matching posts.':savedOnly?'No bookmarks here yet. Use the bookmark icon on a post to save it.':'No posts here yet.')
}
async function refresh(){
  if(busy)return
  busy=true
  $('refresh').disabled=true
  const errors=[]
  try{
    const response=await fetch('./data/link-images.json',{cache:'no-cache'})
    if(response.ok)artwork=await response.json()
    else if(response.status===404)artwork={}
    else throw Error()
  }catch{errors.push('image previews')}

  try{
    const res=await fetch('./data/note-links.json',{cache:'no-cache'})
    if(!res.ok)throw Error()
    const rows=await res.json()
    noteLinks=rows.map(([id,day,text])=>({
      platform:'substack',author:'hamilton',key:'substack:'+id,linkOnly:true,day,
      time:Date.parse(day+'T00:00:00'),text,links:[],images:[],
      url:'https://substack.com/@hamiltondunwoody/note/c-'+id
    }))
  }catch{errors.push('Note links')}
  try{
    const res=await fetch('./data/tumblr.json',{cache:'no-cache'})
    if(res.ok)cachedTumblr=read('hamilton',await res.json())
  }catch{} // The hourly GitHub copy is checked below.
  await Promise.all(Object.keys(names).map(async author=>{
    try{
      const response=await fetch('./data/'+author+'.json',{cache:'no-cache'})
      if(!response.ok)throw Error()
      records.set(author,read(author,await response.json()))
    }catch{errors.push(names[author])}
  }))
  render()
  const status={}
  await Promise.all(Object.entries(sources).map(async ([key,url])=>{
    try{
      // Keep browser RSS responses separate from server-side requests in shared caches.
      // A fresh URL on retry avoids reusing a response without the browser's Origin header.
      let rows
      if(key==='live'){
        const feed=url+'?reader=bot-feed&v='
        try{rows=await pull(key,feed+Math.floor(Date.now()/900000))}catch{}
        if(!rows?.length)rows=await pull(key,feed+Date.now())
      }else rows=await pull(key,url)
      if(!rows?.length)throw Error('Empty source')
      const before=JSON.stringify(tumblrRows())
      updates.set(key,rows)
      status[key]=rows.length
      if(JSON.stringify(tumblrRows())!==before)render()
    }catch{status[key]=0}
  }))
  if(!status.live)errors.push('live Tumblr posts')
  lastCheck=Date.now()
  $('notice').replaceChildren()
  if(errors.length)add($('notice'),'div','','Could not update '+errors.join(' and ')+'. Showing available posts. Try Refresh.')
  if(demo){
    $('notice').append('Preview includes fictional examples. ')
    add($('notice'),'a','','Exit preview').href='./'
  }
  $('info').textContent='Checked at '+new Date().toLocaleTimeString()+'. '+(status.live?
    'Tumblr RSS returned '+status.live+' recent posts.':'Live Tumblr check failed. Showing saved posts.')+
    ' The reader checks again every 15 minutes while open. X and Notes follow publisher updates on GitHub.'
  busy=false
  $('refresh').disabled=false
}
let cachedTumblr=[], noteLinks=[], localNotes=[]

const notesKey='bot-feed:notes:v1'
{
  try{localNotes=fromNotes(JSON.parse(localStorage.getItem(notesKey)))}catch{}
}
$('notes-connect').onclick=()=>{
  $('result').textContent=''
  $('forget').hidden=!localNotes.length
  document.querySelector('dialog').close()
  $('notes-dialog').showModal()
}
$('instructions').onclick=async()=>{
  const instructions='Return only a JSON array of Hamilton Dunwoody’s verified, still-public Substack Notes, including the 16 previous links you found where available. Each object must have url (https://substack.com/@hamiltondunwoody/note/c- followed by its numeric ID), text (the full original commentary you published), images (only cleared public photos as objects with url, alt and credit), and published_at (exact ISO 8601 time including UTC offset). Omit unverified entries, private data and third-party text. Do not publish anything.'
  try{await navigator.clipboard.writeText(instructions);$('result').textContent='Copied. Send to Instinct, then paste its reply here.'}
  catch{$('result').textContent=instructions}
}
$('load-notes').onclick=()=>{
  try{
    const supplied=JSON.parse($('notes-input').value.trim().replace(/^```(?:json)?/i,'').replace(/```$/,''))
    const merged=combine(localNotes,fromNotes(supplied))
    localStorage.setItem(notesKey,JSON.stringify(merged.map(p=>({url:p.url,text:p.text,images:p.images,links:p.links,published_at:new Date(p.time).toISOString()}))))
    localNotes=merged
    $('notes-input').value=''
    $('notes-dialog').close()
    render()
  }catch{$('result').textContent='Could not import. Check the JSON, Hamilton URLs, text, timestamps and browser storage.'}
}
$('forget').onclick=()=>{
  if(!confirm('Remove imported Notes from this browser?')) return
  localStorage.removeItem(notesKey)
  localNotes=[]
  $('notes-dialog').close()
  render()
}
const tabs=document.querySelectorAll('[data-p]')
for(const tab of tabs)tab.onclick=()=>{
  platform=tab.dataset.p
  window.scrollTo(0,0)
  for(const b of tabs)b.setAttribute('aria-pressed',b===tab)
  render()
}
const filters={account:'',kind:'',order:'',photos:false}
$('filter').onclick=()=>{
  for(const key of Object.keys(filters))$(key)[key==='photos'?'checked':'value']=filters[key]
  $('filters').showModal()
}
$('options').onsubmit=()=>{
  for(const key of Object.keys(filters))filters[key]=$(key)[key==='photos'?'checked':'value']
  reverse=!!filters.order
  $('filter').classList.toggle('active',Object.values(filters).some(Boolean))
  render()
  window.scrollTo(0,0)
}
$('saved').onclick=()=>{savedOnly=!savedOnly;$('saved').setAttribute('aria-pressed',savedOnly);render()}
$('find').onclick=()=>{
  $('query').hidden=!$('query').hidden
  $('find').setAttribute('aria-expanded',!$('query').hidden)
  if($('query').hidden){$('q').value='';render();$('find').focus()}else $('q').focus()
}
$('q').oninput=render
$('q').onkeydown=e=>{if(e.key==='Escape')$('find').click()}
$('close').onclick=()=>$('find').click()
$('about').onclick=()=>document.querySelector('dialog').showModal()
if(demo){$('demo').href='./';$('demo').textContent='Exit preview'}
$('refresh').onclick=refresh
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>=900000)refresh()})
setInterval(()=>{if(!document.hidden)refresh()},900000)
refresh()
