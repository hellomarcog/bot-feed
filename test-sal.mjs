import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {webcrypto as crypto,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const frame=readFileSync('sal-reader.html','utf8').split('<script>')[1].split('</script>')[0]
const parent={postMessage:m=>messages.push(m)}
const messages=[],controls={pw:{},status:{},unlock:{}}
const origin='https://example.org'
let receive
const ctx={crypto,location:{href:origin+'/sal-reader.html'},URL,TextEncoder,TextDecoder,atob,parent,document:{getElementById:id=>controls[id],body:{}},window:{addEventListener:(_,fn)=>receive=fn}}
vm.runInNewContext(frame,ctx)
const sample=randomBytes(24).toString('base64')
const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(sample),'PBKDF2',false,['deriveKey'])
async function snapshot(id){
  const salt=randomBytes(16),iv=randomBytes(12)
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt'])
  const priv=JSON.stringify({handle:'SuburbanDscipln',posts:[{id,text:'test',topic:'private'}],problems:['private']})
  const data=Buffer.from(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(priv)))
  return {v:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:salt.toString('base64'),iv:iv.toString('base64'),data:data.toString('base64')}
}
const deliver=blob=>receive({origin,source:parent,data:{type:'sal-data',theme:'dark',blob}})
deliver(await snapshot('1234567890123456789'))
controls.pw.value=sample
await controls.unlock.onclick()
assert.equal(messages[0].posts[0].text,'test')
assert.equal(controls.pw.value,'')
deliver(await snapshot('1234567890123456788'))
for(let i=0;i<50&&messages.length<2;i++)await new Promise(r=>setTimeout(r,50))
assert.equal(messages[1].posts[0].id,'1234567890123456788')
assert(!JSON.stringify(messages).includes('private'))
console.log('Local dashboard fixture + refresh passed')
