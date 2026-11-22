#!/usr/bin/env python3
"""Restore only this verified fixture; never overwrite files or follow symlinks."""
import argparse,hashlib,os,tarfile
from pathlib import Path
p=argparse.ArgumentParser(); p.add_argument('--parent',required=True,help='Existing project directory containing backend/')
a=p.parse_args(); parent=Path(a.parent).absolute()
for part in [parent,*parent.parents]:
 if part.is_symlink(): raise SystemExit('Refusing symlink: '+str(part))
ARCHIVE_SHA='93f70ecab1f292e04d50f9e219a3ced5acf5f38ea3ec5d3e9a72408a7012d361'
FIXTURE_SHA='86bf9b24430458329b6db921bbe6bf1978da5bd163032b9200b573c5438b28d8'
archive=Path(__file__).parent/'dayi-qa-711-shared-fixture.tar.gz'
if hashlib.sha256(archive.read_bytes()).hexdigest()!=ARCHIVE_SHA: raise SystemExit('Archive hash mismatch')
with tarfile.open(archive,'r:gz') as tf:
 if tf.getnames()!=['shared','shared/markdown-image-cases.json']: raise SystemExit('Unexpected tar contents')
 t=tf.getmember('shared/markdown-image-cases.json')
 if not t.isfile(): raise SystemExit('Fixture is not a regular file')
 data=tf.extractfile(t).read()
if hashlib.sha256(data).hexdigest()!=FIXTURE_SHA: raise SystemExit('Fixture hash mismatch')
flags=os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW
parent_fd=os.open(parent,flags)
try:
 backend_fd=os.open('backend',flags,dir_fd=parent_fd); os.close(backend_fd)
 try: os.mkdir('shared',0o755,dir_fd=parent_fd)
 except FileExistsError: pass
 shared_fd=os.open('shared',flags,dir_fd=parent_fd)
 try:
  # O_EXCL refuses an existing file, directory or symlink, even if identical.
  fd=os.open('markdown-image-cases.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o444,dir_fd=shared_fd)
  with os.fdopen(fd,'wb') as f: f.write(data)
 finally: os.close(shared_fd)
finally: os.close(parent_fd)
print('Restored without overwrite:',parent/'shared/markdown-image-cases.json')
