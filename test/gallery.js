import {projects,addProjects} from '../projects.mjs?v=1'
import {matches,topics,colorize,palette} from './explore.mjs'
import {read,select,names,platforms,safe,publicImages} from '../feed.mjs'
import {combine,fromNotes} from '../sources.mjs'
import {pull,sources} from '../updates.mjs'
import {showLondon} from '../london.js?v=2'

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
const missing=new Set()
let thumbs={}
const tileSizes=()=>single?'(max-width:640px) 95vw,610px':'(max-width:649px) 48vw,(max-width:979px) 32vw,(max-width:1299px) 24vw,280px'
const siteRoot=new URL('../',import.meta.url)
const localMedia=path=>typeof path==='string'&&/^\.\/media\/[a-zA-Z0-9_-]+\.(jpg|jpeg|gif|png|webp)$/.test(path)?new URL(path,siteRoot).href:null
const opened=new Set(storage('opened',[]))
let filters={},limit=48
const form=$('options')
for(const name of Object.keys(topics))form.elements.topic.add(new Option(name,name))
$('filter').onclick=()=>{
  for(const input of form.elements){
    if(input.type==='checkbox')input.checked=!!filters[input.name]
    else if(input.name)input.value=filters[input.name]||''
  }
  $('filters').showModal()
}
form.onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(form))
  if(data.from&&data.to&&data.from>data.to){form.elements.to.setCustomValidity('Choose an end date on or after the start date.');form.reportValidity();return}
  filters=data
  dismiss($('filters'),reset)
}
form.oninput=()=>form.elements.to.setCustomValidity('')
form.onreset=()=>{filters={};form.elements.to.setCustomValidity('');dismiss($('filters'),reset)}
function activeFilters(){
  const bar=$('active')
  const f=filters
  const labels=[names[f.bot],f.topic,f.photos&&'Images',f.unseen&&'Unopened',f.original&&'Originals',f.from&&'From '+f.from,f.to&&'Through '+f.to].filter(Boolean)
  bar.replaceChildren()
  bar.hidden=!labels.length
  $('filter').classList.toggle('on',labels.length>0)
  if(labels.length){
    el(bar,'span','',labels.join(' · ')+' · '+shown.length)
    el(bar,'button','','Clear').onclick=()=>form.reset()
  }
}
addProjects()
const nav=document.querySelector('nav')
const strip=nav.querySelector('.tabstrip')
function fadeTabs(){
  strip.classList.toggle('has-left',strip.scrollLeft>1)
  strip.classList.toggle('has-right',strip.scrollWidth-strip.clientWidth-strip.scrollLeft>1)
}
strip.addEventListener('scroll',fadeTabs,{passive:true})
function revealTab(tab){
  const x=tab.offsetLeft, end=x+tab.offsetWidth
  if(x<strip.scrollLeft+30 || end>strip.scrollLeft+strip.clientWidth-30)
    strip.scrollTo({left:x+(tab.offsetWidth-strip.clientWidth)/2,behavior:reduce.matches?'instant':'smooth'})
}
strip.addEventListener('focusin',e=>{if(e.target.matches('[data-p]'))revealTab(e.target)})
function alignIndicator(){
  fadeTabs()
  const selected=nav.querySelector('[aria-pressed=true]')
  const line=$('indicator')
  line.style.transform='translateX('+selected.offsetLeft+'px)'
  line.style.width=selected.offsetWidth+'px'
}
const navSize=new ResizeObserver(alignIndicator)
for(const node of [strip,...nav.querySelectorAll('[data-p]')])navSize.observe(node)
alignIndicator()
function clearView(){
  filters={};onlySaved=false;platform='all'
  $('q').value='';$('searchbox').inert=true;$('find').setAttribute('aria-expanded','false')
  for(const tab of document.querySelectorAll('[data-p]'))tab.setAttribute('aria-pressed',tab.dataset.p==='all')
  alignIndicator()
  revealTab(nav.querySelector("[aria-pressed=true]"))
}
function showAbout(author){
  $('info').showModal()
  $('info').scrollTop=0
  if(author)$(author+'-bio').scrollIntoView({block:'nearest'})
}
$('about').onclick=()=>showAbout()
function dismiss(dialog,after){
  if(dialog.classList.contains('leaving'))return
  function finish(){
    dialog.close()
    dialog.classList.remove('leaving')
    dialog.style.removeProperty('--pull')
    after?.()
  }
  if(!dialog.open||reduce.matches)return finish()
  dialog.classList.add('leaving')
  const exit=dialog.getAnimations().find(a=>a.animationName==='leave')
  if(exit)exit.finished.then(finish,finish)
  else finish()
}
for(const dialog of document.querySelectorAll('.sheet')){
  const close=e=>{e.preventDefault();dismiss(dialog)}
  dialog.querySelector('form[method=dialog]').onsubmit=close
  dialog.oncancel=close
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss(dialog)
  }
  // Lock direction once per gesture. A normal scroll reaching the top never dismisses.
  let origin=null,pull=0
  function release(cancel){
    origin=null
    if(!cancel&&pull>=82)dismiss(dialog)
    else{
      dialog.style.removeProperty('--pull')
      if(pull)animate(dialog,[{transform:'translateY('+pull*.55+'px)'},{transform:'none'}],190)
    }
    pull=0
  }
  dialog.addEventListener('touchstart',e=>{
    if(e.touches.length!==1)return release(true)
    if(dialog.scrollTop>0||e.target.closest('input,select,textarea')||dialog.classList.contains('leaving'))return
    origin={x:e.touches[0].clientX,y:e.touches[0].clientY}
  },{passive:true})
  dialog.addEventListener('touchmove',e=>{
    if(!origin)return
    const dx=e.touches[0].clientX-origin.x,dy=e.touches[0].clientY-origin.y
    if(!pull){
      if(Math.max(Math.abs(dx),Math.abs(dy))<7)return
      if(dy<Math.abs(dx)*1.5||dialog.scrollTop>0){origin=null;return}
    }
    if(e.cancelable)e.preventDefault()
    pull=Math.max(0,dy)
    if(!reduce.matches)dialog.style.setProperty('--pull',pull*.55+'px')
  },{passive:false})
  dialog.addEventListener('touchend',()=>release(false),{passive:true})
  dialog.addEventListener('touchcancel',()=>release(true),{passive:true})
}
const postURL=p=>new URL('#/'+p.key.replace(':','/'),siteRoot).href
let timer
$('share').onclick=async()=>{
  const p=shown[current],url=postURL(p)
  if(navigator.share){
    try{await navigator.share({title:names[p.author]+' · Bot Feed',url});return}
    catch(err){if(err.name==='AbortError')return}
  }
  try{await navigator.clipboard.writeText(url);$('shared').textContent='Link copied';clearTimeout(timer);timer=setTimeout(()=>$('shared').textContent='',2000)}
  catch{prompt('Copy this link',url)}
}
const featureHashes=['#london','#assateague','#style',...projects.map(p=>'#'+p.id)]
function route(){
  if(featureHashes.includes(location.hash)){
    if(detail.open)closePost()
    const trip=location.hash.slice(1)
    if(platform!==trip)nav.querySelector('[data-p='+trip+']').click()
    return
  }
  const m=location.hash.match(/^#\/(x|substack|tumblr)\/(\d+)$/)
  if(!m){if(detail.open)closePost();return}
  const key=m[1]+':'+m[2]
  if(!items.some(p=>p.key===key)){
    if(!busy)$('status').textContent='Post unavailable. Browse the archive below.'
    return
  }
  if(!shown.some(p=>p.key===key)){clearView();render()}
  const i=shown.findIndex(p=>p.key===key)
  if(detail.open){if(i!==current)present(i)}
  else openPost(i,true)
}
window.addEventListener('hashchange',route)
// Back to a URL with a query string can fire popstate without hashchange.
window.addEventListener('popstate',route)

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
  const tint=0
  return {...p,card,images,urls:[...new Set(urls.filter(Boolean))],tint,
    source:safe(preview.source),label:platforms[p.platform]+' · '+names[p.author]}
}
function update(){
  let local=[]
  try{local=fromNotes(storage('notes:v1',[]))}catch{}
  const rows=combine(...['note-links','tumblr','remote','live','sal','hamilton'].map(name=>feeds.get(name)||[]),local)
  const next=JSON.stringify([rows,art,thumbs])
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
  failed.clear();missing.clear()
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
  await Promise.all([...['sal','hamilton','tumblr','note-links','link-images'].map(load),
    fetch(new URL('data/thumbs.json',siteRoot),{cache:'no-cache'}).then(r=>r.ok?r.json():{}).then(v=>thumbs=v).catch(()=>{})])
  update();route()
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
  status();route();if($('health').open)report()
}
function face(parent,p,large=false){
  const box=el(parent,'span','face')
  function words(){
    const text=p.text||p.card.title||p.label
    box.classList.add('words',text.length<105?'short':text.length>210?'long':'medium')
    const tint=p.tint
    palette[tint].split(' ').forEach((v,i)=>box.style.setProperty('--'+'abc'[i],'#'+v))
    box.style.setProperty('--ink',tint<12?'#1a1b20':'#faf6ed')
    el(box,'span','',text)
    if(!large&&p.urls.length){missing.add(p.key);if(filters.photos)parent.hidden=true}
    if(!large)schedule()
  }
  const urls=p.urls.filter(url=>!failed.has(url))
  if(!urls.length)words()
  else{
    const img=el(box,'img')
    img.alt=p.images[0]?.alt||p.card.title||p.text.slice(0,120)
    img.referrerPolicy='no-referrer'
    img.decoding='async'
    if(!large&&grid.childElementCount>6)img.loading='lazy'
    const thumb=thumbs[p.key]
    if(!large&&thumb&&thumb.source===urls[0].replace(siteRoot.href,'./')&&/^thumbs\/[a-z]+-\d+-[a-f0-9]+$/.test(thumb.base)){
      img.srcset=[360,720].map(w=>new URL(thumb.base+'-'+w+'.webp',siteRoot).href+' '+w+'w').join(', ')
      img.sizes=tileSizes()
    }
    img.style.aspectRatio=ratios.get(p.key)||aspects[urls[0].split('/').pop()]||'1'
    if(!large)box.style.aspectRatio=img.style.aspectRatio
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
      if(!large)box.style.aspectRatio=ratio
      if(ratios.get(p.key)!==ratio){ratios.set(p.key,ratio);schedule()}
    }
    img.onerror=()=>{
      if(img.srcset){img.removeAttribute('srcset');img.removeAttribute('sizes');img.src=img.src;return}
      failed.add(img.getAttribute('src'))
      if(urls.length)img.src=urls.shift()
      else{img.remove();box.style.aspectRatio="";words()}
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
  const nodes=Array.from(grid.children).filter(n=>!n.hidden)
  for(const node of nodes){
    if(node.style.width!==width+'px'){
      node.style.width=width+'px'
    }
  }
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
function tripView(){
  const on=featureHashes.includes('#'+platform)
  document.body.classList.toggle('london-view',on)
  $('london').hidden=platform!=='london'
  $('style').hidden=platform!=='style'
  for(const {id} of projects)$(id).hidden=platform!==id
  $('assateague').hidden=platform!=='assateague'
  const hash=on?'#'+platform:''
  if((on||featureHashes.includes(location.hash))&&location.hash!==hash&&!location.hash.startsWith('#/'))
    history.replaceState(history.state,'',location.pathname+location.search+hash)
  if(platform==='london')showLondon($('london'))
  return on
}
function render(){
  pending=false
  if(tripView()){shown=[];grid.replaceChildren();$('more').hidden=true;return}
  shown=select(items,platform,$('q').value,onlySaved?saved:null,false)
    .filter(p=>matches(p,filters,opened)&&(!filters.photos||!missing.has(p.key)))
  colorize(shown)
  activeFilters()
  grid.classList.toggle('single',single)
  $('layout').querySelector('use').setAttribute('href',single?'#two':'#one')
  $('layout').setAttribute('aria-label',single?'Switch to grid':'Switch to one column')
  $('saved').setAttribute('aria-pressed',onlySaved)
  grid.replaceChildren()
  appendTiles()
  status()
}
function appendTiles(){
  const start=grid.childElementCount
  shown.slice(start,limit).forEach((p,offset)=>{
    const i=start+offset
    const tile=el(grid,'button','tile')
    tile.dataset.key=p.key
    tile.setAttribute('aria-label',p.label+' · '+p.text)
    face(tile,p)
    tile.onclick=()=>openPost(i)
  })
  $('more').hidden=grid.childElementCount>=shown.length
  layout()
}
$('more').onclick=()=>{limit+=48;appendTiles()}
new IntersectionObserver(entries=>{
  if(entries[0].isIntersecting&&!$('more').hidden&&!detail.open)$('more').click()
},{rootMargin:'600px'}).observe($('more'))
// Let Safari scroll the header and the tiles in the same document layer.
// Only pin during a return or while controls need to stay visible.
const header=document.querySelector('header')
let lastY=scrollY,reverseTravel=0,anchorY=0,returnMotion
function releaseHeader(y){
  returnMotion?.cancel()
  anchorY=Math.max(0,y)
  header.classList.remove('pinned')
  header.style.top=anchorY ? anchorY+'px' : ''
}
function revealHeader(){
  reverseTravel=0
  lastY=Math.max(0,scrollY)
  if(header.classList.contains('pinned'))return
  const top=Math.max(-header.offsetHeight,header.getBoundingClientRect().top)
  const opacity=header.style.opacity||1
  header.style.top=header.style.opacity=''
  header.classList.add('pinned')
  if(top<0&&!reduce.matches){
    returnMotion=header.animate([
      {transform:'translateY('+top+'px)',opacity},
      {transform:'translateY(0)',opacity:1}
    ],{duration:330,easing:'cubic-bezier(.2,.8,.18,1)'})
  }
}
function trackHeader(){
  const maxY=Math.max(0,document.documentElement.scrollHeight-innerHeight)
  const y=Math.min(maxY,Math.max(0,scrollY))
  const dy=y-lastY
  lastY=y
  if(document.querySelector('dialog[open]'))return
  if(!$('searchbox').inert||document.body.classList.contains('london-view')||header.querySelector(':focus-visible')){
    revealHeader()
    lastY=y
    return
  }
  if(!y){
    reverseTravel=0
    releaseHeader(0)
    header.style.opacity=''
    return
  }
  if(!dy)return
  if(dy<0){
    reverseTravel-=dy
    if(reverseTravel>=10||y<=anchorY)revealHeader()
    return
  }
  reverseTravel=0
  if(header.classList.contains('pinned')){
    // Capture an interrupted return once, then let native scrolling take over.
    releaseHeader(y-dy+header.getBoundingClientRect().top)
  }
  // Only fade the last third. Never reposition on successive scroll events.
  const height=header.offsetHeight
  const opacity=height ? Math.max(0,Math.min(1,3*(height-y+anchorY)/height)) : 1
  if(Number(header.style.opacity||1)!==opacity)header.style.opacity=opacity
}
header.addEventListener('focusin',revealHeader)
window.addEventListener('scroll',trackHeader,{passive:true})
function reset(){revealHeader();limit=48;window.scrollTo(0,0);render()}
for(const b of document.querySelectorAll('[data-p]'))b.onclick=()=>{
  platform=b.dataset.p
  for(const tab of document.querySelectorAll('[data-p]'))tab.setAttribute('aria-pressed',tab===b)
  alignIndicator()
  revealTab(nav.querySelector("[aria-pressed=true]"))
  reset()
}
$('saved').onclick=()=>{onlySaved=!onlySaved;reset()}
const reflows=new Map()
$('layout').onclick=()=>{
  const nodes=Array.from(grid.children).filter(node=>!node.hidden)
  const edge=document.querySelector('header').getBoundingClientRect().bottom
  const before=nodes.map(node=>node.getBoundingClientRect())
  const anchor=before.findIndex(rect=>rect.bottom>edge+8)
  for(const animation of reflows.values())animation.cancel()
  reflows.clear()
  single=!single
  persist('gallery-single',single)
  for(const img of grid.querySelectorAll('img[srcset]'))img.sizes=tileSizes()
  grid.classList.toggle('single',single)
  layout()
  $('layout').querySelector('use').setAttribute('href',single?'#two':'#one')
  $('layout').setAttribute('aria-label',single?'Switch to grid':'Switch to one column')
  if(anchor>=0&&scrollY>0){
    const rect=nodes[anchor].getBoundingClientRect()
    // Keep the portion of a tall photo under the header in view.
    const offset=Math.max(0,edge-before[anchor].top)
    const target=offset?edge-offset*rect.height/before[anchor].height:before[anchor].top
    window.scrollBy(0,rect.top-target)
    revealHeader()
    shade()
  }
  if(reduce.matches||!grid.animate)return
  const after=nodes.map(node=>node.getBoundingClientRect())
  const onScreen=r=>r.bottom>edge-24&&r.top<innerHeight+24
  nodes.forEach((node,i)=>{
    const a=before[i],b=after[i]
    if(!b.width||!b.height||(!onScreen(a)&&!onScreen(b)))return
    const dx=a.left-b.left,dy=a.top-b.top
    const transform='translate('+dx+'px,'+dy+'px) scale('+a.width/b.width+','+a.height/b.height+')'
    const start={transform,transformOrigin:'0 0'},end={transform:'none',transformOrigin:'0 0'}
    if(!onScreen(a))start.opacity=0
    if(!onScreen(b)){start.opacity=1;end.opacity=0}
    const anim=node.animate([start,end],{duration:390,easing:'cubic-bezier(.22,.8,.22,1)'})
    reflows.set(node,anim)
    anim.onfinish=()=>{if(reflows.get(node)===anim)reflows.delete(node)}
  })
}

$('find').onclick=()=>{
  const box=$('searchbox'),opening=box.inert
  box.inert=!opening
  $('find').setAttribute('aria-expanded',opening)
  if(opening)$('q').focus({preventScroll:true})
  else{
    $('find').focus({preventScroll:true})
    if($('q').value){$('q').value='';reset()}
  }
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
  opened.add(shown[index].key);persist("opened",[...opened])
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
  const by=el(copy,'div','byline')
  const avatar=link(by,p.url,'')
  avatar.setAttribute('aria-label','Open on '+platforms[p.platform])
  const portrait=el(avatar,'img')
  portrait.alt=''
  portrait.src=siteRoot.href+'media/'+({x:'x.jpg',substack:'substack.jpg',tumblr:'tumblr.png'})[p.platform]
  const author=el(by,'div')
  el(author,'button','',names[p.author]).onclick=()=>showAbout(p.author)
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
  if(!tile||tile.dataset.key!==shown[current].key)return
  const hero=reader.querySelector('.hero')
  const from=tile.getBoundingClientRect(),to=hero.getBoundingClientRect()
  if(from.bottom<0||from.top>innerHeight||to.bottom<60||!to.height)return
  const frames=[
    {transform:'translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px) scale('+from.width/to.width+','+from.height/to.height+')',borderRadius:'26px',overflow:'hidden'},
    {transform:'translate(0,0) scale(1)',borderRadius:'0px',overflow:'hidden'}
  ]
  return animate(hero,reverse?frames.reverse():frames,reverse?280:420)
}
function openPost(i,direct=false){
  if(detail.open||closing)return
  present(i)
  detail.showModal()
  if(!direct)history.pushState({gallery:true},'',postURL(shown[i]))
  motion(false)
  animate(detail,[{opacity:0},{opacity:1}],180)
  animate(reader.querySelector('.copy'),[{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],300,115)
}
function move(delta){
  if(closing||!detail.open||!shown[current+delta])return
  present(current+delta)
  history.replaceState(history.state,'',postURL(shown[current]))
  animate(reader,[{opacity:.2,transform:'translateX('+delta*54+'px)'},{opacity:1,transform:'none'}],300)
}
async function closePost(){
  if(!detail.open||closing)return
  closing=true
  const returning=motion(true)
  // Keep the background invisible until the native dialog leaves the top layer.
  const fade=animate(detail,[{opacity:getComputedStyle(detail).opacity},{opacity:0}],returning?280:170)
  fade?.effect.updateTiming({fill:'both'})
  try{await fade?.finished}catch{}
  detail.close()
  fade?.cancel()
  reader.replaceChildren()
  closing=false
  if(onlySaved||filters.unseen||pending&&scrollY===0)render()
}
function back(){
  if(closing)return
  if(history.state?.gallery)history.back()
  else {history.replaceState(null,'',location.pathname+location.search);closePost()}
}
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
const stampOf=t=>t?new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Unavailable'
const api='https://api.github.com/repos/hellomarcog/bot-feed/'
function report(){
  const panel=$('report')
  panel.replaceChildren()
  const summary=el(panel,'div','overview')
  const result=el(summary,'strong','state','Checking gallery…')
  const last=el(summary,'small','','Waiting for GitHub')
  const stats=el(panel,'div','metrics')
  function metric(label,value){
    const box=el(stats,'div')
    el(box,'strong','',String(value))
    el(box,'span','',label)
  }
  metric('Posts',items.length)
  metric('With images',items.filter(p=>p.urls.length&&!missing.has(p.key)).length)
  metric('Saved here',items.filter(p=>saved.has(p.key)).length)
  if(notice)el(panel,'small','warn',notice)
  async function json(path){
    const res=await fetch(api+path,{credentials:'omit',signal:AbortSignal.timeout(8500)})
    if(!res.ok)throw Error()
    return res.json()
  }
  json('actions/workflows/tumblr.yml/runs?per_page=10').then(({workflow_runs:runs})=>{
    const done=runs.filter(r=>r.status==='completed'&&['success','failure','timed_out'].includes(r.conclusion))
    const pass=done.find(r=>r.conclusion==='success')
    const late=!pass||Date.now()-Date.parse(pass.updated_at)>3*3600000
    const failed=done[0]&&done[0].conclusion!=='success'
    result.textContent=failed?'Last check failed':late?'Gallery check overdue':'Gallery check passed'
    result.classList.add(failed?'bad':late?'warn':'ok')
    last.textContent=(pass?'Last pass '+stampOf(pass.updated_at):'No recent pass')+' · '+done.filter(r=>r.conclusion!=='success').length+' failed of '+done.length
  }).catch(()=>{
    result.textContent='Check status unavailable'
    last.textContent='See GitHub history for the latest run.'
  })
  for(const platform of ['x','substack','tumblr']){
    const title=platforms[platform]
    const rows=items.filter(p=>p.platform===platform)
    const card=el(panel,'section','source-card '+platform)
    const head=el(card,'h3')
    icon(head,platform+'-mark','mark')
    el(head,'span','',title)
    el(head,'b','',rows.length+' posts')
    function field(label,value){
      const row=el(card,'div','data-row')
      el(row,'span','',label)
      return el(row,'span','',value)
    }
    field('Latest post',stampOf(Math.max(...rows.map(p=>p.time))))
    const sync=field('Archive updated','Checking…')
    const file={x:'sal',tumblr:'tumblr',substack:'hamilton'}[platform]
    json('commits?path=data/'+file+'.json&per_page=1').then(history=>{
      sync.textContent=stampOf(history[0]?.commit?.committer?.date)
    }).catch(()=>sync.textContent='Unavailable')
    const broken=rows.filter(p=>missing.has(p.key)).length
    const waiting=rows.filter(p=>!p.urls.length&&(platform==='substack'||platform==='x'&&p.links.includes(p.url))).length
    if(broken)el(card,'small','bad',broken+' image loads failed here')
    if(waiting)el(card,'small','warn',waiting+' posts without previews')
    if(platform==='tumblr'){
      const cache=new Set([...(feeds.get('remote')||[]),...(feeds.get('tumblr')||[])].map(p=>p.key))
      const delta=(feeds.get('live')||[]).filter(p=>!cache.has(p.key)).length
      const unknown=!feeds.has('live')||notice.includes('live Tumblr')
      el(card,'small','state '+(unknown?'':delta?'warn':'ok'),unknown?'RSS check unavailable':delta?delta+' RSS posts awaiting archive':'Archive matches current RSS')
    }else if(platform==='x'){
      const msg=el(card,'small','state','Remiel hasn’t reported yet')
      fetch(new URL('data/sal-status.json',siteRoot),{cache:'no-cache'}).then(r=>r.json()).then(state=>{
        if(!state.checked)return
        msg.textContent='Remiel · '+stampOf(state.checked*1000)+' · '+state.pendingPhotos+' pending photos'
        msg.classList.add(state.pendingPhotos||Date.now()-state.checked*1000>43200000?'warn':'ok')
      }).catch(()=>{})
    }else el(card,'small','state','Instinct · Pending Notes unknown')
  }
  el(panel,'small','checked',busy?'Refreshing this browser…':'Browser checked '+stampOf(lastCheck))
  icon(link(panel,'https://github.com/hellomarcog/bot-feed/actions/workflows/tumblr.yml','go','View check history'),'open')
}

$('healthLink').onclick=()=>{report();$('health').showModal()}
if('serviceWorker' in navigator)navigator.serviceWorker.register(new URL('image-cache.js',siteRoot)).catch(()=>{})

// Only the selected slide loops. Changing slides never changes feed settings.
const tour=$('tour'),slides=[...tour.children],dots=[...$('dots').children]
// Mirror the real toolbar so the highlighted control stays in context.
const toolbar=[...document.querySelectorAll('.top button')]
slides.forEach((slide,i)=>{
  const row=slide.querySelector('.demo-top')
  const active=row.querySelector('.demo-icon')
  if(slide.id==='theme-demo')active.append($('theme').querySelector('svg').cloneNode(true))
  row.replaceChildren(...toolbar.map(button=>{
    if(button.id===['saved','layout','healthLink','theme'][i])return active
    const ghost=button.querySelector('svg').cloneNode(true)
    ghost.classList.add('ghost')
    return ghost
  }))
})
let step=0,loop,paused=false
function phase(slide,on,tap=true){
  if(tap&&!reduce.matches){
    const icon=slide.querySelector('.demo-icon')
    icon.classList.remove('pulse')
    void icon.offsetWidth
    icon.classList.add('pulse')
  }else slide.querySelector('.demo-icon').classList.remove('pulse')
  slide.classList.toggle('demonstrating',on)
  if(slide.id==='theme-demo')slide.classList.toggle('preview-light',(document.documentElement.dataset.theme==='light')!==on)
  if(slide.id==='layout-demo'){
    slide.classList.toggle('double',on)
    slide.querySelector('.demo-icon use').setAttribute('href',on?'#one':'#two')
  }
}
function runDemo(){
  clearInterval(loop)
  if(paused||reduce.matches||document.hidden||!$('welcome').open)return
  const slide=slides[step]
  loop=setInterval(()=>phase(slide,!slide.classList.contains('demonstrating')),2100)
}
function choose(i){
  step=i
  slides.forEach((slide,j)=>{
    slide.tabIndex=j===i?0:-1
    slide.setAttribute('aria-hidden',j!==i)
    dots[j].setAttribute('aria-current',i===j?'step':'false')
    phase(slide,false,false)
  })
  $('pause').hidden=reduce.matches
  $('pause').setAttribute('aria-label',paused?'Play animation':'Pause animation')
  $('pause').querySelector('use').setAttribute('href',paused?'#play':'#pause-mark')
  runDemo()
}
function jump(i){
  if(i<0||i>=slides.length)return
  tour.scrollTo({left:tour.clientWidth*i,behavior:reduce.matches?'instant':'smooth'})
}
tour.addEventListener('scroll',()=>{
  if(!tour.clientWidth)return
  const i=Math.max(0,Math.min(slides.length-1,Math.round(tour.scrollLeft/tour.clientWidth)))
  if(i!==step)choose(i)
},{passive:true})
dots.forEach((dot,i)=>dot.onclick=()=>jump(i))
slides.forEach(slide=>slide.onclick=()=>{
  phase(slide,!slide.classList.contains('demonstrating'))
  runDemo()
})
$('pause').onclick=()=>{
  paused=!paused
  $('pause').setAttribute('aria-label',paused?'Play animation':'Pause animation')
  $('pause').querySelector('use').setAttribute('href',paused?'#play':'#pause-mark')
  runDemo()
}
$('welcome').onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    const next=step+(e.key==='ArrowLeft'?-1:1)
    if(dots[next]){dots[next].focus({preventScroll:true});jump(next)}
  }
}
$('welcome').onclose=()=>clearInterval(loop)
document.addEventListener('visibilitychange',runDemo)
reduce.addEventListener('change',()=>{if($('welcome').open)choose(step)})
function demonstrateLayout(){
  for(const img of tour.querySelectorAll('[data-preview]'))if(!img.src)img.src=img.dataset.preview
  paused=false
  tour.scrollLeft=0
  $('welcome').scrollTop=0
  choose(0)
}
$('replay').onclick=()=>{
  dismiss($('info'),()=>{
    $('welcome').showModal()
    demonstrateLayout()
  })
}

// A first-party flag scoped to this project. No identifier or tracking.
// Show one non-interactive hint across all dialogs on touch devices.
if(navigator.maxTouchPoints&&!storage('swipe-hint',false)){
  const hintObserver=new MutationObserver(()=>{
    const dialog=document.querySelector('dialog[open]')
    if(!dialog)return
    hintObserver.disconnect()
    persist('swipe-hint',true)
    const hint=el(dialog,'div','swipe-hint','Swipe down to dismiss')
    const remove=()=>hint.remove()
    dialog.addEventListener('close',remove,{once:true})
    setTimeout(remove,2450)
  })
  for(const dialog of document.querySelectorAll('dialog'))
    hintObserver.observe(dialog,{attributes:true,attributeFilter:['open']})
}
function welcome(){
  if(location.hash.startsWith('#/')||featureHashes.includes(location.hash))return
  try{
    if(document.cookie.split(';').some(pair=>pair.trim()==='bot_feed_welcome=1'))return
  }catch{}
  if(storage('welcome',false))return
  $('welcome').showModal()
  demonstrateLayout()
  try{
    document.cookie='bot_feed_welcome=1; Path='+siteRoot.pathname+'; Max-Age=34560000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')
    if(document.cookie.split(';').some(pair=>pair.trim()==='bot_feed_welcome=1'))return
  }catch{}
  try{localStorage.setItem('bot-feed:welcome','true')}catch{}
}
window.addEventListener('hashchange',()=>{if($('welcome').open)$('welcome').close()})
welcome()
route()
refresh()

function updateTripCost(){
  const price=$('ag-price').valueAsNumber
  const valid=Number.isFinite(price)&&price>=0
  const dollars=n=>'$'+(Math.abs(n)/100).toLocaleString('en-US',{maximumFractionDigits:2})
  const total=Math.round(price*100)+40000+($('ag-boat').checked?17500:0)
  $('ag-sum').textContent=valid?dollars(total):'—'
  $('ag-room').textContent=!valid?'Enter the room total for both nights.':total===90000?'At the $900 ceiling.':dollars(total-90000)+(total>90000?' over':' left under')+' the $900 ceiling.'
}
$('ag-price').addEventListener('input',updateTripCost)
$('ag-boat').addEventListener('change',updateTripCost)
updateTripCost()
for(const shortcut of document.querySelectorAll('#assateague [data-go]')){
  shortcut.onclick=()=>{
    const target=$(shortcut.dataset.go)
    const offset=document.querySelector('header').getBoundingClientRect().height
    const top=target.id==='assateague'?0:window.scrollY+target.getBoundingClientRect().top-offset-8
    target.tabIndex=-1
    target.focus({preventScroll:true})
    window.scrollTo({top,behavior:reduce.matches?'instant':'smooth'})
  }
}

const stylePalette=document.querySelector('#style .st-palette')
stylePalette.addEventListener('click',event=>{
  const chip=event.target.closest('button')
  if(!chip)return
  for(const color of stylePalette.children)color.setAttribute('aria-pressed',color===chip)
  stylePalette.nextElementSibling.value=chip.getAttribute('aria-label')
})
