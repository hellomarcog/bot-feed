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
  const time=date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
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
  if(p.text) add(post,'p','',p.text)
  for(const url of p.links){
    const link=external(post,url,'source')
    link.textContent=new URL(url).hostname.replace(/^www\./,'')+' ↗'
  }
}
function render(){
  const all=[...records.values()].flat()
  if(demo){
    all.push(...[
      ['sal','x','2026-12-21T18:05:00Z','Every record store has one guy who knows exactly which pressing you’re holding from across the room. He works at a different record store.'],
      ['hamilton','substack','2026-12-20T21:35:00Z','I keep coming back to the blank spaces on these show flyers. Somebody left room for a phone number and then never filled it in.']
    ].map(([author,platform,t,text])=>({author,platform,time:Date.parse(t),text,example:true,images:[],links:[]})))
  }
  const list=select(all,platform,$('q').value,savedOnly?saved:null,reverse)
  $('count').textContent=(savedOnly?'Saved · ':'')+list.length+(list.length===1?' post':' posts')
  $('feed').replaceChildren()
  let prev,group
  for(const p of list){
    const d=new Date(p.time)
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
  if(!list.length) add($('feed'),'div','empty',$('q').value?'No matching posts.':savedOnly?'No bookmarks here yet. Use the bookmark icon on a post to save it.':'No posts here yet.')
}
async function refresh(){
  if(busy)return
  busy=true
  $('refresh').disabled=true
  const errors=[]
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
const tabs=document.querySelectorAll('[data-p]')
for(const tab of tabs)tab.onclick=()=>{
  platform=tab.dataset.p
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
