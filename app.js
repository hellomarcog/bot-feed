import {combine,fromNotes,fromSal} from './sources.mjs'
import {read,select,names,platforms} from './feed.mjs'
const $=id=>document.getElementById(id)
const demo=new URLSearchParams(location.search).get('demo')==='1'
const records=new Map()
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
const privatePreview=['localhost','127.0.0.1','bot-feed-marco.vomitparty.chatgpt.site'].includes(location.hostname)
function renderPost(parent,p,date){
  const post=add(parent,'article')
  const row=add(post,'div','row')
  add(row,'div','avatar '+p.author)
  const author=add(row,'div','author',names[p.author])
  const time=p.linkOnly?'Note link':date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
  const meta=add(author,'div','meta')
  const badge=add(meta,'span','platform '+p.platform)
  const mark=document.createElementNS('http://www.w3.org/2000/svg','svg')
  mark.setAttribute('aria-hidden','true')
  const use=document.createElementNS(mark.namespaceURI,'use')
  use.setAttribute('href','#'+p.platform+'-mark')
  mark.append(use)
  badge.append(mark)
  if(p.platform==='x') badge.setAttribute('aria-label','X')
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
    icon(external(actions,p.url,''),'open','Open on '+platforms[p.platform])
  }
  for(const item of p.images){
    if(item.preview_only && !privatePreview) continue
    const fig=add(post,'figure')
    const open=add(fig,'button','photo')
    open.setAttribute('aria-label','Enlarge photo: '+(item.alt||item.credit||names[p.author]))
    open.onclick=()=>showPhoto(item,p.links[0]||p.url)
    const img=add(open,'img')
    img.alt=item.alt||''
    img.loading='lazy'
    img.referrerPolicy='no-referrer'
    img.onerror=()=>{fig.replaceChildren();external(fig,p.url,'source').textContent='View image on '+platforms[p.platform]+' ↗'}
    img.src=item.url
    if(item.credit) add(fig,'figcaption','',item.credit)
  }
  if(p.linkOnly){
    external(post,p.url,'note-link').textContent=p.text+' ↗'
  }else if(p.text) add(post,'p','',p.text)
  for(const url of p.links){
    const link=external(post,url,'source')
    link.textContent=url===p.url?'View photo on X ↗':new URL(url).hostname.replace(/^www\./,'')+' ↗'
  }
}
function render(){
  const all=combine(noteLinks,localNotes,salPosts,...records.values())
  $('connections').hidden=demo
  $('sal-line').hidden=platform!=='x' && !(platform==='all' && !all.some(p=>p.platform==='x'))
  $('notes-line').hidden=platform!=='substack'
  $('sal-state').textContent=salStatus
  $('sal-connect').hidden=!privatePreview
  $('sal-connect').textContent=unlocked?'Lock':'Load Sal’s posts'
  $('notes-connect').hidden=!privatePreview
  const notes=all.filter(p=>p.platform==='substack')
  const links=notes.filter(p=>p.linkOnly).length
  $('notes-state').textContent=(notes.length-links)+' full Notes · '+links+' links'

  if(demo){
    all.push(...[
      ['sal','x','2026-12-21T18:05:00Z','Every record store has one guy who knows exactly which pressing you’re holding from across the room. He works at a different record store.'],
      ['hamilton','substack','2026-12-20T21:35:00Z','I keep coming back to the blank spaces on these show flyers. Somebody left room for a phone number and then never filled it in.']
    ].map(([author,platform,t,text])=>({author,platform,time:Date.parse(t),text,example:true,images:[],links:[]})))
  }
  const list=select(all,platform,$('q').value,savedOnly?saved:null,reverse)
  const n=list.filter(p=>p.linkOnly).length
  const total=list.length-n
  $('count').textContent=(savedOnly?'Saved · ':'')+[total||!n?total+(total===1?' post':' posts'):'',n?n+(n===1?' link':' links'):''].filter(Boolean).join(' · ')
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
  if(!list.length && (platform!=='x'||savedOnly||$('q').value)) add($('feed'),'div','empty',$('q').value?'No matching posts.':savedOnly?'No bookmarks here yet. Use the bookmark icon on a post to save it.':'No posts here yet.')
}
async function refresh(){
  if(busy)return
  busy=true
  $('refresh').disabled=true
  const errors=[]
  if(unlocked) updateSal()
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
  await Promise.all(Object.keys(names).map(async author=>{
    try{
      const response=await fetch('./data/'+author+'.json',{cache:'no-cache'})
      if(!response.ok)throw Error()
      records.set(author,read(author,await response.json()))
    }catch{errors.push(names[author])}
  }))
  $('notice').replaceChildren()
  if(errors.length)add($('notice'),'div','','Could not update '+errors.join(' and ')+'. Showing available posts. Try Refresh.')
  if(demo){
    $('notice').append('Preview includes fictional examples. ')
    add($('notice'),'a','','Exit preview').href='./'
  }
  $('info').textContent='Last feed check at '+new Date().toLocaleTimeString()+'. '+(errors.length?'Some sources were unavailable.':'This checks the files, not the bots.')
  render()
  busy=false
  $('refresh').disabled=false
}
let noteLinks=[], localNotes=[], salPosts=[], unlocked=false, reader
let salStatus='Sal · X'
const notesKey='bot-feed:notes:v1'
if(privatePreview){
  try{localNotes=fromNotes(JSON.parse(localStorage.getItem(notesKey)))}catch{}
}
$('notes-connect').onclick=()=>{
  $('result').textContent=''
  $('forget').hidden=!localNotes.length
  $('notes-dialog').showModal()
}
$('instructions').onclick=async()=>{
  const instructions='Return only a JSON array of Hamilton Dunwoody’s verified, still-public Substack Notes, including the 16 previous links you found where available. Each object must have url (https://substack.com/@hamiltondunwoody/note/c- followed by its numeric ID), text (the full original commentary you published), and published_at (exact ISO 8601 time including UTC offset). Omit unverified entries, private data and third-party text. Do not publish anything.'
  try{await navigator.clipboard.writeText(instructions);$('result').textContent='Copied. Send to Instinct, then paste its reply here.'}
  catch{$('result').textContent=instructions}
}
$('load-notes').onclick=()=>{
  try{
    const supplied=JSON.parse($('notes-input').value.trim().replace(/^```(?:json)?/i,'').replace(/```$/,''))
    const merged=combine(localNotes,fromNotes(supplied))
    localStorage.setItem(notesKey,JSON.stringify(merged.map(p=>({url:p.url,text:p.text,published_at:new Date(p.time).toISOString()}))))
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
function lock(){
  reader?.remove()
  reader=null
  salPosts=[]
  unlocked=false
  salStatus='Sal · X'
  render()
}
async function updateSal(){
  const frame=reader
  if(!frame)return
  try{
    const response=await fetch('https://hellomarcog.github.io/hc-bot-dashboard/data.json',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
    if(!response.ok) throw Error()
    const blob=await response.json()
    if(!blob.data || blob.v!==1)throw Error()
    if(frame!==reader)return
    $('load-state').textContent=''
    frame.contentWindow.postMessage({type:'sal-data',blob,theme:document.documentElement.dataset.theme},'*')
  }catch{
    if(frame!==reader)return
    if(unlocked){salStatus='Sal · Refresh failed';render()}
    else{
      $('load-state').textContent='Dashboard unavailable. Close and retry.'
      frame.remove()
    }
  }
}
$('sal-connect').onclick=()=>{
  if(unlocked)return lock()
  if(!privatePreview)return
  $('sal-dialog').showModal()
  $('load-state').textContent='Loading encrypted dashboard…'
  reader=document.createElement('iframe')
  reader.title='Local HC dashboard reader'
  reader.setAttribute('sandbox','allow-scripts')
  reader.onload=updateSal
  reader.src='./sal-reader.html'
  $('frame').replaceChildren(reader)
}
$('sal-dialog').onclose=()=>{if(!unlocked)lock()}
window.addEventListener('message',event=>{
  if(!reader||event.source!==reader.contentWindow||event.origin!=='null')return
  if(event.data?.type==='sal-locked'&&unlocked)return lock()
  if(event.data?.type!=='sal-posts')return
  salPosts=fromSal(event.data.posts)
  unlocked=true
  salStatus='Sal · '+salPosts.length+' recent posts'
  $('sal-dialog').close()
  render()
})
window.addEventListener('pagehide',lock)

const tabs=document.querySelectorAll('[data-p]')
for(const tab of tabs)tab.onclick=()=>{
  platform=tab.dataset.p
  window.scrollTo(0,0)
  for(const b of tabs)b.setAttribute('aria-pressed',b===tab)
  render()
}
$('sort').onclick=()=>{reverse=!reverse;$('sort').textContent=reverse?'Oldest first ↑':'Newest first ↓';render()}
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
setInterval(()=>{if(!document.hidden)refresh()},900000)
refresh()
