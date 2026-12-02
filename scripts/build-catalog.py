"""Reproducible catalog and lossless per-system GLB splitting. No clinical ontology inferred."""
import json,struct,copy,hashlib,re,collections,pathlib
P=pathlib.Path('public/models'); raw=json.loads((P/'registry.json').read_text()); b=(P/'anatomy.glb').read_bytes(); n=struct.unpack_from('<I',b,12)[0]; gltf=json.loads(b[20:20+n]); binary=b[28+n:]; nodes={x['name']:x for x in gltf['nodes'] if 'mesh' in x}
def bounds(items):return [[min(p['bounds'][0][i] for p in items) for i in range(3)],[max(p['bounds'][1][i] for p in items) for i in range(3)]]
def center(b):return [(b[0][i]+b[1][i])/2 for i in range(3)]
def slug(s):return re.sub('[^a-z0-9]+','-',s.lower()).strip('-')
def vec(a,b):return [a[i]+b[i] for i in range(3)]
whole=bounds(raw); mid=center(whole); grouped=collections.defaultdict(list)
for p in raw:grouped[p['fmaId'] or (p['id'] if p.get('source') == 'Z-Anatomy' else 'unmapped:'+p['id'])].append(p)
hierarchy={};structures=[];components=[];chunks=[]
systemVectors={'Skeleton':[0,0,0],'Muscular System':[0,0,160],'Arteries':[-180,0,70],'Veins':[180,0,70],'Heart':[0,0,260],'Nervous System':[0,0,-200],'Respiratory System':[0,80,180],'Digestive System':[0,-60,220],'Urinary System':[150,-70,120],'Reproductive System':[0,-140,160],'Lymphatic System':[-160,0,-100],'Endocrine System':[160,0,-100],'Sensory Organs':[0,90,120],'Integumentary System':[0,0,350]}
categoryMap={'Skeleton':'Bone','Muscular System':'Muscle','Arteries':'Artery','Veins':'Vein','Nervous System':'Nervous structure'}
source={'title':'BodyParts3D 4.0 source identity','url':'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html'}
for sid,items in grouped.items():
 p=items[0]; name=p['name']; system=p['system']; side=re.search(r'\b(left|right)\b',name.lower());side=side.group(1) if side else 'unspecified'; cat=categoryMap.get(system,'Anatomical structure'); bb=bounds(items); cc=center(bb); root='system:'+slug(system);sub=root+':'+slug(cat);group=sub+':'+side
 for id,label,level,parent in [(root,system,'system',None),(sub,cat,'subsystem',root),(group,side.capitalize(),'group',sub)]:hierarchy[id]={'id':id,'name':label,'level':level,'parentId':parent,'provenance':'Application navigation grouping; not validated anatomical containment'}
 sv=[(cc[0]-mid[0])*.55,(cc[1]-mid[1])*.2,(cc[2]-mid[2])*.6]; sys=systemVectors.get(system,[0,0,100]);lat=[100 if side=='left' else -100 if side=='right' else 0,0,0]
 s={'id':sid,'name':name if p['fmaId'] else 'Unclassified component '+p['id'],'fmaId':p['fmaId'],'identified':bool(p['fmaId']),'system':system,'subsystem':cat,'group':side.capitalize(),'parentId':group,'category':cat,'laterality':side,'latin':None,'region':None,'meshIds':[x['id'] for x in items],'relatedIds':[],'synonyms':[],'sources':[source] if p['fmaId'] else [],'metadataVerified':False,'bounds':bb,'center':cc,'metadata':{'description':None,'location':None,'function':None,'origin':None,'insertion':None,'notes':[]}}
 for term,alias in {'femur':'thigh bone','patella':'kneecap','tibia':'shinbone','clavicle':'collarbone','scapula':'shoulder blade'}.items():
  if re.search(r'\b'+term+r'\b',name.lower()):s['synonyms'].append(alias)
 if p.get("source") == "BodyParts3D 4.3":
  s["sources"]=[{"title":"BodyParts3D 4.3 · original OBJ header and geometry","url":"https://github.com/olivercase/body_parts_3d_api/tree/main/meshes"}]
 if p.get("source") == "Z-Anatomy":
  s["name"]=p["name"]
  s["sources"]=[{"title":"Z-Anatomy · CC BY-SA 4.0 · adapted to BodyParts3D","url":"https://github.com/followorbounce/anatomy-explorer/tree/81dd68dc0b275a17e9213a64152d6996b7e079f7"}]
  s["metadata"]["notes"].append("Position adapted to the BodyParts3D reference. Local placement is approximate.")
  if system=="Lymphatic System":s["synonyms"].append("lymph node")
 structures.append(s)
 for p in items:
  node=nodes[p['id']];res=[(p['center'][i]-cc[i])*.7 for i in range(3)]
  components.append({'id':p['id'],'structureId':sid,'system':system,'center':p['center'],'bounds':p['bounds'],'original':{'position':node.get('translation',[0,0,0]),'quaternion':node.get('rotation',[0,0,0,1]),'scale':node.get('scale',[1,1,1])},'explode':{'piece':vec(sv,res),'structure':sv,'system':sys,'hierarchy':vec(vec(sys,lat),[v*.35 for v in sv])}})
for s in structures:
 if s['laterality'] in ('left','right'):
  other='right' if s['laterality']=='left' else 'left';target=re.sub(r'\b'+s['laterality']+r'\b',other,s['name'].lower());s['relatedIds']=[x['id'] for x in structures if x['name'].lower()==target and x['system']==s['system']]
# Concise paraphrases verified against OpenStax §§8.2 and 8.4; no unsupported muscle facts.
notes={'humerus':('The single bone of the upper arm.','Upper arm, between shoulder and elbow.','Articulates with the scapula, radius and ulna.','8-2-bones-of-the-upper-limb'),'radius':('The lateral bone of the forearm in anatomical position.','Forearm, on the thumb side.','Participates in forearm rotation.','8-2-bones-of-the-upper-limb'),'ulna':('The medial bone of the forearm in anatomical position.','Forearm, on the little-finger side.','Forms part of the elbow joint with the humerus.','8-2-bones-of-the-upper-limb'),'femur':('The thigh bone connects the hip region to the knee.','Thigh.','Articulates with the hip bone, tibia and patella.','8-4-bones-of-the-lower-limb'),'tibia':('The larger, medial bone of the leg.','Between knee and ankle.','Carries most of the weight transmitted through the leg.','8-4-bones-of-the-lower-limb'),'fibula':('The slender bone on the lateral side of the leg.','Lateral leg.','Its distal end forms the lateral malleolus at the ankle.','8-4-bones-of-the-lower-limb'),'patella':('The kneecap articulates with the distal femur.','Anterior knee.','Improves the leverage of the quadriceps tendon.','8-4-bones-of-the-lower-limb')}
for s in structures:
 term=re.sub(r'^(Left|Right) ','',s['name']).lower()
 if term in notes:
  d,l,f,url=notes[term];s['metadata'].update(description=d,location=l,function=f);s['region']='Upper limb' if url.startswith('8-2') else 'Lower limb';s['metadataVerified']=True;s['sources'].append({'title':'OpenStax Anatomy and Physiology §'+('8.2' if url.startswith('8-2') else '8.4'),'url':'https://openstax.org/books/anatomy-and-physiology/pages/'+url})
# Original flat nodes have no parent transforms; preserve every accessor byte exactly.
for system in sorted(set(x['system'] for x in raw)):
 items=[x for x in raw if x['system']==system];out={'asset':gltf['asset'],'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':gltf['materials'],'buffers':[],'bufferViews':[],'accessors':[]};data=bytearray();accessMap={};viewMap={}
 def accessor(old):
  if old in accessMap:return accessMap[old]
  a=copy.deepcopy(gltf['accessors'][old]);v=a['bufferView']
  if v not in viewMap:
   bv=copy.deepcopy(gltf['bufferViews'][v]);start=bv.get('byteOffset',0);payload=binary[start:start+bv['byteLength']];data.extend(b'\0'*((-len(data))%4));bv['byteOffset']=len(data);bv['buffer']=0;data.extend(payload);viewMap[v]=len(out['bufferViews']);out['bufferViews'].append(bv)
  a['bufferView']=viewMap[v];accessMap[old]=len(out['accessors']);out['accessors'].append(a);return accessMap[old]
 for p in items:
  node=copy.deepcopy(nodes[p['id']]);mesh=copy.deepcopy(gltf['meshes'][node['mesh']]);node['mesh']=len(out['meshes'])
  for prim in mesh['primitives']:
   prim['attributes']={key:accessor(val) for key,val in prim['attributes'].items()}
   if 'indices'in prim:prim['indices']=accessor(prim['indices'])
  out['meshes'].append(mesh);out['scenes'][0]['nodes'].append(len(out['nodes']));out['nodes'].append(node)
 data.extend(b'\0'*((-len(data))%4));out['buffers']=[{'byteLength':len(data)}];j=json.dumps(out,separators=(',',':')).encode();j+=b' '*((-len(j))%4);content=struct.pack('<III',0x46546c67,2,28+len(j)+len(data))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(data),0x004e4942)+data;name=slug(system)+'.glb';(P/'chunks').mkdir(exist_ok=True);(P/'chunks'/name).write_bytes(content);chunks.append({'id':slug(system),'system':system,'url':'/models/chunks/'+name,'meshIds':[p['id'] for p in items],'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()})
catalog={'version':2,'structures':structures,'components':components,'hierarchy':list(hierarchy.values()),'chunks':chunks,'bounds':whole,'counts':{'catalogEntries':len(structures),'identifiedConcepts':sum(s['identified'] for s in structures),'unclassifiedEntries':sum(not s['identified'] for s in structures),'meshComponents':len(components),'verifiedMetadata':sum(s['metadataVerified'] for s in structures)},'audit':{'classification':'Source-derived labels; system and hierarchy assignments require expert review.','entities':'FMA concepts are grouped; distinct physical instances sharing a concept may not be distinguishable.','explosion':'Stored deterministic spatial vectors, illustrative rather than clinically validated.','duplicatesMerged':len(raw)-len(structures),'originalAssetSha256':hashlib.sha256(b).hexdigest()}}
(P/'catalog.json').write_text(json.dumps(catalog,separators=(',',':')));print(json.dumps(catalog['counts']));print('Lossless chunks:',len(chunks))
