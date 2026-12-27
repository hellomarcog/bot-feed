import json
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch
import sal_feed as feed


def run(folder, *args):
    return subprocess.check_output(['git', '-C', folder, *args], text=True).strip()


class SyncTest(unittest.TestCase):
    def test_host(self):
        with tempfile.TemporaryDirectory() as d, patch.object(time, 'time', return_value=1800000000):
            root = Path(d).resolve()
            repo = root/'target'
            repo.mkdir()
            (repo/'data').mkdir()
            old = str(feed.BASELINE)
            seed = [{'platform':'x','id':old,'text':'example','url':feed.PROFILE+old}]
            (repo/feed.FILE).write_text(json.dumps(seed))
            (repo/'data/hamilton.json').write_text('untouched')
            run(repo,'init','-q','-b','main')
            run(repo,'add','.')
            run(repo,'-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','Initial')
            run(repo,'config','receive.denyCurrentBranch','updateInstead')
            (root/'logs').mkdir()
            (root/'data/images/posts').mkdir(parents=True)
            image = 'data/images/posts/20261222-112233-test.jpg'
            row = dict(id=str(feed.BASELINE+2),posted=True,text='Only public text',image=image,alt='PRIVATE')
            entries = [row,row,dict(row,id=old),dict(row,posted=False,id=str(feed.BASELINE+3))]
            for i,k in enumerate(['failed','dry_run','skipped','deleted','draft']):
                entries.append(dict(row,id=str(feed.BASELINE+10+i),**{k:True}))
            log = root/'logs/x_posts.jsonl'
            log.write_text(''.join(json.dumps(x)+'\n' for x in entries))
            with patch.object(feed,'REMOTE',str(repo)):
                feed.sync(root,False)
                self.assertEqual(json.loads((repo/feed.FILE).read_text()),seed)
                hook = repo/'.git/hooks/pre-receive'
                hook.write_text('#!/bin/sh\nexit 1\n')
                hook.chmod(0o700)
                with self.assertRaises(RuntimeError):
                    feed.sync(root,True)
                hook.unlink()
                feed.sync(root,True)
                rows=json.loads((repo/feed.FILE).read_text())
                self.assertEqual(len(rows),2)
                self.assertEqual(json.loads((repo/"data/sal-status.json").read_text())["pendingPhotos"],1)
                self.assertEqual(rows[1]['links'],[feed.PROFILE+row['id']])
                self.assertNotIn('PRIVATE',str(rows))
                self.assertNotIn(image,str(rows))
                blob=b'\xff\xd8\xffabc\xff\xd9'
                (root/image).write_bytes(blob)
                self.assertIsNone(feed.photo(root,'../'+image))
                with log.open('a') as out:
                    out.write(json.dumps(dict(row,id=str(feed.BASELINE+1),image=None))+'\n')
                feed.sync(root,True)
                sha=run(repo,'rev-parse','HEAD')
                feed.sync(root,True)
                self.assertEqual(sha,run(repo,'rev-parse','HEAD'))
                rows=json.loads((repo/feed.FILE).read_text())
                self.assertEqual(len(rows),3)
                self.assertEqual(json.loads((repo/"data/sal-status.json").read_text())["pendingPhotos"],0)
                self.assertEqual((repo/'media'/(row['id']+'.jpeg')).read_bytes(),blob)
                self.assertEqual(rows[1]['images'][0]['url'],feed.RAW+'media/'+row['id']+'.jpeg')
                self.assertEqual((repo/'data/hamilton.json').read_text(),'untouched')
                (repo/feed.FILE).write_text(json.dumps(seed))
                run(repo,'-c','user.name=Test','-c','user.email=test@example.org','commit','-qam','Remove')
                feed.sync(root,True)
                self.assertEqual(json.loads((repo/feed.FILE).read_text()),seed)


if __name__=='__main__':
    unittest.main()
