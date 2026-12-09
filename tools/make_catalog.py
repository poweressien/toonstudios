import json, struct, os, subprocess, glob
K='kit'
RB='Microsoft Rocketbox (MIT)'
AV=[
 ('business_female_01','Business woman','female','Black woman, short hair, black trouser suit and lilac blouse','Professions/Business_Female_01'),
 ('business_male_01','Business man 1','male','White man, brown hair, black suit, red tie','Professions/Business_Male_01'),
 ('business_male_03','Business man 2','male','White man, short hair, dark suit, green tie','Professions/Business_Male_03'),
 ('chef_female_01','Chef','female','Woman chef in white jacket, apron and cap','Professions/Chef_Female_01'),
 ('construction_male_03','Builder','male','Black man in blue coverall, hard hat and tool belt','Professions/Construction_Male_03'),
 ('female_adult_01','Woman, pink blouse','female','White woman, blonde ponytail, pink blouse, jeans','Adults/Female_Adult_01'),
 ('female_adult_09','Woman, cardigan','female','White woman, brown hair, brown cardigan, black trousers','Adults/Female_Adult_09'),
 ('female_adult_11','Woman, dress','female','White woman, long brown hair, brown dress and boots','Adults/Female_Adult_11'),
 ('female_adult_15','Woman, navy blouse','female','White woman, long auburn hair, navy blouse, black skirt, boots','Adults/Female_Adult_15'),
 ('female_party_02','Woman, party','female','Mixed-heritage woman, curly hair, patterned top, black mini skirt, sandals','Adults/Female_Party_02'),
 ('male_adult_01','Man, striped polo','male','White man, striped polo shirt, khaki shorts','Adults/Male_Adult_01'),
 ('male_adult_04','Man, afro','male','Black man, afro hair, black jacket, dark trousers','Adults/Male_Adult_04'),
 ('male_adult_06','Man, red top','male','White man, red henley shirt, dark jeans','Adults/Male_Adult_06'),
 ('male_adult_12','Man, denim jacket','male','Black man, denim jacket over white tee, jeans','Adults/Male_Adult_12'),
 ('male_adult_18','Man, hoodie','male','Black man, grey hoodie, black trousers','Adults/Male_Adult_18'),
 ('male_child_02','Boy','boy','Black boy, orange number-38 t-shirt, shorts','Children/Male_Child_02'),
 ('medical_female_01','Nurse','female','Woman nurse in light scrubs','Professions/Medical_Female_01'),
 ('medical_male_01','Doctor','male','White man, doctor in white coat','Professions/Medical_Male_01'),
 ('pilot_female_02','Officer woman','female','Black woman in white-shirt officer uniform with cap','Professions/Pilot_Female_02'),
 ('police_male_01','Police officer','male','Man in blue police uniform and cap','Professions/Police_Male_01'),
 ('business_female_02','Business woman 2','female','White woman, short blonde bob, dark red blazer over grey top, black trousers','Professions/Business_Female_02'),
 ('business_male_05','Business man 3','male','Brown-skinned man, short hair, black suit, purple shirt and tie','Professions/Business_Male_05'),
 ('delivery_male_01','Delivery man','male','White man, black beanie, beard, red plaid shirt, jeans','Professions/Delivery_Male_01'),
 ('female_adult_05','Woman, pink blazer','female','White woman, dark bob, pink blazer, jeans','Adults/Female_Adult_05'),
 ('female_adult_06','Woman, white headscarf','female','Woman in white headscarf and long olive dress','Adults/Female_Adult_06'),
 ('female_adult_10','Woman, black abaya','female','Woman fully covered in black abaya (face visible only slightly)','Adults/Female_Adult_10'),
 ('female_adult_12','Woman, black hoodie','female','Woman, short dark hair, black zip hoodie, jeans','Adults/Female_Adult_12'),
 ('female_adult_14','Woman, beige cardigan','female','Woman, brown bob, beige wrap cardigan, jeans','Adults/Female_Adult_14'),
 ('female_child_01','Girl, magenta tee','girl','White girl, blonde hair, magenta t-shirt, jeans','Children/Female_Child_01'),
 ('female_child_02','Girl, headscarf','girl','Girl in maroon headscarf and green dress','Children/Female_Child_02'),
 ('female_party_01','Woman, tank top','female','White woman, blonde curls, grey tank top, denim shorts','Adults/Female_Party_01'),
 ('gardener_male_01','Gardener','male','White man, dark work jacket, gloves, trousers','Professions/Gardener_Male_01'),
 ('male_adult_05','Older man, vest','male','Older white man, grey beard, tan vest over green sweater','Adults/Male_Adult_05'),
 ('male_adult_09','Man, black tee','male','White man, short hair, black t-shirt, jeans','Adults/Male_Adult_09'),
 ('male_adult_14','Man, grey shirt','male','Balding white man, grey shirt, khaki trousers, belt','Adults/Male_Adult_14'),
 ('male_adult_17','Man, blue hoodie','male','Brown-skinned man, black cap, blue-and-white hoodie, jeans','Adults/Male_Adult_17'),
 ('male_adult_19','Man, red keffiyeh','male','Arab-style outfit: red-and-white keffiyeh headdress, white thobe','Adults/Male_Adult_19'),
 ('male_adult_21','Man, white thobe','male','Arab-style outfit: white thobe and ghutra','Adults/Male_Adult_21'),
 ('male_child_01','Boy, blue sweater','boy','White boy, short hair, blue sweater with print, jeans','Children/Male_Child_01'),
 ('medical_female_02','Doctor, woman','female','Woman doctor, white coat, stethoscope, light blue shirt','Professions/Medical_Female_02'),
 ('police_female_01','Tactical police','female','Police tactical gear: black helmet, balaclava and vest marked POLICE (face hidden)','Professions/Police_Female_01'),
 ('security_male_01','Security guard','male','Older man, grey hair, grey uniform shirt, black tie, peaked cap','Professions/Security_Male_01'),
 ('sports_female_02','Woman, sports top','female','Woman, short dark hair, grey tank top, black trousers','Professions/Sports_Female_02'),
 ('wood_male_01','Carpenter','male','Tanned man, cap, light-blue denim shirt, jeans','Professions/Wood_Male_01'),
 ('sports_male_03','Footballer','male','Mixed-heritage man, curly hair, black-and-white striped football kit','Professions/Sports_Male_03'),
]
avatars=[]
for id,name,g,app,src in AV:
    f=f'avatars/{id}.glb'; assert os.path.exists(f'{K}/{f}'),f
    avatars.append(dict(hair_alpha=json.load(open('scripts/hair_alpha.json')).get(id,False),wardrobe=os.path.exists(f'{K}/wardrobe/{id}_body_mask.png'),id=id,name=name,gender=g,appearance=app,file=f,anims='f' if g in ('female','girl') else 'm',height_m=1.75 if g in ('male','female') else 1.4,
      rig='Rocketbox Bip01 (80 bones)',face='15 Oculus visemes + 52 ARKit blendshapes',license='MIT',
      source=f'{RB}: Assets/Avatars/{src}',note='Appearance described from the preview render, approximate.'))
def anim_clips(path):
    d=open(path,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); out=[]
    for a in j['animations']:
        mx=max(j['accessors'][s['input']]['max'][0] for s in a['samplers'])
        out.append(dict(name=a['name'],dur=round(mx,2)))
    return sorted(out,key=lambda c:c['name'])
def cat(n):
    for k in ('walk','run'):
        if n.startswith(k): return 'locomotion'
    for k,v in (('idle','idle'),('gestic_talk','talking'),('gestic_listen','listening'),('gestic_laugh','laugh'),('dancing','dance'),('sit','sitting'),('cheer','celebrate'),('clap','celebrate')):
        if n.startswith(k): return v
    return 'gesture/action'
anims={}
for s_,pre in (('m','anim_m'),('f','anim_f')):
    files=sorted(glob.glob(f'{K}/animations/{pre}_*.glb')) or [f'{K}/animations/{pre}.glb']; cl=[]
    for fp in files: cl+=anim_clips(fp)
    seen={}; 
    for c in cl: seen[c['name']]=c
    cl=sorted(seen.values(),key=lambda c:c['name'])
    for c in cl: c['category']=cat(c['name'])
    anims[s_]=dict(file=files[0].replace(K+'/',''),files=[f.replace(K+'/','') for f in files],source=f'{RB}: Assets/Animations (static + xy variants), 15 fps resampled',license='MIT',clips=cl,
      note='Clip names are the same in both sets (a few exist in only one). Use the set that matches avatar.anims. The set is split over several GLB files; ToonStudio loads them together.')
def nice(s): return s.replace('-',' ').replace('_',' ')
props=[]
REAL=json.load(open('scripts/props_real_kinds.json'))
for f in sorted(glob.glob(f'{K}/props/*.glb')):
    b=os.path.basename(f)[:-4]; pre=b.split('-')[0]
    if b in REAL:
        r=REAL[b]; props.append(dict(id=b,name=nice(b),file=f'props/{b}.glb',kind='realistic '+r['kind'],style='realistic',scale=1.75,license='CC0 (generated for this kit)',source='scripts/make_props.py (procedural geometry + procedural textures)',note=r.get('note','Real-world metre scale. Placed with gscale 1 (default for this style).')))
        continue
    kind={'city':'city building/road/trees','race':'vehicle/track','play':'platform/game object'}[pre]
    src={'city':'KenneyNL/Starter-Kit-City-Builder','race':'KenneyNL/Starter-Kit-Racing','play':'KenneyNL/Starter-Kit-3D-Platformer'}[pre]
    props.append(dict(id=b,name=nice(b),file=f'props/{b}.glb',kind=kind,style='stylized',license='CC0 (Kenney)',source='github.com/'+src,note='Stylized low-poly, ~1 unit. Use "gscale" 3-5 for buildings.'))
def dur(f):
    try: return round(float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]).decode().strip()),1)
    except Exception: return None
audio=[]
for f in sorted(glob.glob(f'{K}/audio/sfx/*.ogg')):
    b=os.path.basename(f)[:-4]; pre=b.split('-')[0]
    src={'city':'Starter-Kit-City-Builder','race':'Starter-Kit-Racing','play':'Starter-Kit-3D-Platformer','fps':'Starter-Kit-FPS'}.get(pre)
    if src: audio.append(dict(id=b,name=nice(b),file=f'audio/sfx/{b}.ogg',kind='sfx',dur=dur(f),license='CC0 (Kenney)',source='github.com/KenneyNL/'+src,tag='game-style'))
    else: audio.append(dict(id=b,name=nice(b),file=f'audio/sfx/{b}.ogg',kind='sfx',dur=dur(f),license='CC0 (generated for this kit)',source='scripts/gen_sfx.py (numpy synthesis)',tag='everyday/synthesised',loop=b.endswith('-loop'),note='Synthesised sound, simple but usable as background/foley.'))
MUS={'daybreak':'gentle, hopeful','clowns':'playful','honky-tonk-villain':'comic western','the-forest-awakes':'calm, nature','a-memory-away':'sentimental','thugs':'tense','dark-knight':'dark, heroic','syntheticity':'electronic','from-here':'reflective','faith':'emotional, hopeful','deeper':'dark, atmospheric','crossroads':'tense, dramatic','familiar-roads':'nostalgic, warm','king-of-the-desert':'epic, adventurous','deserve-to-be-loved':'tender, romantic','destiny':'heroic, building','retribution':'intense, action','find-you':'soft, emotional'}
for f in sorted(glob.glob(f'{K}/audio/music/*.ogg')):
    b=os.path.basename(f)[:-4]
    audio.append(dict(id=b,name=nice(b).title(),file=f'audio/music/{b}.ogg',kind='music',dur=dur(f),mood=MUS.get(b,'') + ' (guess from title - preview it)',license='CC BY 4.0',
      credit='Music by Tanner Helland (tannerhelland.com/music) - CC BY 4.0',source='github.com/tannerhelland/free-music',note='Attribution required in your video description.'))
cat_=dict(name='ToonStudio Asset Kit',version='2.0',
  about='Realistic people (GLB, rigged, lip-sync morphs), mocap clips, props, sound effects, music, voice tools. Every asset lists its license.',
  conventions=dict(units='metres (people ~1.75 m); ToonStudio scales x1.75',forward='+Z',up='+Y',skeleton='Rocketbox Bip01; all avatars share bone names so any clip fits any avatar of the same set'),
  avatars=avatars,animations=anims,props=props,audio=audio,
  voices='voices/VOICES.md',licenses=['licenses/LICENSE-Rocketbox-MIT.txt','licenses/LICENSE-Kenney-CC0.txt','licenses/LICENSE-music-CC-BY-4.0.txt'])
json.dump(cat_,open(f'{K}/catalog.json','w'),indent=1)
print(len(avatars),'avatars',{k:len(v['clips']) for k,v in anims.items()},len(props),'props',len(audio),'audio')
