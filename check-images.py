"""Check the rendered public reader, including actual decoded pixels."""
import io
from PIL import Image
import os
import sys
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv)>1 else 'https://hellomarcog.github.io/bot-feed/'
expected = set()
required = set()
cards = set()
previews=json.loads(Path('data/link-images.json').read_text())
for file in ['sal','hamilton','tumblr','note-links']:
    for row in json.loads(Path('data/'+file+'.json').read_text()):
        key='substack:'+row[0] if file=='note-links' else row['platform']+':'+row['id']
        required.add(key)
        if file!='note-links' and row['platform']=='substack' and not row.get('images') and not previews.get(key,{}).get('images'):
            if row.get('links'): cards.add(key)
            if (previews.get(key,{}).get('card') or row.get('card') or {}).get('thumbnail'): expected.add(key)
            continue
        if file=='note-links':
            expected.add('substack:'+row[0])
        elif row.get('images') or row.get('photo') or row.get('rssImages') or previews.get(key,{}).get('images'):
            expected.add(row['platform']+':'+row['id'])
expected.discard('tumblr:836630922252156928')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/google-chrome'))
    page = browser.new_page(viewport={'width':390,'height':844})
    page.emulate_media(reduced_motion='reduce')
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_selector('.tile[data-key]')
    if page.locator('#welcome[open]').count():
        page.locator('#welcome .info-head button').click()
    page.wait_for_selector('#refresh:enabled')
    while page.locator('#more').is_visible():
        page.locator('#more').evaluate('btn=>btn.click()')
    page.add_style_tag(content='.tile{content-visibility:visible!important}')
    result = page.evaluate("""async () => {
      const tiles=[...document.querySelectorAll('.tile[data-key]')]
      async function valid(img) {
        if(!img)return false
        img.loading='eager'
        try {
          await Promise.race([img.decode(),new Promise((_,fail)=>setTimeout(fail,12000))])
          if(img.naturalWidth<20||img.getBoundingClientRect().width<20||!img.isConnected)return false
          if(new URL(img.src).origin!==location.origin)return true
          const c=document.createElement('canvas')
          c.width=c.height=48
          const ctx=c.getContext('2d')
          ctx.drawImage(img,0,0,48,48)
          const px=ctx.getImageData(0,0,48,48).data
          for(let i=0;i<px.length;i+=4)
            if(px[i+3]>10&&Math.min(px[i],px[i+1],px[i+2])<247)return true
        } catch {}
        return false
      }
      return Promise.all(tiles.map(async tile=>{
        const img=tile.querySelector('img')
        const image=await valid(img)
        return {key:tile.dataset.key,image,failed:!!img&&!image}
      }))
    }""")
    issues=[]
    # The gallery shows avatars and destination links only in expanded posts.
    checked=set()
    for row in result:
        key=row['key']
        platform=key.split(':')[0]
        if platform in checked and key not in cards: continue
        page.locator(f'.tile[data-key="{key}"]').click()
        page.wait_for_selector('#detail[open] .hero')
        avatar=page.locator('#detail .byline img')
        if not avatar.evaluate("async img=>{try{await img.decode();return img.naturalWidth>=20&&img.offsetWidth>=20}catch{return false}}"):
            issues.append(key+' missing avatar')
        if key in cards:
            dest=page.locator('#detail .hero').get_attribute('href')
            if not dest or not dest.startswith('https://') or dest==page.locator('#detail .go').get_attribute('href'):
                issues.append(key+' missing destination link')
        checked.add(platform)
        page.locator('#back').click()
        page.wait_for_selector('#detail',state='hidden')
    # Browser canvas cannot inspect cross-origin image pixels. Check their rendered area.
    for img in page.locator('.tile img').all():
        if img.evaluate('e=>new URL(e.src).origin===location.origin'): continue
        key=img.evaluate("e=>e.closest('.tile').dataset.key")
        img.evaluate("e=>e.scrollIntoView({block:'center'})")
        rendered=Image.open(io.BytesIO(img.screenshot())).convert('RGB')
        w,h=rendered.size
        sample=rendered.crop((w//10,h//10,w*9//10,h*9//10)).resize((48,48))
        if max(high-low for low,high in sample.getextrema())<4:
            for row in result:
                if row['key']==key: row['failed']=True
    # Compare against the public RSS independently of GitHub's saved copy.
    import xml.etree.ElementTree as ET
    import re
    from urllib.request import urlopen
    with urlopen('https://hamiltondunwoody.tumblr.com/rss',timeout=25) as response:
        xml=response.read(5000001)
    if len(xml)>5000000 or b'<!DOCTYPE' in xml.upper(): raise ValueError('Unexpected RSS')
    items=ET.fromstring(xml).findall('./channel/item')
    if not items: raise ValueError('Empty RSS')
    for item in items:
        match=re.search(r'/(?:hamiltondunwoody|post)/([0-9]+)',item.findtext('link',''))
        if not match: raise ValueError('Unexpected Tumblr link')
        key='tumblr:'+match[1]
        required.add(key)
        description=item.findtext('description','')
        if key!='tumblr:836630922252156928' and re.search(r'<img\b',description,re.I) and not re.search(r'content-warning|sensitive-media|media-mask|mature-content',description,re.I):
            expected.add(key)
    browser.close()
seen=set()
for row in result:
    key=row['key']
    if key in seen: issues.append(key+' duplicate gallery tile')
    seen.add(key)
    if key=='tumblr:836630922252156928' and row['image']: issues.append(key+' masked image visible')
    required.discard(key)
    if row['failed'] or (key in expected and not row['image']):
        issues.append(key+' missing or invalid gallery image')
issues.extend(key+' missing from gallery' for key in sorted(required))
for issue in issues: print('::error::'+issue)
print(len(result),'posts checked,',sum(r['image'] for r in result),'images,',len(checked),'platforms,',len(issues),'issues')
sys.exit(bool(issues))
