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
            continue
        if file=='note-links':
            expected.add('substack:'+row[0])
        elif row['platform']!='x' or row.get('images') or row.get('photo'):
            expected.add(row['platform']+':'+row['id'])
expected.discard('tumblr:836630922252156928')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/google-chrome'))
    page = browser.new_page(viewport={'width':390,'height':844})
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_selector('article[data-key]')
    page.wait_for_selector('#refresh:enabled')
    result = page.evaluate("""async () => {
      const articles=[...document.querySelectorAll('article[data-key]')]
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
      return Promise.all(articles.map(async a=>{
        const images=[...a.querySelectorAll('.photo img')]
        const card=a.querySelector('.link-card')
        const cardOK=!card||(card.href.startsWith('https://')&&card.querySelector('strong')?.textContent&&
          (!card.querySelector('img')||await valid(card.querySelector('img'))))
        return {key:a.dataset.key,card:!!card,avatar:await valid(a.querySelector('.avatar img')),
          image:images.length>0&&(await Promise.all(images.map(valid))).every(Boolean),
          failed:!cardOK||!!a.querySelector('[data-failed]')}
      }))
    }""")
    # Browser canvas cannot inspect cross-origin image pixels. Check their rendered area.
    for img in page.locator('article .photo img').all():
        if img.evaluate('e=>new URL(e.src).origin===location.origin'): continue
        key=img.evaluate("e=>e.closest('article').dataset.key")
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
        required.add('tumblr:'+match[1])
    browser.close()
issues=[]
for row in result:
    key=row['key']
    if not row['avatar']: issues.append(key+' missing avatar')
    if key in cards and not row['card']: issues.append(key+' missing link card')
    required.discard(key)
    if row['failed'] or (key in expected and not row['image']):
        issues.append(key+' needs a verified photo or a confirmed text-only exception')
    expected.discard(key)
issues.extend(key+' missing from reader' for key in sorted(required))
for issue in issues: print('::error::'+issue)
print(len(result),'posts checked,',len(issues),'issues')
sys.exit(bool(issues))

