
import difflib,gzip,hashlib,io,json,os,re,stat,tarfile
from pathlib import Path,PurePosixPath
R=Path('/workspace/dayi-qa/backend'); O=Path(__file__).resolve().parent
P=Path('/workspace/dayi-qa/prd-rules-v1.0.md'); F=Path('/workspace/dayi-qa/shared/markdown-image-cases.json')
A=R/'releases/dayi-qa-711-20261119T034427-PST-496a09b3'; B=R/'releases/dayi-qa-711-fixture-20261119T034552-PST-79f3be1d'
M=A/'dayi-qa-backend-711.tar.gz'; S=B/'dayi-qa-711-shared-fixture.tar.gz'
MH='6e6aa049d09f0bf87cf5a5a6f7c0419cc39e0e480cdb1309426f33d5bc3013b2'; SH='93f70ecab1f292e04d50f9e219a3ced5acf5f38ea3ec5d3e9a72408a7012d361'
L=R/'logs/verification-2026-11-19-rule15-10'
LF=['targeted.log','full.log','build.log','tsc.log','results.txt','input-check.json','validation-summary.json']
RF=['README.md','package.json','package-lock.json','jest.config.js','nest-cli.json','tsconfig.json','tsconfig.build.json','.env.example','.gitignore']
TREES={'src':{'.ts'},'test':{'.ts'},'docs':{'.md'},'prisma':{'.ts','.prisma','.sql','.toml'},'scripts':{'.sh'}}
EXPECTED={'README.md','docs/api.md','docs/STATUS-api-v1.0.7-sync.md','docs/PROGRESS-2026-11-11.md','test/qa-questions-core.e2e-spec.ts'}
h=lambda b:hashlib.sha256(b).hexdigest()
j=lambda a:(json.dumps(a,ensure_ascii=False,sort_keys=True,indent=2)+'\n').encode()
def read(p):
 for x in [p,*p.parents]: assert not x.is_symlink(),str(x)
 assert stat.S_ISREG(p.lstat().st_mode),str(p)
 with os.fdopen(os.open(p,os.O_RDONLY|os.O_NOFOLLOW),'rb') as f:return f.read()
def frozen():
 return {str(p):{'mode':stat.S_IMODE(p.lstat().st_mode),'sha256':h(read(p)) if p.is_file() else None} for d in [A,B] for p in [d,*d.iterdir()]}
def inventory():
 result=list(RF)
 for tree,exts in TREES.items():
  for parent,dirs,files in os.walk(R/tree,followlinks=False):
   for name in dirs+files: assert not (Path(parent)/name).is_symlink()
   for name in files:
    p=Path(parent)/name; assert p.suffix in exts,str(p); result.append(p.relative_to(R).as_posix())
 return sorted(result)
assert not (O/'manifest.json').exists() and not (O/'dayi-qa-backend-716-rule15-10.tar.gz').exists()
old=frozen(); assert h(read(M))==MH and h(read(S))==SH
files=inventory(); paths={'parent/backend/'+x:R/x for x in files}
paths.update({'evidence/rule15-10/'+x:L/x for x in LF}); paths.update({'parent/shared/markdown-image-cases.json':F,'reference/prd-rules-v1.0.md':P})
data={n:read(p) for n,p in sorted(paths.items())}; before={n:h(b) for n,b in data.items()}
fixture=json.loads(data['parent/shared/markdown-image-cases.json']); assert len(fixture)==127 and len({x['id'] for x in fixture})==127
assert all(isinstance(x['markdown'],str) and type(x['expectReject']) is bool for x in fixture)
check=json.loads(data['evidence/rule15-10/input-check.json']); validation=json.loads(data['evidence/rule15-10/validation-summary.json'])
assert check['fixture_sha256_before']==before['parent/shared/markdown-image-cases.json']==validation['fixture']['sha256_before_and_after']
assert check['rule_sha256']==before['reference/prd-rules-v1.0.md']
assert validation['full']['passed']==716 and validation['full']['skipped']==0
assert '716 passed, 716 total' in data['evidence/rule15-10/full.log'].decode() and 'PASS test/markdown-shared-cases.e2e-spec.ts' in data['evidence/rule15-10/full.log'].decode()
assert '66 passed, 66 total' in data['evidence/rule15-10/targeted.log'].decode()
assert all('exit=0' in line for line in data['evidence/rule15-10/results.txt'].decode().splitlines() if line)
base={}
with tarfile.open(M,'r:gz') as tf:
 for t in tf.getmembers():
  if t.isfile() and t.name.startswith('backend/'):base[t.name[8:]]=tf.extractfile(t).read()
assert set(base)==set(files)
changed=[]; patch=[]
for x in files:
 b=data['parent/backend/'+x]
 if b!=base[x]:
  changed.append({'path':x,'before_sha256':h(base[x]),'after_sha256':h(b)})
  patch.extend(difflib.unified_diff(base[x].decode().splitlines(True),b.decode().splitlines(True),fromfile='711/backend/'+x,tofile='716/backend/'+x))
assert {x['path'] for x in changed}==EXPECTED
src=[x for x in files if x.startswith('src/')]; assert len(src)==70 and all(data['parent/backend/'+x]==base[x] for x in src)
patterns=[rb'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----',rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})',rb'\b[rs]k_live_[A-Za-z0-9]{16,}',rb'\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}',rb'\bnpm_[A-Za-z0-9]{30,}']
for n,b in data.items():
 for pattern in patterns: assert not re.search(pattern,b),n
ex=data['parent/backend/.env.example'].decode(); assert 'JWT_ACCESS_SECRET=请替换' in ex and 'ADMIN_PASSWORD=请替换' in ex
changes={'changed_files':changed,'added_files':[],'removed_files':[],'unchanged_business_source_files':70,'business_functional_changes':0,'dependencies_configs_scripts_migrations_unchanged':True}
manifest={'delivery':'716-rule15.10-test-and-doc-only','supersedes_packaging_candidate':{'path':'/workspace/dayi-qa/backend/releases/dayi-qa-716-rule15-10-20261119T035944-PST-3bc260d0','reason':'Candidate SHA256SUMS incorrectly included its own empty-file hash; source archive integrity itself passed. Candidate left untouched, not delivered; new batch excludes checksum file from its own checksum list.'},'working_directory':str(R),'batch_directory':str(O),'allowlist':{'root_files':RF,'trees_and_suffixes':{k:sorted(v) for k,v in TREES.items()},'resolved_source_files':files,'logs':LF,'external_readonly':[str(P),str(F)]},'exclusions':['node_modules','real .env and other non-example env','credentials/private keys','database data/runtime/.pgdata','dist/coverage/caches/tsbuildinfo','releases itself','all logs except explicit 15.10 evidence list','any path outside allowlist'],'changes_vs_711':changes,'baseline711':{'main':str(M),'main_sha256_before_after':MH,'fixture_supplement':str(S),'supplement_sha256_before_after':SH,'all_old_files_hashes_and_permissions_unchanged':True,'acceptance':'Prior711 acceptance is NOT716 increment validation/acceptance'},'rule':{'original':str(P),'snapshot':'reference/prd-rules-v1.0.md','sha256':before['reference/prd-rules-v1.0.md'],'read_only_rule15_10_lines':'66-68'},'fixture':{'original':str(F),'snapshot':'parent/shared/markdown-image-cases.json','original_and_snapshot_sha256':before['parent/shared/markdown-image-cases.json'],'case_count':127,'test_path':'parent/backend/test/../../shared/markdown-image-cases.json','current_full_run':'127 parameter cases plus schema test; suite PASS/no skips; digest stable before/after current full run','historical711_identity':'Not proven: historical711 records lacked fixture content digest'},'validation':validation,'original_logs':str(L),'history_caveat':'716 targeted66/full716/build/tsc once each. No new triple/concurrent runs. 711 acceptance,694 and672 historical repeated/concurrent records do not count.','security':{'symlinks_special_files':'rejected, never followed','credential_signature_scan':'PASS (not absolute proof of no possible secret)','example':'Identical711 template with replacement JWT/admin placeholders, synthetic localhost qa:qa and example.com only; actual .env never read','tar_paths':'strictly allowlisted, no forbidden paths'},'stability':{'before_after_input_hashes':'identical; includes source, fixture, PRD, logs','inventory':'identical','determinism':'sorted USTAR, uid/gid/mtime0, blank owners, gzip empty filename/mtime0; twice byte-identical','permissions':'batch0555 artifacts0444; tar dirs0555, regular files0444 except scripts/*.sh0555; owner can chmod, not WORM'},'input_sha256':before,'packaging_command':'python3 '+str(O/'packaging.py')}
notes='\n'.join(['# 716 / 规则15.10 独立增量交付','', '仅测试与文档5文件变更；70个src文件与依赖/配置/迁移/脚本对711字节相同。完整diff/hash见delivery/。', '', '## 在全新工作目录复现（本次未额外重复运行）','前提：Node >=20.19，Linux/PostgreSQL环境符合backend README，npm ci可联网。测试默认独立库。','',"BATCH='"+str(O)+"'",'(cd "$BATCH" && sha256sum -c SHA256SUMS)','DEST=$(mktemp -d)','tar --keep-old-files -xzf "$BATCH/dayi-qa-backend-716-rule15-10.tar.gz" -C "$DEST"','# 仅解出工作副本需要写权限；不改任何冻结批次。','chmod -R u+w "$DEST/parent"','cd "$DEST/parent/backend"','npm ci','export MARKDOWN_CASES_FILE="$DEST/parent/shared/markdown-image-cases.json"','npm test -- --runTestsByPath test/qa-questions-core.e2e-spec.ts','npm test','npm run build','npx tsc --noEmit -p tsconfig.json','','归档parent/backend/../shared恰好是parent/shared；默认测试读取路径吻合。mktemp新目录与--keep-old-files避免覆盖。','','本增量实际仅定向66/全量716(13套件、失败0、skip0、共享127例+结构断言)/build/tsc各1次。日志evidence/rule15-10/；原日志 '+str(L)+'。711双包历史验收、694快照、672旧三连/并发不代表本版；本版无三连/并发，待PM另安排增量验收。','','fixture当前运行前后hash一致；无法证明与历史711运行时文件字节相同，不补造历史证据。','','新批次文件0444、目录0555，owner可chmod，非不可变存储；旧双包文件与权限未改。',''])
data.update({'delivery/manifest.json':j(manifest),'delivery/changes-vs-711.json':j(changes),'delivery/changes-vs-711.patch':''.join(patch).encode(),'delivery/input-sha256-before.json':j(before),'delivery/allowlist.txt':('\n'.join(sorted(paths))+'\n').encode(),'delivery/REPRODUCE.md':notes.encode(),'delivery/packaging.py':read(Path(__file__))})
def pack():
 out=io.BytesIO()
 with gzip.GzipFile(filename='',mode='wb',fileobj=out,mtime=0,compresslevel=9) as gz:
  with tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tf:
   dirs={str(p) for n in data for p in PurePosixPath(n).parents if str(p)!='.'}
   for n in sorted(dirs|set(data)):
    t=tarfile.TarInfo(n);t.uid=t.gid=t.mtime=0;t.uname=t.gname=''
    if n in dirs:t.type=tarfile.DIRTYPE;t.mode=0o555;tf.addfile(t)
    else:t.mode=0o555 if n.startswith('parent/backend/scripts/') and n.endswith('.sh') else 0o444;t.size=len(data[n]);tf.addfile(t,io.BytesIO(data[n]))
 return out.getvalue()
blob=pack();assert blob==pack();listing=[]
with tarfile.open(fileobj=io.BytesIO(blob),mode='r:gz') as tf:
 for t in tf.getmembers():
  parts=PurePosixPath(t.name).parts
  assert not t.name.startswith('/') and '..' not in parts
  assert not any(x in parts for x in ['node_modules','releases','.pgdata','dist','coverage','.git','__pycache__'])
  assert not any(x.startswith('.env') and x!='.env.example' for x in parts)
  assert not any(x.endswith(('.pem','.key','.p12','.pfx','.db','.sqlite','.tsbuildinfo')) for x in parts)
  assert t.isfile() or t.isdir();assert not t.mode&0o222 and t.uid==t.gid==t.mtime==0
  if t.isfile():assert t.name in data and tf.extractfile(t).read()==data[t.name]
  listing.append(f'{t.mode:04o} {t.size:9d} {t.name}')
after={n:h(read(p)) for n,p in sorted(paths.items())};assert before==after and files==inventory() and old==frozen()
assert h(read(M))==MH and h(read(S))==SH
report={'status':'PASS','source_files':len(files),'unchanged_src_files':70,'changed_test_docs_files':5,'business_functional_changes':0,'input_hashes_identical':True,'fixture_prd_snapshot_hash_equal':True,'frozen711_hashes_modes_unchanged':True,'deterministic_double_generation_equal':True,'regular_archive_files':len(data),'symlinks':0,'credential_signature_tar_paths':'PASS','archive_sha256':h(blob)}
outputs={'dayi-qa-backend-716-rule15-10.tar.gz':blob,'manifest.json':j(manifest),'changes-vs-711.json':j(changes),'changes-vs-711.patch':''.join(patch).encode(),'input-sha256-before.json':j(before),'input-sha256-after.json':j(after),'allowlist.txt':data['delivery/allowlist.txt'],'archive-list.txt':('\n'.join(listing)+'\n').encode(),'REPRODUCE.md':notes.encode(),'packaging-verification.json':j(report),'frozen711-before-after.json':j(old)}
for n,b in outputs.items():
 with (O/n).open('xb') as f:f.write(b)
with (O/'SHA256SUMS').open('x') as f:f.write(''.join(f'{h(read(p))}  {p.name}\n' for p in sorted(O.iterdir()) if p.is_file() and p.name!='SHA256SUMS'))
for p in O.iterdir():p.chmod(0o444)
O.chmod(0o555)
print(json.dumps({'batch':str(O),'archive':str(O/'dayi-qa-backend-716-rule15-10.tar.gz'),'archive_sha256':h(blob),'rule_sha256':before['reference/prd-rules-v1.0.md'],'fixture_sha256':before['parent/shared/markdown-image-cases.json'],'verification':report},ensure_ascii=False,indent=2))
