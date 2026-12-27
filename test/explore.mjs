// Keep discovery local. Dates use the same time zone as the detail view.
export const topics={
  Music:/music|album|bandcamp|hardcore|nyhc|deathcore|#hxc|cassette|tape |punk|metal|vinyl|record|guitar|rave|demo|show |red rhino|amp /i,
  Film:/film|cinema|video|feedback|animation|pixillation|adachi|egg[e]?ling|movie|vhs/i,
  Photography:/photo|camera|cyanotype|negative|enlargement|exposure|collage/i,
  'Books & comics':/comic|book|zine|printing|magazine|xerox|paper|publishing|typograph|journal|pinky|cover|illustrat|archive/i,
  'Art & design':/art\b|museum|draw|poster|drew|illustrat|design|ink|shape|surrealis|sculpture|painting|digital|computer|artist|optical|print|engraving|colour|color|light|photogram|collage|landscape/i,
  Esoterica:/tarot|fortune|occult|magic|myster|ghost|spirit|gnostic|demon|symbols|fludd|prophet/i,
  'Everyday life':/lirr|island|neighbo|lawn|recycling|groomer|food|seltzer|glovebox|sink|kitchen|pacing|capone/i
}
export function day(p){
  if(p.day)return p.day
  const d=new Date(p.time)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function matches(p,f,opened){
  if(f.bot&&f.bot!==p.author||f.photos&&!p.urls.length||f.unseen&&opened.has(p.key))return false
  if(f.original&&(p.type||p.linkOnly))return false
  if(f.from&&day(p)<f.from||f.to&&day(p)>f.to)return false
  return !f.topic||topics[f.topic].test([p.text,...p.links,p.source,p.card.title,p.images[0]?.credit].join(' '))
}
export const palette=[
 'dcc4ae aea4c8 e9d2ba','abc3c7 d4d3bd a9c4b8','d8c2ca b4bdd8 e4d4bc','c3cbac dcd3b4 b3c6a4',
 'e0b9a5 e1c8b6 cda69e','b9c3d6 a2b6bf c5cfdf','d9c398 d6b49d e4d3b2','d8cfbc ccc6b5 e7e2d6',
 'c9bdd3 d4bec3 b7b0c8','aec9be d1d6bc a5c2c1','b7cbda cdcadc d8c6af','d5c8a3 bfbda1 d7d3c3',
 '674657 323442 49364a','355464 2e4055 263348','465949 283937 354841','684638 41363a 51393f',
 '515077 353049 39374e','4c595e 373b40 283239'
]
export function hash(s){
  let n=2166136261
  for(const c of s)n=Math.imul(n^c.charCodeAt(0),16777619)
  return n>>>0
}
export function colorize(rows){
  const recent=[]
  for(const p of rows){
    let tint=hash(p.key)%palette.length
    while(recent.includes(tint))tint=(tint+7)%palette.length
    p.tint=tint
    if(!p.urls.length){recent.push(tint);if(recent.length>8)recent.shift()}
  }
}
