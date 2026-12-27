"""Send confirmed Sal posts to Bot Feed. Run on the HC host, never on the reader."""
import argparse
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import time

REMOTE = 'https://github.com/hellomarcog/bot-feed.git'
RAW = 'https://raw.githubusercontent.com/hellomarcog/bot-feed/main/'
PROFILE = 'https://x.com/SuburbanDscipln/status/'
BASELINE = 2135190712773673217  # last hand-imported post
FILE = 'data/sal.json'


def published(log):
    posts = {}
    for line in log:
        if not line.strip():
            continue
        row = json.loads(line)
        if row.get('posted') is not True or any(row.get(k) for k in
                ('failed', 'skipped', 'draft', 'dry_run', 'deleted')):
            continue
        key = row.get('id')
        if not isinstance(key, str) or not re.fullmatch('[0-9]{17,20}', key):
            continue
        if not BASELINE < int(key) or (int(key) >> 22) + 1288834974657 > (time.time()+300)*1000:
            continue
        if not isinstance(row.get('text'), str) or not row['text'].strip():
            continue
        posts[key] = row
    return posts


def photo(root, value):
    if not isinstance(value, str) or not value:
        return None
    path = root / value
    folder = root / 'data/images/posts'
    if (path.parent != folder or path.is_symlink() or folder.resolve() != folder
            or not re.fullmatch(r'[0-9]{8}-[0-9]{6}-[^/]+\.jpg', path.name)):
        return None
    try:
        if not path.is_file() or path.stat().st_size > 5*1024*1024:
            return None
        data = path.read_bytes()
    except OSError:
        return None
    if not data.startswith(b'\xff\xd8\xff') or not data.endswith(b'\xff\xd9'):
        return None
    return data


def update(root, repo, posts, seen, push):
    def git(*args, data=None):
        cmd = ['git', '-c', 'core.hooksPath=/dev/null', '-C', str(repo), *args]
        result = subprocess.run(cmd, input=data, capture_output=True, timeout=40,
                                env=dict(os.environ, GIT_TERMINAL_PROMPT='0'))
        if result.returncode:
            raise RuntimeError('Git '+args[0]+' failed. Check Bot Feed permissions and connectivity.')
        return result.stdout.decode().strip()

    git('init', '--bare', '-q')
    git('fetch', '-q', '--no-tags', REMOTE, 'refs/heads/main')
    head = git('rev-parse', 'FETCH_HEAD')
    rows = json.loads(git('show', head+':'+FILE))
    if not isinstance(rows, list) or not rows:
        raise ValueError('Missing feed baseline')
    existing = {r['id']: r for r in rows}
    if len(existing) != len(rows) or any(r.get('platform') != 'x' or
            r.get('url') != PROFILE+r['id'] for r in rows):
        raise ValueError('Unexpected Sal records')
    assets = {}
    changes = 0
    for key, row in sorted(posts.items(), key=lambda pair: int(pair[0])):
        record = existing.get(key)
        if record is None:
            if key in seen:  # respect removal from the feed
                continue
            ms = (int(key) >> 22) + 1288834974657
            stamp = dt.datetime.fromtimestamp(ms/1000, dt.timezone.utc)
            record = dict(platform='x', id=key, text=row['text'], url=PROFILE+key,
                          published_at=stamp.isoformat(timespec='milliseconds'),
                          images=[], links=[PROFILE+key] if row.get('image') else [])
            rows.append(record)
            changes += 1
        if not row.get('image') or record.get('images') or PROFILE+key not in record.get('links', []):
            continue
        data = photo(root, row['image'])
        if data:
            name = 'media/'+key+'.jpeg'
            assets[name] = data
            record['images'] = [dict(url=RAW+name, alt='Sal’s photo on X')]
            record['links'] = [v for v in record['links'] if v != PROFILE+key]
    print(f'{changes} new posts, {len(assets)} photos')
    if not push:
        git('push', '--dry-run', REMOTE, head+':refs/heads/main')
        return
    # Count only already-public records waiting for an image. No log data leaves the host.
    status='data/sal-status.json'
    prior={}
    if git('ls-tree','--name-only',head,'--',status):
        prior=json.loads(git('show',head+':'+status))
    epoch=int(time.time())
    waiting=sum(1 for r in rows if not r.get('images') and r['url'] in r.get('links',[]))
    if changes or assets or epoch-prior.get('checked',0)>=21600:
        assets[status]=(json.dumps({'checked':epoch,'pendingPhotos':waiting})+'\n').encode()
    if changes or assets:
        git('read-tree', head)
        if changes or any(k.startswith('media/') for k in assets):
            assets[FILE] = (json.dumps(rows, ensure_ascii=False, indent=2)+'\n').encode()
        for path, data in assets.items():
            blob = git('hash-object', '-w', '--stdin', data=data)
            git('update-index', '--add', '--cacheinfo', '100644', blob, path)
        tree = git('write-tree')
        commit = git('-c', 'user.name=Bot Feed', '-c', 'user.email=hellomarcog@users.noreply.github.com',
                     'commit-tree', tree, '-p', head, '-m', 'Sync confirmed Sal posts')
        git('push', REMOTE, commit+':refs/heads/main')
    seen.update(posts)


def sync(root, push):
    root = root.resolve()
    local = root / 'data/bot-feed-sync'
    local.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (local/'lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        with (root/'logs/x_posts.jsonl').open() as log:
            posts = published(log)
        ledger = local/'seen.json'
        seen = set(json.loads(ledger.read_text())) if ledger.exists() else set()
        repo = local/'feed.git'
        repo.mkdir(exist_ok=True)
        update(root, repo, posts, seen, push)
        if push:
            temp = local/'seen.tmp'
            temp.write_text(json.dumps(sorted(seen)))
            temp.replace(ledger)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--push', action='store_true', help='publish to the public Bot Feed repo')
    parser.add_argument('--root', type=Path, default=Path.cwd())
    args = parser.parse_args()
    try:
        sync(args.root, args.push)
    except RuntimeError as error:
        raise SystemExit(str(error)) from None
    except Exception as error:
        raise SystemExit('Feed sync failed ('+type(error).__name__+'). Check HC log and feed data.') from None
