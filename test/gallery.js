import {read,select,names,platforms,safe,publicImages} from '../feed.mjs'
import {combine,fromNotes} from '../sources.mjs'
import {pull,sources} from '../updates.mjs'

const $=id=>document.getElementById(id)
const grid=$('grid'), detail=$('detail'), reader=$('reader')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const ease='cubic-bezier(.21,.79,.19,1)'
const storage=(key,defaultValue)=>{try{return JSON.parse(localStorage.getItem('bot-feed:'+key))??defaultValue}catch{return defaultValue}}
function persist(key,value){try{localStorage.setItem('bot-feed:'+key,JSON.stringify(value))}catch{$('status').textContent='Preferences are temporary on this device.'}}
function el(parent,tag,cls='',text=''){
  const node=document.createElement(tag)
  node.className=cls
  node.textContent=text
  parent.append(node)
  return node
}
function link(parent,url,cls,label=''){
  const a=el(parent,'a',cls,label)
  a.href=url
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
function icon(parent,id,cls=''){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('class',cls)
  svg.setAttribute('aria-hidden','true')
  const use=document.createElementNS(svg.namespaceURI,'use')
  use.setAttribute('href','#'+id)
  svg.append(use)
  parent.append(svg)
}
function animate(node,frames,duration,delay=0){
  if(!reduce.matches&&node.animate)return node.animate(frames,{duration,delay,easing:ease,fill:'backwards'})
}
let single=storage('gallery-single',false), saved=new Set(storage('saved',[]))
let platform='all',onlySaved=false,items=[],shown=[],art={},current=-1,closing=false,pending=false
let busy=false,lastCheck=0,notice='',signature=''
const feeds=new Map(),ratios=new Map(),failed=new Set()
// Reserve space before the archive photos arrive, including the tall film strip.
const aspects={
  "substack-421324204.jpeg": 1.25,
  "836981502563778560.jpeg": 0.79701,
  "psrf.gif": 1.00833,
  "2135796461380010435.jpeg": 0.66667,
  "2135078096181047446.jpeg": 0.66667,
  "substack-419376964.png": 1.2753,
  "substack-416893379.jpeg": 1.5,
  "tumblr-836806410558996480.jpeg": 0.21733,
  "tumblr-836708920622022656.jpeg": 1.49883,
  "tumblr-836549843558219776.jpeg": 0.875,
  "substack-416058457.jpeg": 1.016,
  "substack-416058280.jpeg": 0.98684,
  "substack-420304774.jpeg": 1.554,
  "substack-419377205.jpeg": 1.48907,
  "836904619310465024.jpeg": 1.04575,
  "836549892105175040.jpeg": 0.71892,
  "substack-417765734.jpeg": 0.74083,
  "836806436135878656.jpeg": 0.81633,
  "836708926639718400.jpeg": 0.77022
}
const siteRoot=new URL('../',import.meta.url)
const localMedia=path=>typeof path==='string'&&/^\.\/media\/[a-zA-Z0-9_-]+\.(jpg|jpeg|gif|png|webp)$/.test(path)?new URL(path,siteRoot).href:null
function prepare(p){
  const preview=art[p.key]||{}, card=preview.card||p.card||{}
  const curated=publicImages(preview.images)
  const images=p.images.length?p.images:curated.length?curated:(p.rssImages||[])
  const urls=[]
  if(p.key!=='tumblr:836630922252156928'){
    if(!p.images.length||p.key==='tumblr:836549892105175040')urls.push(localMedia(preview.local))
    for(const img of images)urls.push(localMedia(img.url)||safe(img.url))
    urls.push(localMedia(card.thumbnail)||safe(card.thumbnail))
  }
  const tint=Number(p.key.slice(-4))%5
  return {...p,card,images,urls:[...new Set(urls.filter(Boolean))],tint,
    source:safe(preview.source),label:platforms[p.platform]+' · '+names[p.author]}
}
function update(){
  let local=[]
  try{local=fromNotes(storage('notes:v1',[]))}catch{}
  const rows=combine(...['note-links','tumblr','remote','live','sal','hamilton'].map(name=>feeds.get(name)||[]),local)
  const next=JSON.stringify([rows,art])
  if(signature!==next){
    signature=next
    items=rows.map(prepare)
    if(detail.open||scrollY>130)pending=true
    else render()
  }
  status()
}
function status(){
  const bar=$('status')
  bar.replaceChildren()
  if(pending){
    const btn=el(bar,'button','','Show updated posts ↑')
    btn.onclick=()=>{scrollTo(0,0);render()}
  }else if(!shown.length)bar.textContent=busy&&!items.length?'Loading posts…':onlySaved?'No saved posts match this view.':'No matching posts.'
  if(notice)el(bar,'span','',notice)
}
async function refresh(){
  if(busy)return
  busy=true
  $('refresh').disabled=true
  failed.clear()
  const errors=[]
  async function load(name){
    try{
      const res=await fetch(new URL('data/'+name+'.json',siteRoot),{cache:'no-cache'})
      if(!res.ok)throw Error()
      const data=await res.json()
      if(name==='link-images')art=data
      else if(name==='note-links')feeds.set(name,data.map(([id,day,text])=>({
        key:'substack:'+id,platform:'substack',author:'hamilton',day,time:Date.parse(day+'T00:00:00'),
        linkOnly:true,text,images:[],links:[],url:'https://substack.com/@hamiltondunwoody/note/c-'+id
      })))
      else feeds.set(name,read(name==='tumblr'?'hamilton':name,data))
    }catch{errors.push(name)}
  }
  await Promise.all(['sal','hamilton','tumblr','note-links','link-images'].map(load))
  update()
  await Promise.all(Object.entries(sources).map(async ([key,url])=>{
    let rows
    if(key==='live'){
      for(const v of [Math.floor(Date.now()/900000),Date.now()]){
        try{rows=await pull(key,url+'?reader=bot-feed&v='+v)}catch{}
        if(rows?.length)break
      }
      if(!rows?.length)errors.push('live Tumblr')
    }else try{rows=await pull(key,url)}catch{}
    if(rows?.length){feeds.set(key==='live'?'live':'remote',rows);update()}
  }))
  lastCheck=Date.now()
  notice=errors.length?'Showing available posts. Could not refresh '+errors.join(', ')+'.':''
  busy=false
  $('refresh').disabled=false
  status()
}
function face(parent,p,large=false){
  const box=el(parent,'span','face')
  function words(){
    box.classList.add('words','t'+p.tint)
    box.textContent=p.text||p.card.title||p.label
    if(!large)schedule()
  }
  const urls=p.urls.filter(url=>!failed.has(url))
  if(!urls.length)words()
  else{
    const img=el(box,'img')
    img.alt=p.images[0]?.alt||p.card.title||p.text.slice(0,120)
    img.referrerPolicy='no-referrer'
    img.decoding='async'
    img.style.aspectRatio=ratios.get(p.key)||aspects[urls[0].split('/').pop()]||'1'
    img.onload=()=>{
      if(!img.naturalWidth)return img.onerror()
      const ratio=img.naturalWidth/img.naturalHeight
      if(new URL(img.src).origin===location.origin){
        try{
          const canvas=document.createElement('canvas')
          canvas.width=canvas.height=32
          const ctx=canvas.getContext('2d')
          ctx.drawImage(img,0,0,32,32)
          const pixels=ctx.getImageData(0,0,32,32).data
          let visible=false
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i+3]>10&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<247){visible=true;break}
          }
          if(!visible)return img.onerror()
        }catch{}
      }
      img.style.aspectRatio=ratio
      if(ratios.get(p.key)!==ratio){ratios.set(p.key,ratio);schedule()}
    }
    img.onerror=()=>{
      failed.add(img.getAttribute('src'))
      if(urls.length)img.src=urls.shift()
      else{img.remove();words()}
    }
    img.src=urls.shift()
  }
  if(!large)icon(el(parent,'span','badge'),p.platform+'-mark','mark')
  return box
}

// Position by shortest column in chronological DOM order. Scroll itself stays native.
let raf=0
function schedule(){
  if(!raf)raf=requestAnimationFrame(()=>{raf=0;layout()})
}
function layout(){
  const css=getComputedStyle(grid),count=Number(css.getPropertyValue('--cols')),gap=parseFloat(css.getPropertyValue('--gap'))
  const width=(grid.clientWidth-gap*(count-1))/count
  const heights=Array(count).fill(0)
  const nodes=Array.from(grid.children)
  for(const node of nodes)node.style.width=width+'px'
  const sizes=nodes.map(node=>node.offsetHeight)
  nodes.forEach((node,i)=>{
    const col=heights.indexOf(Math.min(...heights))
    node.style.left=col*(width+gap)+'px'
    node.style.top=heights[col]+'px'
    heights[col]+=sizes[i]+gap
  })
  grid.style.height=Math.max(...heights)+'px'
  positions=nodes.map((node,i)=>({node,top:parseFloat(node.style.top),height:sizes[i]}))
  shade()
}
let lastWidth=0
new ResizeObserver(([entry])=>{
  if(lastWidth!==entry.contentRect.width){lastWidth=entry.contentRect.width;schedule()}
}).observe(grid)
// Follow the visible edge, including Safari's changing browser chrome.
// Cache tile positions so scrolling only reads viewport/grid geometry once.
let positions=[],shadeFrame=0
function shade(){
  const view=window.visualViewport
  const height=view?.height||innerHeight
  const bottom=height+(view?.offsetTop||0)
  const edge=bottom-grid.getBoundingClientRect().top
  const remaining=Math.max(0,document.documentElement.scrollHeight-scrollY-bottom)
  for(const item of positions){
    const distance=Math.min(210,height*.24,item.height*.9)
    const t=reduce.matches||!distance ? 1 : Math.min(1,Math.max(0,edge-item.top)/distance)
    // Let even short final tiles reach full opacity at the end of the page.
    const progress=Math.max(t,1-remaining/100)
    const opacity=progress>=1?'':(progress*progress*(3-2*progress)).toFixed(3)
    if(item.opacity!==opacity){item.node.style.opacity=opacity;item.opacity=opacity}
  }
}
function queueShade(){
  if(!shadeFrame)shadeFrame=requestAnimationFrame(()=>{shadeFrame=0;shade()})
}
for(const target of [window,window.visualViewport]){
  target?.addEventListener('scroll',queueShade,{passive:true})
  target?.addEventListener('resize',queueShade)
}
reduce.addEventListener('change',queueShade)
new ResizeObserver(queueShade).observe($('status'))
function render(){
  pending=false
  shown=select(items,platform,$('q').value,onlySaved?saved:null,false)
  grid.classList.toggle('single',single)
  $('layout').querySelector('use').setAttribute('href',single?'#two':'#one')
  $('layout').setAttribute('aria-label',single?'Switch to grid':'Switch to one column')
  $('saved').setAttribute('aria-pressed',onlySaved)
  grid.replaceChildren()
  shown.forEach((p,i)=>{
    const tile=el(grid,'button','tile')
    tile.dataset.key=p.key
    tile.setAttribute('aria-label',p.label+' · '+p.text)
    face(tile,p)
    tile.onclick=()=>openPost(i)
  })
  layout()
  status()
}
function reset(){window.scrollTo(0,0);render()}
for(const b of document.querySelectorAll('[data-p]'))b.onclick=()=>{
  platform=b.dataset.p
  for(const tab of document.querySelectorAll('[data-p]'))tab.setAttribute('aria-pressed',tab===b)
  reset()
}
$('saved').onclick=()=>{onlySaved=!onlySaved;reset()}
$('layout').onclick=()=>{
  const anchor=Array.from(grid.children).find(n=>n.getBoundingClientRect().bottom>120)
  const top=anchor?.getBoundingClientRect().top
  single=!single
  persist('gallery-single',single)
  grid.classList.toggle('single',single)
  layout()
  $('layout').querySelector('use').setAttribute('href',single?'#two':'#one')
  $('layout').setAttribute('aria-label',single?'Switch to grid':'Switch to one column')
  if(anchor&&scrollY>0)window.scrollBy(0,anchor.getBoundingClientRect().top-top)
}
$('find').onclick=()=>{
  $('searchbox').hidden=!$('searchbox').hidden
  $('find').setAttribute('aria-expanded',!$('searchbox').hidden)
  if($('searchbox').hidden){$('q').value='';$('find').focus();reset()}
  else $('q').focus()
}
$('cancel').onclick=()=>$('find').click()
$('q').oninput=reset
$('q').onkeydown=e=>{if(e.key==='Escape')$('find').click()}
$('refresh').onclick=()=>{signature='';window.scrollTo(0,0);refresh()}
function check(){if(!document.hidden&&Date.now()-lastCheck>=900000)refresh()}
setInterval(check,60000)
document.addEventListener('visibilitychange',check)
window.addEventListener('scroll',()=>{if(pending&&!detail.open&&scrollY===0)render()},{passive:true})

function saveState(){
  const active=saved.has(shown[current].key)
  $('pin').setAttribute('aria-pressed',active)
  $('pin').setAttribute('aria-label',active?'Remove bookmark':'Save post')
}
$('pin').onclick=()=>{
  const key=shown[current].key
  if(saved.has(key))saved.delete(key)
  else saved.add(key)
  persist('saved',[...saved])
  saveState()
}
function present(index){
  current=index
  const p=shown[index]
  reader.replaceChildren()
  detail.scrollTop=0
  $('position').textContent=(index+1)+' / '+shown.length
  $('previous').disabled=index===0
  $('nextpost').disabled=index===shown.length-1
  saveState()
  const links=new Set([...p.links,p.source].filter(u=>u&&u!==p.url))
  const destination=links.values().next().value||p.url
  const hero=link(reader,destination,'hero')
  hero.setAttribute('aria-label',destination===p.url?'Open original post on '+platforms[p.platform]:'Visit '+new URL(destination).hostname)
  face(hero,p,true)
  const copy=el(reader,'div','copy')
  const by=link(copy,p.url,'byline')
  const portrait=el(by,'img')
  portrait.alt=''
  portrait.src=siteRoot.href+'media/'+({x:'x.jpg',substack:'substack.jpg',tumblr:'tumblr.png'})[p.platform]
  const author=el(by,'strong','',names[p.author])
  const date=new Date(p.day?p.day+'T12:00:00':p.time)
  const stamp=date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+
    (p.day?'':' · '+date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))
  el(author,'small','',platforms[p.platform]+' · '+stamp)
  if(!hero.querySelector('.words'))el(copy,'p','',p.text)
  const credit=p.images[0]?.credit
  if(credit)el(copy,'span','credit',credit)
  for(const url of links)link(copy,url,'out',p.card.title||new URL(url).hostname.replace(/^www\./,''))
  icon(link(copy,p.url,'go','Open on '+platforms[p.platform]),'open')
}
function motion(reverse){
  const tile=grid.children[current]
  const hero=reader.querySelector('.hero')
  const from=tile.getBoundingClientRect(),to=hero.getBoundingClientRect()
  if(from.bottom<0||from.top>innerHeight||to.bottom<60||!to.height)return
  const frames=[
    {transform:'translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px) scale('+from.width/to.width+','+from.height/to.height+')',borderRadius:'26px',overflow:'hidden'},
    {transform:'translate(0,0) scale(1)',borderRadius:'0px',overflow:'hidden'}
  ]
  return animate(hero,reverse?frames.reverse():frames,reverse?280:420)
}
function openPost(i){
  if(detail.open||closing)return
  present(i)
  detail.showModal()
  history.pushState({gallery:true},'',location.href)
  motion(false)
  animate(detail,[{opacity:0},{opacity:1}],180)
  animate(reader.querySelector('.copy'),[{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],300,115)
}
function move(delta){
  if(closing||!detail.open||!shown[current+delta])return
  present(current+delta)
  animate(reader,[{opacity:.2,transform:'translateX('+delta*54+'px)'},{opacity:1,transform:'none'}],300)
}
async function closePost(){
  if(!detail.open||closing)return
  closing=true
  const returning=motion(true)
  const fade=animate(detail,[{opacity:1},{opacity:0}],returning?255:170)
  try{await (returning||fade)?.finished}catch{}
  detail.close()
  reader.replaceChildren()
  closing=false
  if(onlySaved||pending&&scrollY===0)render()
}
function back(){
  if(closing)return
  if(history.state?.gallery)history.back()
  else closePost()
}
window.addEventListener('popstate',closePost)
detail.oncancel=e=>{e.preventDefault();back()}
$('back').onclick=back
$('previous').onclick=()=>move(-1)
$('nextpost').onclick=()=>move(1)
detail.onkeydown=e=>{
  if(e.key==='ArrowRight')move(1)
  if(e.key==='ArrowLeft')move(-1)
}
let start=null,blockClick=0
reader.addEventListener('touchstart',e=>{
  const t=e.touches[0]
  start=e.touches.length===1?{x:t.clientX,y:t.clientY,top:detail.scrollTop<=0}:null
},{passive:true})
reader.addEventListener('touchcancel',()=>{start=null})
reader.addEventListener('touchend',e=>{
  if(!start)return
  const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y
  const down=start.top&&dy>95&&dy>Math.abs(dx)*1.6
  start=null
  if(Math.max(Math.abs(dx),Math.abs(dy))>15)blockClick=performance.now()+360
  if(down)back()
  else if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.6)move(dx<0?1:-1)
},{passive:true})
reader.addEventListener('click',e=>{if(performance.now()<blockClick||closing)e.preventDefault()},true)
window.addEventListener('storage',e=>{
  if(e.key==='bot-feed:saved'){
    saved=new Set(storage('saved',[]))
    if(detail.open)saveState()
    else if(onlySaved)render()
  }
})
refresh()
