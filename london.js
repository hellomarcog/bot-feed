// London trip tab. Data lives in data/london.json.
const el=(parent,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
const day=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const usd=n=>'$'+n.toLocaleString('en-US')
const table=(parent,heads,rows,lowAt)=>{
  const t=el(parent,'table'),h=el(t,'tr')
  for(const x of heads)el(h,'th',x)
  for(const r of rows){const tr=el(t,'tr',null,lowAt&&lowAt(r)?'low':'');for(const c of r.cells)el(tr,'td',c)}
}
const card=(parent,head,lines)=>{const c=el(parent,'div',null,'card');el(c,'b',head);for(const l of lines)if(l)el(c,'div',l)}
async function fetchData(){
  // Raw file first: Pages can lag behind a data-only commit.
  for(const src of ['https://raw.githubusercontent.com/hellomarcog/bot-feed/main/data/london.json','./data/london.json']){
    try{const r=await fetch(src,{cache:'no-store'});if(r.ok)return await r.json()}catch{}
  }
  throw new Error('unavailable')
}
function draw(root,d){
  root.replaceChildren()
  el(root,'h2',d.title,'title')
  el(root,'p',d.trip,'soft')
  el(root,'p','Last checked '+day(d.updated)+'. Updates every other day. Nothing is booked.','soft')
  const low=Math.min(...d.windows.map(w=>w.price))
  el(root,'h2','What counts as a good fare')
  for(const s of d.steal)card(root,s.label,[s.rule])
  el(root,'h2','Total for all 3, nonstop')
  for(const p of d.party)card(root,p.dates+': '+p.basic+' without checked bags',[p.bag+' with one checked bag each',p.note])
  el(root,'p',d.bags,'soft')
  el(root,'p',d.booking,'soft')
  el(root,'h2','Cheapest nonstop by dates')
  el(root,'p','Google Flights, one adult, round trip, Dulles to Heathrow. Green is the lowest found. Checked bags not included. Where airlines tie, one is shown.','soft')
  table(root,['Leave','Return','Per ticket','Airline'],d.windows.map(w=>({price:w.price,cells:[day(w.out),day(w.back),usd(w.price),w.airline]})),r=>r.price===low)
  el(root,'h2','Price history')
  table(root,['Checked','Lowest per ticket','All 3, Aug 10 to 24'],d.history.map(h=>({cells:[day(h.date),usd(h.lowest),usd(h.party_basic_aug10)]})).reverse())
  el(root,'h2','Other ways to go')
  for(const a of d.alternatives)card(root,a.label,[a.detail])
  el(root,'h2','Hotel shortlist')
  el(root,'p',d.hotel_note,'soft')
  for(const h of d.hotels)card(root,h.name,[h.area+' · '+h.rating,h.room,h.price,h.extra])
}
let loading=false
export async function showLondon(root){
  if(loading)return
  loading=true
  if(!root.childElementCount)el(root,'p','Loading trip data…','soft')
  try{draw(root,await fetchData())}
  catch{root.replaceChildren();el(root,'p','Trip data is unavailable right now. Try again shortly.','soft')}
  loading=false
}
