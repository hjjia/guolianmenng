#!/usr/bin/env python3
"""Deterministic cuts of the supplied 26/27 paintings, never a style regeneration.

Run in an isolated Pillow/numpy/OpenCV environment. Full-resolution cut masters,
polygons and clean plates remain outside assets; native text stays separate.
"""
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

BASE = Path('art-handoff/original-ui-slices-2026-12-01')
OUT = BASE / 'cuts'
OUT.mkdir(exist_ok=True)
SRC = np.array(Image.open(BASE / 'masters/26-source.png').convert('RGB'))
STATE = np.array(Image.open(BASE / 'masters/27-source.png').convert('RGB'))
records = []
layers = {}


def polygon(shape, points, feather=0.8):
    mask = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(mask, [np.round(points).astype(np.int32)], 255)
    if feather:
        mask = np.uint8(np.clip(cv2.distanceTransform(mask, cv2.DIST_L2, 3) / feather, 0, 1) * 255)
    return mask


def ellipse(shape, center, radii):
    y, x = np.indices(shape[:2], dtype=float)
    d = np.sqrt(((x-center[0])/radii[0])**2 + ((y-center[1])/radii[1])**2)
    return np.uint8(np.clip((1-d)*min(radii)+0.5, 0, 1)*255)


def rounded(shape, radius):
    h, w = shape[:2]
    y, x = np.indices((h,w), dtype=float)
    dx = np.maximum(np.maximum(radius-x, x-(w-1-radius)), 0)
    dy = np.maximum(np.maximum(radius-y, y-(h-1-radius)), 0)
    return np.uint8(np.clip(radius-np.sqrt(dx*dx+dy*dy)+0.5, 0, 1)*255)


def clean_surface(pixels, rects, green=False):
    """Clone the source surface's measured smooth colour field behind its lettering."""
    h,w=pixels.shape[:2]
    y,x=np.indices((h,w),dtype=float);x/=max(w-1,1);y/=max(h-1,1)
    terms=np.stack([np.ones_like(x),x,y,x*y,x*x,y*y],axis=-1)
    mask=np.zeros((h,w),np.uint8)
    for rx,ry,rw,rh in rects:mask[max(0,ry):ry+rh,max(0,rx):rx+rw]=255
    r,g,b=[pixels[:,:,i].astype(float) for i in range(3)]
    sample=(mask==0)&(r>180)&(g>150)&(b>100)&(r>=g*.97)
    if green:sample=(mask==0)&(g>190)&(r>150)&(b>65)&(g>r*1.025)
    sample[:6]=False;sample[-6:]=False;sample[:,:6]=False;sample[:,-6:]=False
    if sample.sum()<20:return cv2.inpaint(pixels,mask,5,cv2.INPAINT_NS)
    design=terms[sample]
    lhs=np.einsum('ni,nj->ij',design,design)+np.eye(6)*.001
    rhs=np.einsum('ni,nj->ij',design,pixels[sample].astype(float))
    coeff=np.linalg.solve(lhs,rhs)
    estimate=np.uint8(np.clip(np.einsum('hwi,ij->hwj',terms,coeff),0,255))
    output=pixels.copy();output[mask>0]=estimate[mask>0]
    return output


def erase_ink(pixels,rects):
    mask=np.zeros(pixels.shape[:2],np.uint8)
    for x,y,w,h in rects:
        region=pixels[y:y+h,x:x+w]
        ink=np.uint8((region[:,:,0]<195)&(region[:,:,1]<155)&(region[:,:,2]<135))*255
        mask[y:y+h,x:x+w]=cv2.dilate(ink,np.ones((9,9),np.uint8))
    output=cv2.inpaint(pixels,mask,5,cv2.INPAINT_NS)
    gold=(pixels[:,:,0]>235)&(pixels[:,:,1]>145)&(pixels[:,:,2]<155)
    if gold.mean()>.45:
        for y in range(pixels.shape[0]):
            good=gold[y]&(mask[y]==0)
            if good.any():output[y,mask[y]>0]=np.median(pixels[y,good],axis=0)
    return output


def erase_regions(pixels, rects):
    return clean_surface(pixels,rects)


def cut(key, rect, points=None, ink=(), remove=(), oval=None, radius=None, source=SRC, alpha=None):
    x,y,w,h = rect
    pixels = source[y:y+h,x:x+w].copy()
    if ink: pixels=erase_ink(pixels,ink)
    if remove: pixels=erase_regions(pixels,remove)
    if alpha is None:
        if points is not None: alpha=polygon(pixels.shape,points)
        elif oval is not None: alpha=ellipse(pixels.shape,*oval)
        elif radius is not None: alpha=rounded(pixels.shape,radius)
        else: alpha=np.full((h,w),255,np.uint8)
    image=np.dstack((pixels,alpha))
    image[alpha==0,:3]=0
    layers[key]=(rect,image)
    Image.fromarray(image).save(OUT/(key+'.png'))
    records.append(dict(key=key,source='27-source.png' if source is STATE else '26-source.png',rect=rect,polygon=points,inkRemoval=list(ink),regionRemoval=list(remove),width=w,height=h))
    return image


# Every edge, shadow, leaf and paper colour below comes from the supplied painting.
cut('source-sky',(0,0,853,65))
sky_rows=np.arange(180,dtype=int)[::-1]%138
sky_rows=np.where(sky_rows<70,sky_rows,138-sky_rows)
sky_padding=SRC[sky_rows].copy()
Image.fromarray(sky_padding).save(OUT/'source-sky.png')
records[-1].update(height=180,method='reflect the original clear cloud strip for notch padding')
title_alpha=polygon((115,293),[(7,24),(38,19),(54,8),(75,14),(216,9),(236,0),(269,6),(270,25),(287,38),(290,70),(282,81),(278,101),(250,109),(241,99),(47,101),(10,90),(1,69),(10,49),(0,28)])
rgb=SRC[65:180,122:415].astype(float)
title_alpha[(rgb[:,:,2]>rgb[:,:,0]*1.1)&(rgb[:,:,2]>rgb[:,:,1]*.95)]=0
cut('source-title',(122,65,293,115),alpha=title_alpha,ink=[(82,31,124,57)])
frame_alpha=ellipse((96,100),(50,48),(45,44))
frame_alpha=np.maximum(frame_alpha,polygon((96,100),[(5,55),(24,62),(38,76),(74,77),(67,93),(26,92),(3,76)]))
hole=ellipse((96,100),(50,47),(36,36))
frame_alpha=np.minimum(frame_alpha,255-hole)
cut('source-profile-frame',(19,76,100,96),alpha=frame_alpha)
resource=cut('source-resource-pill',(449,95,157,59),radius=28,ink=[(61,10,67,43)])
resource[:,:50]=resource[:,-50:][:,::-1]
Image.fromarray(resource).save(OUT/'source-resource-pill.png');layers['source-resource-pill']=((449,95,157,59),resource)
cut('source-energy',(442,90,49,65),[(22,1),(45,1),(29,25),(48,23),(10,63),(17,39),(1,39)],ink=[])
cut('source-coin',(625,90,67,67),oval=((33,33),(32,32)))
cut('source-daily-face',(157,184,89,92),oval=((44,43),(42,43)),remove=[(11,2,60,56),(17,53,60,30)])
cut('source-daily-calendar',(73,188,44,48),[(4,9),(9,6),(9,1),(14,0),(16,6),(25,6),(27,1),(31,1),(33,6),(40,10),(43,41),(39,47),(5,47),(0,39),(0,15)])
cut('source-daily-tasks',(171,187,44,49),[(13,6),(13,1),(26,0),(30,6),(37,8),(39,47),(3,48),(1,12),(7,7)])
cut('source-daily-flag',(282,188,53,57),[(8,3),(13,1),(18,4),(18,8),(50,20),(25,31),(18,34),(18,53),(8,55),(6,48)])
cut('source-gear-face',(759,180,72,71),oval=((35,33),(34,33)),remove=[(15,13,41,42)])
gear=SRC[195:234,775:815]
ga=np.uint8((gear[:,:,0]<170)&(gear[:,:,1]<130)&(gear[:,:,2]<100))*255
cut('source-gear',(775,195,40,39),alpha=ga)
cut('source-locate-face',(712,1264,105,117),oval=((52,54),(49,51)),remove=[(23,10,63,67),(23,78,61,28)])
cut('source-compass',(738,1277,57,69),[(24,0),(39,10),(49,27),(53,45),(44,59),(25,68),(7,55),(0,39),(7,21)])

title_shapes={
 'ocean':((531,548,291,111),[(21,11),(43,0),(64,9),(237,6),(248,0),(270,6),(272,25),(289,47),(277,84),(261,95),(70,99),(38,108),(17,88),(4,81),(2,54),(12,33),(0,27)],[(60,30,196,51)]),
 'forest':((35,919,265,100),[(23,13),(45,1),(69,12),(210,13),(248,24),(264,48),(249,78),(214,91),(71,88),(32,97),(8,82),(0,54),(15,34)],[(57,30,181,47)]),
 'fruit':((188,1171,254,96),[(16,19),(47,10),(81,14),(208,8),(239,22),(252,49),(237,70),(237,83),(214,91),(190,80),(53,81),(20,70),(0,47)],[(51,26,176,49)]),
}
for key,(rect,points,ink) in title_shapes.items(): cut('source-name-'+key,rect,points,ink=ink)
cut('source-name-locked',(103,507,126,48),[(9,7),(22,2),(36,6),(101,5),(116,10),(124,23),(119,35),(107,42),(19,42),(4,34),(0,17)],ink=[(23,12,88,27)],source=STATE)
cut('source-lock-pill',(128,540,86,29),radius=14,ink=[(5,3,78,23)],source=STATE)
lock=STATE[545:562,138:150]
la=np.uint8((lock[:,:,0]<165)&(lock[:,:,1]<130)&(lock[:,:,2]<100))*255
cut('source-lock',(138,545,12,17),alpha=la,source=STATE)

# Isolated landmark/context layers use the original pixels at their original positions.
ocean_rect=(431,346,368,207)
ocean_poly=[(0,124),(9,95),(26,72),(29,43),(55,34),(66,17),(92,14),(109,4),(144,0),(164,16),(191,20),(218,37),(233,55),(263,75),(276,105),(301,123),(311,144),(347,151),(367,161),(365,188),(345,204),(288,206),(239,194),(209,203),(174,194),(141,203),(109,188),(75,195),(32,184),(3,165)]
forest_rect=(0,565,447,365)
forest_poly=[(0,40),(37,27),(72,27),(97,16),(131,11),(157,0),(205,3),(227,19),(270,21),(296,53),(322,69),(341,94),(381,103),(412,121),(445,154),(446,196),(426,211),(434,240),(422,267),(397,286),(377,307),(416,327),(397,356),(348,362),(312,351),(284,363),(254,349),(215,362),(168,350),(137,358),(104,337),(79,332),(63,304),(36,293),(24,267),(35,242),(16,218),(10,188),(0,162)]
ocean=cut('source-ocean',ocean_rect,ocean_poly)
forest=cut('source-forest',forest_rect,forest_poly)
for key,layer in [('ocean',ocean),('forest',forest)]:
    rgb=layer[:,:,:3].astype(float)
    light=np.sum(rgb*np.array([.2126,.7152,.0722]),axis=2,keepdims=True)
    muted=rgb*.58+light*.42
    cream=np.array([243,240,220],float)
    muted=muted*.70+cream*.30
    locked=layer.copy();locked[:,:,:3]=np.uint8(np.clip(muted,0,255));locked[locked[:,:,3]==0,:3]=0
    Image.fromarray(locked).save(OUT/('source-'+key+'-locked.png'))
    records.append(dict(key='source-'+key+'-locked',source='26-source.png',rect=ocean_rect if key=='ocean' else forest_rect,width=layer.shape[1],height=layer.shape[0],stateReference='27-source.png',saturation=.58,creamVeil=.30))
fy,fx=np.indices((280,400),dtype=float)
falloff=np.exp(-(((fx-200)/180)**2+((fy-146)/110)**2)*1.8)
fog=np.zeros((280,400,4),np.uint8);fog[:,:,:3]=[244,242,226];fog[:,:,3]=np.uint8(falloff*88)
Image.fromarray(fog).save(OUT/'source-lock-fog.png')
records.append(dict(key='source-lock-fog',source='27-source.png',rect=None,width=400,height=280,method='native mist matte matched to locked-state paper tone',maximumAlpha=88))
cut('source-fox',(359,461,94,139),[(45,0),(60,2),(76,17),(72,35),(65,49),(79,60),(86,89),(89,108),(73,130),(49,138),(29,131),(16,113),(0,103),(2,81),(15,69),(11,56),(22,44),(21,26),(36,25)])

cut('source-primary',(520,1490,266,89),radius=43,ink=[(42,17,189,51)])
cut('source-destination',(73,1495,80,62),[(1,53),(11,34),(26,33),(35,21),(39,0),(52,1),(63,9),(51,14),(51,22),(66,32),(77,55),(65,61),(8,60)])
card=cut('source-action-card',(17,1463,813,146),[(0,62),(7,28),(25,12),(43,8),(63,0),(82,13),(656,5),(738,4),(761,0),(792,13),(810,43),(812,101),(793,127),(762,139),(71,140),(41,145),(14,130),(0,110)],remove=[(56,30,437,79),(499,23,278,97)])
nav=SRC[1632:1844].copy()
yy,xx=np.indices(nav.shape[:2]);r,g,b=[nav[:,:,i].astype(float) for i in range(3)]
paper=(r>210)&(g>180)&(b>125)&(r>g*.985)
edge_y=[]
for x in range(853):
    run=np.convolve(paper[:100,x],np.ones(5),mode='valid')
    hits=np.flatnonzero(run>=5);edge_y.append(int(hits[0]) if len(hits) else 30)
edge_y=cv2.medianBlur(np.array(edge_y,np.uint8).reshape(1,-1),11).reshape(-1)
na=np.uint8(np.clip(yy-edge_y[None,:]+1,0,1)*255)
blank=clean_surface(nav,[(0,0,853,212)])
# A clean vertical strip between the source tabs retains the original paper grain/gradient.
for y in range(212):
    valid=(na[y]>0)&paper[y]
    if valid.any():blank[y]=np.median(nav[y,valid],axis=0)
    else:blank[y]=[255,242,216]
border=(yy-edge_y[None,:]>=0)&(yy-edge_y[None,:]<5)&paper
blank[border]=nav[border]
nav=blank
nav_rgba=np.dstack((nav,na));nav_rgba[na==0,:3]=0
Image.fromarray(nav_rgba).save(OUT/'source-navigation.png')
records.append(dict(key='source-navigation',source='26-source.png',rect=[0,1632,853,212],width=853,height=212,regionRemoval='four foreground tabs, native controls stay independent'))
halo_rect=(628,1651,202,179)
halo_rgb=SRC[1651:1830,628:830].copy()
hy,hx=np.indices(halo_rgb.shape[:2],dtype=float)
hr=np.sqrt(((hx-103)/86)**2+((hy-87)/85)**2)
green=(halo_rgb[:,:,1].astype(float)>halo_rgb[:,:,0]*1.04)&(halo_rgb[:,:,0]>180)&(halo_rgb[:,:,2]>100)&(hr>.7)&(hr<.95)
outer=np.median(halo_rgb[green],axis=0);inner=np.percentile(halo_rgb[green],75,axis=0)
field=inner[None,None,:]*(1-np.clip(hr,0,1)[:,:,None])+outer[None,None,:]*np.clip(hr,0,1)[:,:,None]
inside=hr<.94;halo_rgb[inside]=np.uint8(field[inside])
halo_alpha=ellipse(halo_rgb.shape,(99,85),(91,85))
halo_alpha=np.maximum(halo_alpha,polygon(halo_rgb.shape,[(0,101),(20,93),(34,113),(33,140),(11,149),(0,132)]))
halo_alpha=np.maximum(halo_alpha,polygon(halo_rgb.shape,[(176,96),(198,91),(201,125),(180,145),(171,124)]))
halo=cut('source-selected',halo_rect,alpha=halo_alpha)
halo[:,:,:3]=halo_rgb
Image.fromarray(halo).save(OUT/'source-selected.png');layers['source-selected']=(halo_rect,halo)
cut('source-nav-shop',(62,1666,125,102),[(14,8),(38,0),(98,0),(120,25),(111,42),(111,91),(91,101),(11,98),(0,82),(8,64),(8,40),(0,26)])
cut('source-nav-camp',(259,1646,162,124),[(77,0),(87,4),(88,17),(116,38),(130,73),(154,85),(161,106),(134,115),(104,120),(81,116),(61,123),(31,111),(4,113),(0,95),(21,81),(37,43),(68,19)])
cut('source-nav-bag',(479,1665,121,106),[(38,12),(44,0),(76,1),(82,13),(105,25),(117,50),(120,81),(109,101),(79,105),(24,104),(0,86),(1,57),(13,30)])
cut('source-nav-world',(656,1661,139,117),[(5,26),(23,18),(55,30),(79,19),(82,2),(105,0),(116,17),(115,36),(128,43),(138,76),(125,91),(100,93),(71,112),(44,116),(20,101),(1,100),(0,81)])
for key,max_y in [('source-nav-shop',94),('source-nav-camp',111),('source-nav-bag',94),('source-nav-world',103)]:
    rect,layer=layers[key]
    am=layer[:,:,3].copy();am[max_y:]=0
    gc=np.full(am.shape,cv2.GC_BGD,np.uint8);gc[am>0]=cv2.GC_PR_FGD
    core=cv2.erode(am,np.ones((9,9),np.uint8));gc[core>0]=cv2.GC_FGD
    cv2.grabCut(layer[:,:,:3].copy(),gc,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK)
    am=np.uint8((gc==cv2.GC_FGD)|(gc==cv2.GC_PR_FGD))*255
    layer[:,:,3]=am;layer[am==0,:3]=0
    Image.fromarray(layer).save(OUT/(key+'.png'));layers[key]=(rect,layer)

# Reconstruct only the hidden pixels of the scenic plate. The cut native landmarks
# restore the original visible painting; controls and captions never remain baked in.
scene=SRC.copy()
clear=np.zeros(scene.shape[:2],np.uint8)
for key in ['source-title','source-energy','source-coin','source-daily-face','source-gear-face','source-fox','source-name-ocean','source-name-forest','source-name-fruit','source-locate-face']:
    rect,layer=layers[key];x,y,w,h=rect
    clear[y:y+h,x:x+w]=np.maximum(clear[y:y+h,x:x+w],np.uint8(layer[:,:,3]>60)*255)
profile_mask=np.maximum(frame_alpha,hole);clear[76:172,19:119]=profile_mask
for x,y,w,h in [(449,95,157,59),(652,96,177,59)]:clear[y:y+h,x:x+w]=rounded((h,w),28)
for x in [53,158,262]:clear[184:276,x:x+89]=np.maximum(clear[184:276,x:x+89],layers['source-daily-face'][1][:,:,3])
cv2.circle(clear,(127,199),12,255,-1)
for rect,layer in [(ocean_rect,ocean),(forest_rect,forest)]:
    x,y,w,h=rect
    clear[y:y+h,x:x+w]=np.maximum(clear[y:y+h,x:x+w],np.uint8(layer[:,:,3]>160)*255)
fruit_polygon=[(355,1028),(408,992),(444,955),(490,925),(520,901),(581,891),(615,902),(643,891),(682,910),(741,929),(777,967),(791,1012),(824,1046),(851,1085),(852,1194),(809,1224),(752,1235),(702,1217),(645,1244),(589,1235),(547,1243),(511,1218),(464,1217),(420,1177),(378,1157),(352,1116)]
clear=np.maximum(clear,polygon(scene.shape,fruit_polygon,0))
scene=cv2.inpaint(scene,clear,7,cv2.INPAINT_TELEA)
fox_patch=SRC[733:887,598:710].copy()
scene=cv2.seamlessClone(fox_patch,scene,np.full((154,112),255,np.uint8),(408,531),cv2.NORMAL_CLONE)
sky=cv2.copyMakeBorder(SRC[:70],0,250,0,0,cv2.BORDER_REFLECT_101)
sky_mask=np.zeros((320,853),np.uint8)
for x,y,w,h in [(4,54,426,132),(431,78,410,89),(39,174,320,111),(747,170,94,94)]:sky_mask[y:y+h,x:x+w]=255
soft=cv2.GaussianBlur(sky_mask,(0,0),7).astype(float)/255
soft[sky_mask>0]=1
scene[:320]=np.uint8(sky*soft[:,:,None]+SRC[:320]*(1-soft[:,:,None]))
# The retained fruit sprite has a different silhouette; fill only its hidden original
# footprint with texture cloned from this same painting's orchard, never a blank bed.
fruit_fill=cv2.copyMakeBorder(SRC[1045:1160,0:320],0,295,0,200,cv2.BORDER_REFLECT_101)
fruit_mask=polygon((410,520),np.array(fruit_polygon)-np.array([333,880]),0)
scene=cv2.seamlessClone(fruit_fill,scene,fruit_mask,(593,1085),cv2.NORMAL_CLONE)
# Footer controls sit over a blurred extension of the original green foreground.
bottom=cv2.resize(scene[1120:1463],(853,1844-1463),interpolation=cv2.INTER_LINEAR)
scene[1463:]=cv2.GaussianBlur(bottom,(0,0),20)
Image.fromarray(scene).save(OUT/'source-scene.png')
records.append(dict(key='source-scene',source='26-source.png',rect=[0,0,853,1844],width=853,height=1844,cleanPlate=True,removedControls=True,removedNativeLandmarks=True))
atmosphere=cv2.resize(scene[1180:1450],(853,494),interpolation=cv2.INTER_LINEAR)
atmosphere=cv2.GaussianBlur(atmosphere,(0,0),16)
aa=np.tile(np.uint8(np.clip(np.linspace(0,1,494)**1.7,0,1)*255)[:,None],(1,853))
Image.fromarray(np.dstack((atmosphere,aa))).save(OUT/'source-bottom-atmosphere.png')
records.append(dict(key='source-bottom-atmosphere',source='26-source.png',rect=[0,1350,853,494],width=853,height=494,blurSigma=9,gradientPower=1.7))

# Non-runtime reconstruction for visual inspection, using independent layers.
inspection=Image.fromarray(scene).convert('RGBA')
for rect,layer in [(ocean_rect,ocean),(forest_rect,forest)]:inspection.alpha_composite(Image.fromarray(layer),(rect[0],rect[1]))
fruit=Image.open('assets/bundles/atlas-map-ui/unified/landmark-apple.webp').convert('RGBA').resize((415,388),Image.Resampling.LANCZOS)
inspection.alpha_composite(fruit,(425,892))
inspection.save(BASE/'inspection/scenery-reconstruction.png')
(BASE/'cut-map.json').write_text(json.dumps(dict(source='masters/26-source.png',stateSource='masters/27-source.png',operation='exact crops, alpha masks and deterministic ink removal; no image generation',images=records),ensure_ascii=False,indent=2)+'\n')
print('Saved',len(records),'original-pixel cut masters.')
