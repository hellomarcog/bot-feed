"""Resolve explicitly approved public article/album previews, never social feeds."""
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import urljoin,urlsplit
from urllib.request import Request,build_opener,HTTPRedirectHandler
from concurrent.futures import ThreadPoolExecutor

class Meta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='meta' and (a.get('property') or a.get('name')) in ('og:image','twitter:image','og:image:secure_url') and a.get('content'):
            self.images.append(a['content'])

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def allowed(url):
    u=urlsplit(url)
    return u.scheme=='https' and u.hostname and not (u.port or u.username or u.password) and (
        u.hostname in ('svartrecords.com','www.newberry.org','www.tcj.com','blog.lib.uiowa.edu','archive.org','www.metmuseum.org','www.moma.org','publicdomainreview.org','post.moma.org') or u.hostname.endswith('.bandcamp.com'))

def preview(row):
    try:
        url=row['links'][0]
        if not allowed(url):return
        req=Request(url,headers={'User-Agent':'BotFeed/1.0 (+https://github.com/hellomarcog/bot-feed)'})
        with build_opener(NoRedirect).open(req,timeout=8) as resp:
            if resp.headers.get_content_type()!='text/html':return
            parser=Meta()
            parser.feed(resp.read(300000).decode('utf-8','replace'))
        for raw in parser.images:
            image=urljoin(url,raw)
            u=urlsplit(image)
            if u.scheme!='https' or u.username or u.password or u.port:continue
            if u.hostname!=urlsplit(url).hostname and u.hostname not in ('f4.bcbits.com','the-comics-journal.sfo3.digitaloceanspaces.com'):continue
            return {'source':url,'images':[{'url':image,'credit':urlsplit(url).hostname}]}
    except Exception:
        print('Preview unavailable for Note',row['id'])

if __name__=='__main__':
    path=Path('data/link-images.json')
    art=json.loads(path.read_text())
    notes=[r for r in json.loads(Path('data/hamilton.json').read_text()) if
        r['platform']=='substack' and r.get('preview_approved') is True and r.get('links') and
        not (r.get('images') or r.get('image_urls') or r.get('card',{}).get('thumbnail')) and 'substack:'+r['id'] not in art]
    with ThreadPoolExecutor(4) as pool:
        for row,value in zip(notes[:12],pool.map(preview,notes[:12])):
            if value:art['substack:'+row['id']]=value
    path.write_text(json.dumps(art,ensure_ascii=False,indent=2)+'\n')
