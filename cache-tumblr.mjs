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
writeFileSync('data/tumblr.json',JSON.stringify(rows,null,2)+'\n')
