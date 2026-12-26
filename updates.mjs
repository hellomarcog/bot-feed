import {read,safe} from './feed.mjs'
import {fromNotes,fromSal} from './sources.mjs'

// Only publisher-confirmed records belong in these optional, read-only feeds.
export const sources = {
  live:'https://hamiltondunwoody.tumblr.com/rss',
  tumblr:'https://raw.githubusercontent.com/hellomarcog/bot-feed/main/data/tumblr.json'
}

export function tumblrPost(url,date,description){
  const match=/^https:\/\/(?:www\.tumblr\.com\/hamiltondunwoody|hamiltondunwoody\.tumblr\.com\/post)\/(\d+)(?:\/[^?#]*)?$/.exec(url)
  if(!match||!Number.isFinite(Date.parse(date)))return null
  // Keep only the blog's trailing commentary. Never insert RSS HTML or expose masked media.
  const reblog=/<blockquote\b|class=["']tumblr_blog/i.test(description)
  const own=reblog ? (description.split(/<\/blockquote\s*>/i).slice(1).pop()||'') : description
  const paragraphs=Array.from(own.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi),m=>m[1])
  const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',hellip:'…',mdash:'—',ndash:'–'}
  const text=paragraphs.join('\n\n').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(full,key)=>{
      if(key[0]!=='#')return entities[key]??full
      const n=Number(key.slice(1).replace(/^x/i,'0x'))
      return n>0&&n<=0x10ffff?String.fromCodePoint(n):''
    }).trim()
  // RSS contains markup even for covered posts. Only copy public Tumblr media URLs.
  const hidden=match[1]==='836630922252156928'||/\b(?:content-warning|sensitive-media|media-mask|mature-content)\b/i.test(description)
  const media=new Map()
  if(!hidden)for(const [tag] of description.matchAll(/<img\b[^>]*>/gi)){
    const src=safe(tag.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1]?.replaceAll('&amp;','&'))
    if(!src||!/^https:\/\/(?:\d+\.)?media\.tumblr\.com\/[^?#]+\.(?:jpe?g|gif|png|webp|avif)(?:\?|$)/i.test(src))continue
    const alt=tag.match(/\salt\s*=\s*"([^"]*)"/i)?.[1]?.replaceAll('&amp;','&')||''
    media.set(src,{url:src,alt})
  }
  const parent=safe(description.match(/<a\b(?=[^>]*\bclass=["']tumblr_blog["'])[^>]*\shref=["']([^"']+)["']/i)?.[1])
  const source=parent&&/(^|\.)tumblr\.com$/.test(new URL(parent).hostname)?parent:
    safe(text.match(/(?:^|\s)(https:\/\/\S+)\s*$/)?.[1])
  return {...(media.size?{rssImages:[...media.values()]}:{}),...(source?{links:[source]}:{}),
    url,id:match[1],platform:'tumblr',type:reblog?'reblog':'original',
    text:text||'View this post on Tumblr',published_at:new Date(date).toISOString()}
}

export function parseTumblr(xml){
  if(/<!DOCTYPE/i.test(xml))throw Error('Unexpected XML')
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(!doc.querySelector('rss > channel')||doc.querySelector('parsererror'))throw Error('Invalid RSS')
  const rows=[]
  for(const item of doc.querySelectorAll('channel > item')){
    const field=name=>item.querySelector(name)?.textContent.trim()||''
    const row=tumblrPost(field('link'),field('pubDate'),field('description'))
    if(!row)throw Error('Incomplete Tumblr RSS')
    rows.push(row)
  }
  if(!rows.length)throw Error('Empty RSS')
  return read('hamilton',rows)
}

export function confirmed(platform,rows){
  if(!Array.isArray(rows))throw Error('Expected a snapshot')
  for(const row of rows){
    if(!row||typeof row.text!=='string'||row.failed||row.dry_run||row.posted===false||row.draft)throw Error('Unconfirmed post')
    if(platform==='x'&&row.url!=='https://x.com/SuburbanDscipln/status/'+row.id)throw Error('Wrong X account')
    if(platform==='substack'&&!safe(row.url))throw Error('Invalid Note link')
  }
  if(platform==='x')return fromSal(rows)
  if(platform==='substack')return rows.length?fromNotes(rows):[]
  throw Error('Unknown publisher')
}

export async function pull(platform,url){
  const response=await fetch(url,{cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
  if(response.status===204||response.status===404)return null
  if(!response.ok)throw Error('Source unavailable')
  if(platform==='live')return parseTumblr(await response.text())
  return platform==='tumblr'?read('hamilton',await response.json()):confirmed(platform,await response.json())
}
