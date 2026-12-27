import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read,select,safe} from './feed.mjs'
for(const name of ['sal','hamilton']){
  const rows=JSON.parse(readFileSync('./data/'+name+'.json'))
  assert.equal(read(name,rows).length,rows.length,'Duplicate post')
}
const x={id:'123',platform:'x',published_at:'2026-12-21T10:00:00-05:00',url:'https://x.com/example/status/123',text:'One'}
const note={...x,platform:'substack',url:'https://substack.com/@example/note/c-123',published_at:'2026-12-21T14:59:00Z'}
const rows=[...read('sal',[x,{...x,text:'Edited'}]),...read('hamilton',[note])]
assert.equal(rows.length,2)
assert.equal(select(rows,'all','',null,false)[0].text,'Edited')
assert.equal(select(rows,'all','',null,true)[0].platform,'substack')
assert.equal(select(rows,'substack','Hamilton',null,false).length,1)
assert.equal(select(rows,'all','',new Set(['x:123']),false).length,1)
assert.throws(()=>read('sal',[{...x,published_at:'2026-12-21T12:00:00'}]))
assert.throws(()=>read('sal',[{...x,url:'https://wrong.example/'}]))
assert.equal(safe('javascript:alert(1)'),null)
console.log('Feed checks passed')
import {fromSal,fromNotes,combine} from './sources.mjs'
const sampleID=String((BigInt(Date.parse(x.published_at))-1288834974657n)<<22n)
const imported=fromSal([{id:sampleID,text:'hello',privateData:'do not share'}])
assert.equal(imported[0].time,Date.parse(x.published_at))
assert.ok(!JSON.stringify(imported).includes('do not share'))
const link={...note,url:'https://substack.com/@hamiltondunwoody/note/c-123?ref=test'}
const notes=fromNotes([link])
assert.equal(combine(rows,imported,notes).length,3)
assert.throws(()=>fromNotes([note]))
assert.throws(()=>fromNotes([{...link,published_at:'unknown'}]))
assert.throws(()=>fromSal([{id:'12',text:'bad'}]))
console.log('Source checks passed')
const media='https://example.org/photo.jpg'
const photos=[{url:media,alt:'test',credit:'Credit'},'javascript:bad',{url:media+'?private',preview_only:true}]
assert.deepEqual(fromSal([{id:sampleID,text:'Post',images:photos}])[0].images,[photos[0]])
assert.equal(fromNotes([{...link,image_urls:[media,media]}])[0].images.length,1)
assert.equal(fromNotes([{...link,images:photos}])[0].images[0].alt,'test')
console.log('Photo checks passed')


import {confirmed,tumblrPost} from './updates.mjs'
import {merge,sync} from './sync-sal.mjs'
const salRows=JSON.parse(readFileSync('data/sal.json','utf8'))
const nextPost={id:String(salRows.reduce((max,p)=>BigInt(p.id)>max?BigInt(p.id):max,0n)+1n),posted:true,text:'New post',image:'/private/file',prompt:'private'}
const log=[nextPost,nextPost,...['skipped','failed','draft','dry_run','deleted'].map((k,i)=>({...nextPost,id:String(BigInt(nextPost.id)+BigInt(i+1)),[k]:true}))].map(p=>JSON.stringify(p)).join('\n')
const result=merge(salRows,log)
assert.equal(result.length,salRows.length+1)
assert.deepEqual(merge(result,log),result)
assert(!JSON.stringify(result.at(-1)).includes('private'))
assert.equal(confirmed('x',result).length,result.length)
assert.throws(()=>confirmed('x',[{...result[0],url:'https://x.com/other'}]))
const blog=tumblrPost('https://www.tumblr.com/hamiltondunwoody/123','2026-12-22T01:00:00Z','<blockquote><p>their words</p></blockquote><p>ours &amp; more</p>')
assert.equal(blog.text,'ours & more')
assert.equal(tumblrPost('https://www.tumblr.com/other/123',blog.published_at,'x'),null)
assert.equal(confirmed('substack',[link]).length,1)
let attempts=0
const count=await sync(log,'test',async (url,opts)=>{
  assert(url.startsWith('https://api.github.com/repos/hellomarcog/bot-feed/contents/data/sal.json'))
  if(!opts.method)return Response.json({sha:'old',content:Buffer.from(JSON.stringify(salRows)).toString('base64')})
  assert.equal(opts.method,'PUT')
  return new Response(null,{status:++attempts===1?409:200})
})
assert.equal(count,1)
assert.equal(attempts,2)
console.log('Automatic update checks passed')

const profileNote={...link,id:'419376964',url:'https://substack.com/profile/580991102-hamilton-dunwoody/note/c-419376964'}
assert.equal(fromNotes([profileNote])[0].key,'substack:419376964')
assert.throws(()=>fromNotes([{...profileNote,id:'1'}]))
assert.throws(()=>fromNotes([{...profileNote,url:profileNote.url.replace('580991102','999')}]))


const previews=JSON.parse(readFileSync('data/link-images.json','utf8'))
assert(!previews['tumblr:836630922252156928'])
for(const [key,preview] of Object.entries(previews)){
  assert(/^(tumblr|substack):[0-9]+$/.test(key))
  if(preview.local){
    assert(/^\.\/media\/(?:tumblr-|substack-)?[0-9]+\.(jpeg|png|webp)$/.test(preview.local))
    assert(readFileSync(preview.local).length>1000)
  }
}
console.log('Preview checks passed')


// A rolling RSS snapshot must not evict the older archive or duplicate a post.
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
const sandbox=mkdtempSync(tmpdir()+'/tumblr-')
try{
  mkdirSync(sandbox+'/data')
  const archive=sandbox+'/data/tumblr.json'
  writeFileSync(archive,'[]')
  for(const id of ['100','101','101']){
    const input='<rss><channel><item><link>https://www.tumblr.com/hamiltondunwoody/'+id+'</link><pubDate>2026-12-25T14:09:00Z</pubDate><description>test</description></item></channel></rss>'
    execFileSync(process.execPath,[process.cwd()+'/cache-tumblr.mjs'],{cwd:sandbox,input})
  }
  assert.deepEqual(JSON.parse(readFileSync(archive)).map(r=>r.id).sort(),['100','101'])
}finally{rmSync(sandbox,{recursive:true})}
console.log('Rolling RSS checks passed')

const mediaURL='https://64.media.tumblr.com/abc/image.jpg'
const markup='<img src="'+mediaURL+'" alt="Lines &amp; shapes"><img src="'+mediaURL+'">'
const rssPost=(html,id='123')=>tumblrPost('https://www.tumblr.com/hamiltondunwoody/'+id,blog.published_at,html)
const repost=rssPost(markup+'<a href="https://artist.tumblr.com/post/456" class="tumblr_blog">artist</a><blockquote>other</blockquote><p>ours</p>')
assert.equal(repost.text,'ours')
assert.equal(repost.links[0],'https://artist.tumblr.com/post/456')
assert.deepEqual(read('hamilton',[repost])[0].rssImages.map(i=>i.url),[mediaURL])
assert.equal(rssPost(markup,'836630922252156928').rssImages,undefined)
assert.equal(rssPost('<div class="sensitive-media">'+markup+'</div>').rssImages,undefined)
assert.equal(rssPost('<img src="https://media.tumblr.com.bad.test/a.png">').rssImages,undefined)
assert.equal(rssPost('<p>text only</p>').rssImages,undefined)
console.log('Tumblr media checks passed')

import {matches,colorize,day} from './test/explore.mjs'
const trial=Array.from({length:60},(_,i)=>({key:'x:'+i,urls:[],text:'A hardcore show',links:[],card:{},images:[],author:'sal',day:'2026-12-22'}))
colorize(trial)
assert(trial.slice(1).every((p,i)=>p.tint!==trial[i].tint))
assert(matches(trial[0],{topic:'Music',from:'2026-12-22',to:'2026-12-22',bot:'sal'},new Set()))
for(const f of [{photos:true},{unseen:true},{topic:'Film'},{from:'2026-12-23'},{bot:'hamilton'}])
  assert(!matches(trial[0],f,new Set(['x:0'])))
assert(!matches({...trial[0],type:'reblog'},{original:true},new Set()))
console.log('Gallery filters and colors passed')
