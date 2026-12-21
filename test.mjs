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
