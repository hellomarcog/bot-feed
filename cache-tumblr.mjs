import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {tumblrPost} from './updates.mjs'
import {read} from './feed.mjs'

const xml=readFileSync(0)
if(xml.length>5000000||/<!DOCTYPE/i.test(xml.toString()))throw Error('Unexpected RSS')
const items=JSON.parse(execFileSync('python3',['-c',`
import xml.etree.ElementTree as ET, sys, json
channel=ET.parse(sys.stdin.buffer).getroot().find("channel")
print(json.dumps([[i.findtext(k,"").strip() for k in ("link","pubDate","description")] for i in channel.findall("item")]))
`],{input:xml,maxBuffer:10000000}))
const rows=items.map(fields=>tumblrPost(...fields))
if(!rows.length||rows.some(row=>!row))throw Error('Incomplete Tumblr response')
read('hamilton',rows)
// RSS is a rolling window. Keep earlier entries and update matching IDs.
const stored=JSON.parse(readFileSync('data/tumblr.json','utf8'))
read('hamilton',stored)
const merged=new Map([...stored,...rows].map(row=>[row.id,row]))
const archive=[...merged.values()].sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at))
writeFileSync('data/tumblr.json',JSON.stringify(archive,null,2)+'\n')

