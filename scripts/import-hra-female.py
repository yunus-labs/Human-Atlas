"""HRA united-female v1.10 -> browser chunks. Requires numpy, fast-simplification.
Run from project root: python scripts/import-hra-female.py SOURCE.glb
Source: https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/assets/3d-vh-f-united.glb
CC BY 4.0. Original world transforms preserved in millimetres. No new anatomy.
"""
import sys,json,struct,pathlib,hashlib,re
import numpy as np
import fast_simplification
raw=pathlib.Path(sys.argv[1]).read_bytes();n=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+n]);binary=raw[28+n:]
P=pathlib.Path('public/models/female');P.mkdir(parents=True,exist_ok=True)
def acc(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']];cols={'SCALAR':1,'VEC3':3,'VEC2':2,'VEC4':4}[a['type']]
 return np.ndarray((a['count'],cols),dtype=dt,buffer=binary,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',np.dtype(dt).itemsize*cols),np.dtype(dt).itemsize)).copy()
def transform(node):
 if 'matrix'in node:return np.array(node['matrix']).reshape(4,4).T
 x,y,z,w=node.get('rotation',[0,0,0,1]);R=np.array([[1-2*y*y-2*z*z,2*x*y-2*z*w,2*x*z+2*y*w],[2*x*y+2*z*w,1-2*x*x-2*z*z,2*y*z-2*x*w],[2*x*z-2*y*w,2*y*z+2*x*w,1-2*x*x-2*y*y]])
 M=np.eye(4);M[:3,:3]=R@np.diag(node.get('scale',[1,1,1]));M[:3,3]=node.get('translation',[0,0,0]);return M
systemmap={'integumentary':'Integumentary System','nervous':'Nervous System','muscular':'Muscular System','reproductive':'Reproductive System','digestive':'Digestive System','urinary':'Urinary System','circulatory':'Cardiovascular System','respiratory':'Respiratory System','lymphatic':'Lymphatic System','skeletal':'Skeleton','lower_limb':'Regional anatomy'}
records=[];sourceTriangles=0
sourceurl='https://lod.humanatlas.io/ref-organ/united-female/v1.10/'
def walk(i,parent,system):
 global sourceTriangles
 node=g['nodes'][i];M=parent@transform(node)
 if i in g['nodes'][0]['children']:system=next((v for k,v in systemmap.items() if k in node['name']),'Regional anatomy')
 if 'mesh'in node:
  extra=node.get('extras',{});label=extra.get('label') or node['name'].replace('VH_F_','').replace('_',' ')
  for pi,prim in enumerate(g['meshes'][node['mesh']]['primitives']):
   pos=acc(prim['attributes']['POSITION']);pos=(pos@M[:3,:3].T+M[:3,3])*1000
   faces=acc(prim['indices']).reshape(-1,3).astype(np.int32);sourceTriangles+=len(faces)
   pos,inverse=np.unique(pos,axis=0,return_inverse=True);faces=inverse[faces].astype(np.int32)
   if len(faces)>6000:pos,faces=fast_simplification.simplify(pos,faces,target_count=max(6000,int(len(faces)*.18)),agg=5)
   pos=np.asarray(pos,dtype='<f4');faces=np.asarray(faces,dtype='<u4')
   normals=np.zeros_like(pos);fn=np.cross(pos[faces[:,1]]-pos[faces[:,0]],pos[faces[:,2]]-pos[faces[:,0]])
   for col in range(3):np.add.at(normals,faces[:,col],fn)
   normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-20)
   oid=extra.get('ontologyid','');valid=bool(re.fullmatch(r'(FMA|UBERON):[0-9]+',oid));fid=oid.replace(':','') if oid.startswith('FMA:') else None
   side=re.search(r'\b(left|right)\b',label.lower());side=side.group(1) if side else ('left' if node['name'].endswith('_L') else 'right' if node['name'].endswith('_R') else 'unspecified')
   records.append(dict(id=f'hra-f-{i}-{pi}',name=label,sourceNode=node['name'],ontologyId=oid if valid else None,fmaId=fid,identified=valid,system=system,laterality=side,bounds=[pos.min(axis=0).tolist(),pos.max(axis=0).tolist()],pos=pos,faces=faces,normals=normals.astype('<f4')))
 for child in node.get('children',[]):walk(child,M,system)
for i in g['scenes'][g.get('scene',0)]['nodes']:walk(i,np.eye(4),'Regional anatomy')
whole=[[min(r['bounds'][0][k] for r in records) for k in range(3)],[max(r['bounds'][1][k] for r in records) for k in range(3)]];mid=[sum(v)/2 for v in zip(*whole)]
structures=[];components=[];hierarchy=[];chunks=[]
separation={'Skeleton':[0,0,0],'Muscular System':[0,0,160],'Cardiovascular System':[-180,0,70],'Nervous System':[0,0,-200],'Respiratory System':[0,80,180],'Digestive System':[0,-60,220],'Urinary System':[150,-70,120],'Reproductive System':[0,-140,160],'Lymphatic System':[-160,0,-100],'Integumentary System':[0,0,350],'Regional anatomy':[180,-140,0]}
for system in sorted({r['system'] for r in records}):
 sid='hra-system:'+system;hierarchy.append(dict(id=sid,name=system,level='system',parentId=None,provenance='HRA source top-level grouping'))
 items=[r for r in records if r['system']==system]
 for r in items:
  cc=[sum(v)/2 for v in zip(*r['bounds'])];v=[(cc[k]-mid[k])*.5 for k in range(3)]
  structures.append(dict(id=r['id'],name=r['name'],fmaId=r['fmaId'],ontologyId=r['ontologyId'],identified=r['identified'],system=system,subsystem='Source structure',group=r['laterality'].capitalize(),parentId=sid,category='Anatomical structure',laterality=r['laterality'],latin=None,region=None,meshIds=[r['id']],relatedIds=[],synonyms=[r['sourceNode']],sources=[dict(title='HRA female v1.10 · CC BY 4.0',url=sourceurl)],metadataVerified=False,bounds=r['bounds'],center=cc,metadata=dict(description=None,location=None,function=None,origin=None,insertion=None,notes=[])))
  components.append(dict(id=r['id'],structureId=r['id'],system=system,center=cc,bounds=r['bounds'],original=dict(position=[0,0,0],quaternion=[0,0,0,1],scale=[1,1,1]),explode=dict(piece=v,structure=v,system=separation[system],hierarchy=[separation[system][k]+v[k]*.35 for k in range(3)])))
 for start in range(0,len(items),10):
  batch=items[start:start+10];out=dict(asset=dict(version='2.0',generator='Human Atlas HRA import'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[],buffers=[]);data=bytearray()
  def put(a,type,ctype):
   data.extend(b'\0'*((-len(data))%4));view=len(out['bufferViews']);out['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=a.nbytes));data.extend(a.tobytes());ac=dict(bufferView=view,componentType=ctype,count=len(a),type=type)
   if type=='VEC3':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
   out['accessors'].append(ac);return len(out['accessors'])-1
  for r in batch:
   position=put(r['pos'],'VEC3',5126);normal=put(r['normals'],'VEC3',5126);indices=put(r['faces'].reshape(-1),'SCALAR',5125)
   out['scenes'][0]['nodes'].append(len(out['nodes']));out['nodes'].append(dict(name=r['id'],mesh=len(out['meshes'])));out['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=position,NORMAL=normal),indices=indices)]))
  data.extend(b'\0'*((-len(data))%4));out['buffers']=[dict(byteLength=len(data))];j=json.dumps(out,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
  content=struct.pack('<III',0x46546c67,2,28+len(j)+len(data))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(data),0x004e4942)+data
  name=re.sub('[^a-z]+','-',system.lower())+f'-{start//10}.glb';(P/name).write_bytes(content);chunks.append(dict(id=name,system=system,url='/models/female/'+name,meshIds=[r['id'] for r in batch],bytes=len(content),sha256=hashlib.sha256(content).hexdigest()))
c=dict(version=3,reference='HRA female v1.10 · selected reference structures; incomplete whole-body coverage',sex='female',structures=structures,components=components,hierarchy=hierarchy,chunks=chunks,bounds=whole,counts=dict(catalogEntries=len(structures),identifiedConcepts=sum(s['identified'] for s in structures),unclassifiedEntries=sum(not s['identified'] for s in structures),meshComponents=len(components),verifiedMetadata=0),audit=dict(source=sourceurl,license='CC BY 4.0',sourceSha256=hashlib.sha256(raw).hexdigest(),sourceTriangles=sourceTriangles,outputTriangles=sum(len(r['faces']) for r in records),identity='Counts refer to source entries, not unique ontology concepts.',modifications='Transforms baked to mm; coincident vertices welded; normals recomputed; meshes >6000 triangles reduced to max(6000,18% original). No invented structures.'))
(P/'catalog.json').write_text(json.dumps(c,separators=(',',':')));print(json.dumps(c['counts']));print(c['audit'])
