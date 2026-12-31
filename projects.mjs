export const projects = [
  {id:'bike-game', label:'Bike game', title:'Midtown Dispatch', kind:'Cycling game', action:'Play the game', repo:'midtown-dispatch',
   text:'Ride a fixed-gear bike through city traffic as a courier. Pick up a delivery, choose between the avenue and the service lane, and beat the clock to The Meridian.',
   path:'M8 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M23 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M4.5 17l4-8 4 8h-8m8 0 4-8h-8L7 5h4m9 12L16 4h4'},
  {id:'shape-app', label:'Shape app', title:'Morph Studio', kind:'Drawing tool', action:'Open Morph Studio', repo:'Shape-maker',
   text:'Generate an abstract silhouette and use it as the starting point for a drawing. Look for a gesture, a character or a landscape in the contours.',
   path:'M3 8C2 1 12 1 14 6S24 7 21 15 12 24 10 19 2 16 3 8Z'},
  {id:'anime-ui', label:'Anime UI', title:'Anime Interface Generator', kind:'Interface design', action:'Open the generator', repo:'ClaudeTest1',
   text:'Generate an anime-inspired control screen with radar sweeps, waveforms and instrument panels. Shuffle the layout or export a design as a PNG.',
   path:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5m-1-3h5l3-5 4 10 3-5h5'},
  {id:'genealogy', label:'Genealogy',path:'M12 8V12M5 16V12H19V16M9 3H15V8H9ZM2 16H8V21H2ZM16 16H22V21H16Z'},
  {id:'mech-story', label:'Mech story', title:'The Things That Remain', kind:'Story concept', action:'Read the synopsis', url:'./mech-story.html',
   text:'Children play among the wrecks of giant machines in a field of tall grass. For the adults who come to collect them, the same field holds memories of war.',
   path:'M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3ZM12 7v14'}
]

const art={
 'bike-game':`<rect width="640" height="240" fill="#183ecb"/><g fill="none" stroke="#97afff" stroke-width="2" transform="rotate(-24 320 120)">
 <path d="M-80 0H720M-80 45H720M-80 90H720M-80 135H720M-80 180H720M-80 225H720M-80 270H720M-80 -45H720M-80 315H720"/>
 <path stroke-width="6" d="M60-180V430M170-180V430M280-180V430M390-180V430M500-180V430M610-180V430"/>
 <path stroke="#faff8e" stroke-width="10" d="M-20 90H170V180H390V135H500"/><circle cx="500" cy="135" r="14" fill="#faff8e" stroke="none"/><circle cx="500" cy="135" r="25" stroke="#faff8e"/></g>`,
 'shape-app':`<rect width="640" height="240" fill="#efb8c3"/><path fill="#282228" d="M45 240C42 170 234 205 168 108S331-52 286 36 505 15 451 87 616 217 461 245Z"/><path fill="#ff5930" d="M279 253C441 127 226 178 317 98S561 81 491 118 619 233 541 242Z"/><circle cx="240" cy="103" r="37" fill="#efb8c3"/>`,
 'anime-ui':`<defs><pattern id="scopeGrid" width="24" height="24" patternUnits="userSpaceOnUse"><path stroke="#225955" fill="none" d="M24 0H0V24"/></pattern></defs><rect width="640" height="240" fill="#0a201e"/><rect width="640" height="240" fill="url(#scopeGrid)"/><g stroke="#70efd1" fill="none"><circle cx="202" cy="120" r="100"/><circle cx="202" cy="120" r="77" stroke-dasharray="1 4" stroke-width="10"/><circle cx="202" cy="120" r="50"/><path d="M202 0V240M58 120H340M202 120L265 42" /><path fill="#70efd133" d="M202 120L265 42A100 100 0 0 1 302 120Z"/><path stroke-width="3" d="M346 120h40l12-31 15 54 20-95 17 144 17-92 10 28 8-8H606"/></g><path stroke="#ff7143" stroke-width="9" stroke-dasharray="7 4" d="M350 46h66M350 192h83"/><circle cx="259" cy="91" r="6" fill="#ff7143"/>`,
 'mech-story':`<rect width="640" height="240" fill="#f6c57b"/><circle cx="469" cy="91" r="58" fill="#fff1c4"/><path fill="#b77641" d="M0 135L120 154 287 123 520 151 640 130V240H0Z"/><path fill="#484336" d="M86 193l38-71 82 2 20-62 33 6 19 67 94 16 19 43zM168 131l3-29 19-7 4-68 4 69 12 13-5 32z"/><path fill="#292e26" d="M0 164Q103 192 244 166T640 175V240H0Z"/><g stroke="#292e26" stroke-width="2">${Array.from({length:145},(_,i)=>`<path d="M${i*4.5} 196l${Math.sin(i)*12} -${12+(i*31)%48}"/>`).join('')}</g>`
}

export function addProjects(){
 const indicator=document.getElementById('indicator')
 const divider=document.createElement('span')
 divider.className='trip-break'
 divider.setAttribute('aria-hidden','true')
 indicator.before(divider)
 const footer=document.querySelector('main footer')
 for(const p of projects){
   const tab=document.createElement('button')
   tab.dataset.p=p.id
   tab.textContent=p.label
   tab.setAttribute('aria-pressed','false')
   indicator.before(tab)
   const page=document.createElement('section')
   page.id=p.id
   page.className='project-page'
   page.setAttribute('aria-label',p.label)
   page.hidden=true
   footer.before(page)
   if(!p.title)continue
   const repo=p.repo?'https://github.com/hellomarcog/'+p.repo:''
   const url=p.url||'https://hellomarcog.github.io/'+p.repo+'/'
   page.innerHTML=`<svg aria-hidden="true" class="project-print" viewBox="0 0 640 240">${art[p.id]}</svg>
   <div class="project-copy"><small>${p.kind}</small><h2>${p.title}</h2><p>${p.text}</p>
   <div class="project-links"><a href="${url}" target="_blank" rel="noopener">${p.action}</a>
   ${repo?`<a href="${repo}" target="_blank" rel="noopener">GitHub repo</a>`:''}</div></div>`
 }
}
