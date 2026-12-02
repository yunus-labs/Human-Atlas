import csv,collections,struct,zlib,re,json,pathlib
import numpy as np
import fast_simplification
root=pathlib.Path(__file__).parent
rows=list(csv.DictReader(open(root/'elements.txt'),delimiter='\t'))
sets=collections.defaultdict(set)
for r in rows: sets[r['name']].add(r['element file id'])
bones=sets['bone organ']; muscles=sets['muscle organ']|sets['head of muscle organ']
colors={'Skeleton':[.83,.79,.67,1],'Muscular System':[.56,.16,.18,1],'Arteries':[.74,.1,.14,1],'Veins':[.16,.32,.62,1],'Nervous System':[.87,.69,.25,1],'Digestive System':[.63,.35,.27,1],'Respiratory System':[.76,.5,.49,1],'Heart':[.62,.15,.21,1],'Urinary System':[.62,.25,.27,1],'Reproductive System':[.7,.42,.46,1],'Endocrine System':[.74,.55,.27,1],'Lymphatic System':[.35,.58,.42,1],'Sensory Organs':[.44,.6,.64,1],'Integumentary System':[.77,.61,.49,1]}
def system(fid,n):
 n=n.lower()
 if fid in bones: return 'Skeleton'
 if fid in muscles:return 'Muscular System'
 if re.search('aorta|carotid artery|subclavian artery|brachial artery|radial artery|ulnar artery|femoral artery|popliteal artery|tibial artery|iliac artery|pulmonary artery|renal artery|coronary artery|basilar artery|vertebral artery',n):return 'Arteries'
 if re.search('vena cava|jugular vein|subclavian vein|brachial vein|cephalic vein|basilic vein|femoral vein|saphenous vein|iliac vein|renal vein|pulmonary vein|portal vein',n):return 'Veins'
 if re.search('brain|cerebr|cerebell|encephalon|medulla oblongata|pons$|spinal|nerve|third ventricle|fourth ventricle|lateral ventricle',n) and not re.search('artery|vein|muscle|ligament',n):return 'Nervous System'
 if re.search('atrium|ventricle|myocardium|cardiac|heart|mitral|tricuspid',n) and not re.search('brain|cerebr|artery|vein|nerve',n):return 'Heart'
 if re.search('lung|trachea|bronchus|laryn|cricoid|thyroid cartilage',n):return 'Respiratory System'
 if re.search('liver|stomach|intestine|colon|duodenum|jejunum|ileum|esophagus|gallbladder|rectum|cecum|appendix|pancreas|tongue',n) and not re.search('artery|vein|nerve|ligament',n):return 'Digestive System'
 if re.search('kidney|ureter|urinary bladder|urethra',n) and not re.search('artery|vein|nerve',n):return 'Urinary System'
 if re.search('testis|prostate|seminal vesicle|penis|epididymis|ductus deferens',n) and not re.search('artery|vein|nerve',n):return 'Reproductive System'
 if re.search('thyroid gland|adrenal|pituitary|pineal',n) and not re.search('artery|vein|nerve',n):return 'Endocrine System'
 if re.search('spleen|thymus|thoracic duct',n):return 'Lymphatic System'
 if re.search('eyeball|lens|cornea|sclera|retina|auricle|tympanic',n) and not re.search('artery|vein|nerve',n):return 'Sensory Organs'
 if n=='skin':return 'Integumentary System'
 return None

def read_entries():
 f=open(root/'bodyparts.zip','rb')
 while True:
  h=f.read(30)
  if len(h)<30:break
  v=struct.unpack('<IHHHHHIIIHH',h)
  if v[0]!=67324752:break
  name=f.read(v[-2]).decode();f.read(v[-1]);d=f.read(v[7])
  if len(d)<v[7]:break
  if name.endswith('.obj'):yield name,zlib.decompress(d,-15).decode()

gltf={'asset':{'version':'2.0','generator':'HUMAN ATLAS BodyParts3D converter'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[{'name':k,'pbrMetallicRoughness':{'baseColorFactor':c,'metallicFactor':0,'roughnessFactor':.72},'doubleSided':True} for k,c in colors.items()],'buffers':[{'byteLength':0}],'bufferViews':[],'accessors':[]}
binary=bytearray(); registry=[]; stats=collections.Counter()
def addarr(a,typ,ct,target):
 while len(binary)%4:binary.append(0)
 start=len(binary);binary.extend(a.tobytes());vi=len(gltf['bufferViews']);gltf['bufferViews'].append({'buffer':0,'byteOffset':start,'byteLength':len(binary)-start,'target':target})
 ai=len(gltf['accessors']); ac={'bufferView':vi,'componentType':ct,'count':len(a),'type':typ}
 if typ=='VEC3':ac.update(min=a.min(0).tolist(),max=a.max(0).tolist())
 gltf['accessors'].append(ac);return ai
for path,s in read_entries():
 fid=path.split('/')[-1][:-4];m=re.search(r'# English name : (.+)',s);n=m.group(1).strip() if m else fid; sys=system(fid,n)
 if not sys:continue
 vs=[];fs=[]
 for line in s.splitlines():
  if line.startswith('v '):vs.append([float(x) for x in line.split()[1:4]])
  elif line.startswith('f '):
   t=[int(x.split('/')[0])-1 for x in line.split()[1:]]
   for i in range(1,len(t)-1):fs.append([t[0],t[i],t[i+1]])
 if not vs or not fs:continue
 p=np.asarray(vs,dtype='<f4'); f=np.asarray(fs,dtype=np.int64)
 # Rotate Z-up source to Y-up without scaling (millimeters).
 p=p[:,[0,2,1]]; p[:,2]*=-1
 cap=1400 if sys=='Skeleton' else 650 if sys=='Muscular System' else 500 if sys in ['Arteries','Veins'] else 1800
 target=min(cap,max(100,int(len(f)*.4)))
 if len(f)>target:
  p,f=fast_simplification.simplify(p,f,target_count=target,agg=5)
 p=np.asarray(p,dtype='<f4'); norm=np.zeros_like(p)
 face=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
 for i in range(3):np.add.at(norm,f[:,i],face)
 norm/=np.maximum(np.linalg.norm(norm,axis=1)[:,None],1e-10)
 pos=addarr(p,'VEC3',5126,34962);normal=addarr(norm,'VEC3',5126,34962);ind=addarr(f.astype('<u4').flatten(),'SCALAR',5125,34963)
 idx=len(gltf['nodes']);gltf['nodes'].append({'name':fid,'mesh':idx});gltf['scenes'][0]['nodes'].append(idx);gltf['meshes'].append({'name':fid,'primitives':[{'attributes':{'POSITION':pos,'NORMAL':normal},'indices':ind,'material':list(colors).index(sys)}]})
 fma=re.search(r'# Concept ID : (.+)',s); c=(p.min(0)+p.max(0))/2
 registry.append({'id':fid,'name':n[0].upper()+n[1:],'system':sys,'fmaId':fma.group(1).strip() if fma else None,'center':c.tolist(),'bounds':[p.min(0).tolist(),p.max(0).tolist()],'meshRef':fid,'source':'BodyParts3D 4.0','triangles':len(f)})
 stats[sys]+=1
while len(binary)%4:binary.append(0)
gltf['buffers'][0]['byteLength']=len(binary);j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
out=struct.pack('<III',0x46546c67,2,28+len(j)+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
(root/'anatomy.glb').write_bytes(out);(root/'registry.json').write_text(json.dumps(registry,separators=(',',':')))
print('Structures:',len(registry),'bytes:',len(out),'triangles:',sum(r['triangles'] for r in registry),dict(stats));print('BOUNDS',np.min([r['bounds'][0] for r in registry],0),np.max([r['bounds'][1] for r in registry],0))
