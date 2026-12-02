"""Bundle female overview downloads without changing geometry or full-detail sources."""
from pathlib import Path
import json,struct,gzip,hashlib,copy
root=Path('public'); path=root/'models/female-atlas.json'; c=json.loads(path.read_text())
def read(url):
 b=(root/url.lstrip('/')).read_bytes(); n=struct.unpack_from('<I',b,12)[0]
 return json.loads(b[20:20+n]),b[28+n:]
def merge(chunks):
 out=dict(asset={'version':'2.0'},scene=0,scenes=[{'nodes':[]}],nodes=[],meshes=[],bufferViews=[],accessors=[],buffers=[]); bins=[]; offset=0
 for chunk in chunks:
  g,b=read(chunk['url'].replace('/models/','/models/overview/'))
  assert all(set(n)=={'name','mesh'} for n in g['nodes'])
  ai,vi,mi,ni=len(out['accessors']),len(out['bufferViews']),len(out['meshes']),len(out['nodes'])
  for v in g['bufferViews']: v['byteOffset']=v.get('byteOffset',0)+offset; out['bufferViews'].append(v)
  for a in g['accessors']: a['bufferView']+=vi;out['accessors'].append(a)
  for m in g['meshes']:
   for p in m['primitives']:
    assert 'material' not in p and 'extensions' not in p
    p['indices']+=ai;p['attributes']={k:v+ai for k,v in p['attributes'].items()}
   out['meshes'].append(m)
  for n in g['nodes']:n['mesh']+=mi;out['nodes'].append(n)
  out['scenes'][0]['nodes']+=list(range(ni,len(out['nodes'])))
  bins.append(b);offset+=len(b)
 out['buffers']=[{'byteLength':offset}];j=json.dumps(out,separators=(',',':')).encode();j+=b' '*((-len(j))%4);b=b''.join(bins)
 return struct.pack('<III',0x46546c67,2,28+len(j)+len(b))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(b),0x004e4942)+b
batches=[]
for system in dict.fromkeys(x['system'] for x in c['chunks']):
 batch=[];size=0;count=0
 for chunk in [x for x in c['chunks'] if x['system']==system]:
  n=(root/chunk['url'].lstrip('/').replace('models/','models/overview/',1)).stat().st_size
  if batch and (size+n>3*1024*1024 or count+len(chunk['meshIds'])>100):batches.append(batch);batch=[];size=0;count=0
  batch.append(chunk);size+=n;count+=len(chunk['meshIds'])
 if batch:batches.append(batch)
c['overviewBundles']=[]
for i,batch in enumerate(batches):
 data=merge(batch); url=f'/models/female-loading/bundle-{i}.glb'; f=root/url.lstrip('/');f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(data);f.with_suffix('.glb.gz').write_bytes(gzip.compress(data,mtime=0))
 c['overviewBundles'].append(dict(id=f'female-bundle-{i}',system=batch[0]['system'],url=url,meshIds=[m for ch in batch for m in ch['meshIds']],sourceUrls=[ch['url'] for ch in batch],bytes=len(data),sha256=hashlib.sha256(data).hexdigest()))
path.write_text(json.dumps(c,separators=(',',':'))+'\n');print({'originalChunks':len(c['chunks']),'overviewBundles':len(batches),'meshes':len(c['components'])})
