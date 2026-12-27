"""Generate small cached variants only for already published, local images."""
from pathlib import Path
import json, hashlib, re
from PIL import Image,ImageOps
def load(name):
    return json.loads(Path('data/'+name+'.json').read_text())
files={key:p.get('local') or p.get('card',{}).get('thumbnail') for key,p in load('link-images').items()}
for name in ('sal','hamilton','tumblr'):
    for row in load(name):
        key=row['platform']+':'+row['id']
        if not files.get(key) and row.get('images'):
            photo=row['images'][0]
            files[key]=photo if isinstance(photo,str) else photo.get('url')
thumbs={}
Path('thumbs').mkdir(exist_ok=True)
for key,path in files.items():
    if not path or not re.fullmatch(r'\./media/[\w-]+\.(?:jpe?g|webp|png)',path): continue
    if not re.fullmatch(r'(tumblr|substack|x):\d+',key) or key=='tumblr:836630922252156928':continue
    src=Path(path)
    if not src.is_file() or src.is_symlink():continue
    base='thumbs/'+key.replace(':','-')+'-'+hashlib.sha256(src.read_bytes()).hexdigest()[:12]
    for width in [360,720]:
        dest=Path(f'{base}-{width}.webp')
        if dest.exists():continue
        with Image.open(src) as photo:
            photo=ImageOps.exif_transpose(photo)
            photo.thumbnail((width,width*6),Image.Resampling.LANCZOS)
            photo.save(dest,'WEBP',quality=83)
    thumbs[key]={'base':base,'source':path}
Path('data/thumbs.json').write_text(json.dumps(thumbs,sort_keys=True,indent=2)+'\n')
