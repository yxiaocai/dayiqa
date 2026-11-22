#!/usr/bin/env python3
"""Local read-only 711 delivery packager; run only in a new unique batch directory."""
import gzip, hashlib, io, json, os, re, stat, tarfile
from pathlib import Path, PurePosixPath

ROOT=Path('/workspace/dayi-qa/backend')
BATCH=Path(__file__).resolve().parent
RULE=Path('/workspace/dayi-qa/prd-rules-v1.0.md')
EVIDENCE='logs/verification-2026-11-19-acceptance-final'
ROOT_FILES=['README.md','package.json','package-lock.json','jest.config.js','nest-cli.json','tsconfig.json','tsconfig.build.json','.env.example','.gitignore']
TREES={'src':{'.ts'},'test':{'.ts'},'docs':{'.md'},'prisma':{'.ts','.prisma','.sql','.toml'},'scripts':{'.sh'}}
LOGS=['state.log','full.log','build.log','tsc.log','results.txt']
if any((BATCH/x).exists() for x in ['manifest.json','dayi-qa-backend-711.tar.gz']):
    raise RuntimeError('Refusing to overwrite existing delivery artifacts')
def digest(b): return hashlib.sha256(b).hexdigest()
def safe_read(p):
    for a in [p,*p.parents]:
        if a.is_symlink(): raise RuntimeError('Symlink forbidden: '+str(a))
    if not stat.S_ISREG(p.lstat().st_mode): raise RuntimeError('Not a regular file: '+str(p))
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
    with os.fdopen(fd,'rb') as f: return f.read()
def inventory():
    result=list(ROOT_FILES)
    for tree,suffixes in TREES.items():
        for parent,dirs,files in os.walk(ROOT/tree,followlinks=False):
            for name in dirs+files:
                p=Path(parent)/name
                if p.is_symlink(): raise RuntimeError('Symlink forbidden: '+str(p))
            for name in files:
                p=Path(parent)/name
                if p.suffix not in suffixes: raise RuntimeError('Unreviewed file extension: '+str(p))
                result.append(p.relative_to(ROOT).as_posix())
    return sorted(result)
source_paths=inventory()
inputs={f'backend/{p}':ROOT/p for p in source_paths}
inputs.update({f'evidence/711-final/{p}':ROOT/EVIDENCE/p for p in LOGS})
inputs['reference/prd-rules-v1.0.md']=RULE
payload={name:safe_read(path) for name,path in sorted(inputs.items())}
before={name:digest(data) for name,data in payload.items()}

# Narrow high-confidence credential signatures. Static test passwords and public
# localhost development defaults in .env.example are not production secrets.
patterns={
 'private_key':rb'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----',
 'aws_access_key':rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',
 'github_token':rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})',
 'stripe_live':rb'\b[rs]k_live_[A-Za-z0-9]{16,}',
 'jwt':rb'\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}',
 'npm_token':rb'\bnpm_[A-Za-z0-9]{30,}',
}
for name,data in payload.items():
    for kind,pattern in patterns.items():
        if re.search(pattern,data): raise RuntimeError('Credential signature '+kind+' in '+name)
# Review the only environment template without loading the real .env.
example=payload['backend/.env.example'].decode()
assert 'JWT_ACCESS_SECRET=请替换' in example
assert 'ADMIN_PASSWORD=请替换' in example
full=payload['evidence/711-final/full.log'].decode()
state_log=payload['evidence/711-final/state.log'].decode()
assert '711 passed, 711 total' in full and '13 passed, 13 total' in full
assert '51 passed, 51 total' in state_log
assert set(payload['evidence/711-final/results.txt'].decode().split())=={'state','full','build','tsc','exit=0'}
manifest={
 'delivery':'dayi-qa-backend-711-final',
 'source_working_directory':str(ROOT),
 'scope':'Local packaging only; no source/docs/PRD changes and no test/build reruns.',
 'explicit_allowlist':{'root_files':ROOT_FILES,'trees_and_allowed_suffixes':{k:sorted(v) for k,v in TREES.items()},'resolved_source_files':source_paths,'evidence_files':[EVIDENCE+'/'+x for x in LOGS],'reference_only':[str(RULE)]},
 'excluded':['node_modules','.env and non-example env files','credentials/private keys','database data/runtime (.pgdata etc.)','dist','coverage/caches/tsbuildinfo','releases (never recursed)','all logs except five listed 711 final logs','all other paths not in resolved allowlist'],
 'reference':{'original':str(RULE),'archive_path':'reference/prd-rules-v1.0.md','sha256':before['reference/prd-rules-v1.0.md'],'snapshot_hash_matches_original':True},
 'verification':{'original_log_directory':str(ROOT/EVIDENCE),'rerun_during_packaging':False,'commands':[{'command':'npm test -- --runTestsByPath test/qa-state.e2e-spec.ts','actual_runs_711_version':1,'result':'51/51 passed; exit 0','log':'evidence/711-final/state.log'},{'command':'npm test','actual_runs_711_version':1,'result':'13 suites; 711/711 passed; failures 0; exit 0','log':'evidence/711-final/full.log'},{'command':'npm run build','actual_runs_711_version':1,'result':'exit 0','log':'evidence/711-final/build.log'},{'command':'npx tsc --noEmit -p tsconfig.json','actual_runs_711_version':1,'result':'exit 0','log':'evidence/711-final/tsc.log'}], 'historical_caveat':'694 tests = preceding version, not 711 evidence. 672 tests = older three sequential full runs plus one dual-process group; neither applies to 711. Current 711 version has no triple/concurrent validation.'},
 'external_test_fixture':{'path':'/workspace/dayi-qa/shared/markdown-image-cases.json','included':False,'reason':'Outside requested backend allowlist; only PRD was explicitly authorized as outside reference.','impact':'Historical 711 run used the external shared fixture. To reproduce all 711 tests, separately provide that approved fixture at sibling shared/markdown-image-cases.json or set MARKDOWN_CASES_FILE. Otherwise shared-cases suite skips; this archive alone does not guarantee a 711-test rerun.'},
 'security':{'symlinks':'rejected; no symlink traversal','special_files':'rejected','credential_signature_scan':'passed for all input bytes; not a mathematical guarantee of absence of every secret','template_review':'.env.example has replacement placeholders, localhost qa:qa development defaults and example.com email only; real .env never read/copied','reviewed_scan_false_positives':'ADMIN_PASSWORD in test/infra = explicit synthetic seed test credentials; must_change_password in docs = field descriptions; no production secret identified'},
 'stability':{'input_hashes_before_after':'identical (source + evidence + PRD), verified again after archive generation','source_file_inventory_before_after':'identical','archive':'sorted POSIX paths; tar USTAR; uid/gid 0; empty owner/group names; mtime 0; gzip mtime 0 and empty filename; generated twice and bytes compared','permissions':'archive/manifest/metadata 0444; batch directory 0555; tar regular files 0444 except scripts/*.sh 0555; tar directories 0555; owner may change permissions; not immutable/WORM'},
 'input_sha256':before,
 'packaging_command':'python3 '+str(BATCH/'packaging.py'),
 'batch_directory':str(BATCH),
}
def json_bytes(obj): return (json.dumps(obj,ensure_ascii=False,sort_keys=True,indent=2)+'\n').encode()
manifest_bytes=json_bytes(manifest)
sums=''.join(f'{sha}  {name}\n' for name,sha in sorted(before.items())).encode()
allowlist=('\n'.join(sorted(inputs))+'\n').encode()
payload.update({'delivery/manifest.json':manifest_bytes,'delivery/INPUT-SHA256SUMS':sums,'delivery/allowlist.txt':allowlist})
# The self-contained audit script is a delivery artifact, not original project source.
payload['delivery/packaging.py']=safe_read(Path(__file__))
def archive_bytes():
    buf=io.BytesIO()
    with gzip.GzipFile(filename='',mode='wb',fileobj=buf,mtime=0,compresslevel=9) as gz:
        with tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
            dirs=set()
            for name in payload:
                dirs.update(str(p) for p in PurePosixPath(name).parents if str(p)!='.')
            for name in sorted(dirs|set(payload)):
                t=tarfile.TarInfo(name+'/ ' if False else name)
                t.uid=t.gid=t.mtime=0; t.uname=t.gname=''
                if name in dirs:
                    t.type=tarfile.DIRTYPE; t.mode=0o555; tar.addfile(t)
                else:
                    data=payload[name]; t.mode=0o555 if name.startswith('backend/scripts/') and name.endswith('.sh') else 0o444
                    t.size=len(data); tar.addfile(t,io.BytesIO(data))
    return buf.getvalue()
blob=archive_bytes()
assert blob==archive_bytes(), 'Nondeterministic archive'
# Verify actual tar members, modes, regular file bytes and exclusion boundaries.
listing=[]
with tarfile.open(fileobj=io.BytesIO(blob),mode='r:gz') as tar:
    for t in tar.getmembers():
        p=PurePosixPath(t.name)
        assert not p.is_absolute() and '..' not in p.parts
        assert not any(x in p.parts for x in ['node_modules','releases','.pgdata','dist','coverage','.git','__pycache__'])
        assert not any(x.startswith('.env') and x!='.env.example' for x in p.parts)
        assert not any(x.endswith(('.pem','.key','.p12','.pfx','.sqlite','.db','.tsbuildinfo')) for x in p.parts)
        assert t.isfile() or t.isdir()
        assert t.uid==t.gid==t.mtime==0 and not (t.mode & 0o222)
        if t.isfile(): assert tar.extractfile(t).read()==payload[t.name]
        listing.append(f'{t.mode:04o} {t.size:9d} {t.name}')
after={name:digest(safe_read(path)) for name,path in sorted(inputs.items())}
assert before==after and source_paths==inventory(), 'Input changed during packaging'
report={ 'status':'PASS','source_files':len(source_paths),'total_input_files':len(inputs),'archive_regular_files':len(payload),'symlinks':0,'input_hashes_unchanged':True,'prd_snapshot_hash_equal':True,'deterministic_double_generation_equal':True,'tar_member_and_permission_checks':'PASS','credential_signature_scan':'PASS','actual_tar_member_list':'archive-list.txt','sha256':digest(blob)}
outputs={'dayi-qa-backend-711.tar.gz':blob,'manifest.json':manifest_bytes,'INPUT-SHA256SUMS.before':sums,'INPUT-SHA256SUMS.after':sums,'allowlist.txt':allowlist,'archive-list.txt':('\n'.join(listing)+'\n').encode(),'packaging-verification.json':json_bytes(report)}
for name,data in outputs.items():
    with (BATCH/name).open('xb') as f: f.write(data)
# Final disk-level checksum verification before write-protecting this delivery batch.
assert digest(safe_read(BATCH/'dayi-qa-backend-711.tar.gz'))==report['sha256']
checks=''.join(f'{digest(safe_read(p))}  {p.name}\n' for p in sorted(BATCH.iterdir()) if p.is_file())
with (BATCH/'SHA256SUMS').open('x') as f: f.write(checks)
for p in BATCH.iterdir(): p.chmod(0o444)
BATCH.chmod(0o555)
print(json.dumps({'batch':str(BATCH),'archive':str(BATCH/'dayi-qa-backend-711.tar.gz'),'archive_sha256':report['sha256'],'rule_sha256':before['reference/prd-rules-v1.0.md'],'source_files':len(source_paths),'archive_bytes':len(blob),'status':'PASS'},ensure_ascii=False,indent=2))
