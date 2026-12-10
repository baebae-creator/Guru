import cv2, numpy as np, os, json, math
from PIL import Image

SRC = {
 "simons":"raw/simons_crop.jpg", "robertson":"raw/robertson_src.jpg", "soros":"raw/soros_src.jpg",
 "druckenmiller":"raw/druckenmiller_src.jpg", "cohen":"raw/cohen_fb.jpg", "tudor":"raw/tudor_src.jpg",
 "tepper":"raw/tepper_src.jpg", "loeb":"raw/loeb_src.jpg", "buffett":"raw/buffett_src.jpg",
 "griffin":"raw/griffin_src.jpg", "klarman":"raw/klarman_fb.jpg", "ackman":"raw/ackman_src.jpg",
 "dalio":"raw/dalio_fb.jpg", "icahn":"raw/icahn_fb.jpg", "laffont":"raw/laffont_src.jpg",
 "englander":"raw/englander_src.jpg", "coleman":"raw/coleman_fb.jpg", "mandel":"raw/mandel_src.jpg",
 "halvorsen":"raw/halvorsen_src.png", "lilu":"raw/lilu.jpg", "hohn":"raw/hohn_src.jpg",
}
# per-guru fine tuning: mult (relative to interpupillary distance), dx/dy in units of crop side
TUNE = {
 "simons": {"box": (0,105,1280,1385)},
 "mandel": {"mult":5.2, "dx":0.0, "dy":0.10},
 "coleman":{"mult":5.2, "dx":0.05, "dy":0.02},
 "druckenmiller":{"mult":5.2,"dx":0.0,"dy":0.04},
 "soros": {"mult":5.2, "dx":0.0, "dy":0.03},
 "klarman":{"mult":4.6,"dx":0.0,"dy":0.02},
 "tepper": {"mult":5.0,"dx":0.0,"dy":0.04},
 "loeb": {"mult":3.6,"dx":0.02,"dy":0.03},
}
OUT = "../../app/assets/gurus"
os.makedirs(OUT, exist_ok=True)
det = cv2.FaceDetectorYN.create("yunet.onnx", "", (320,320), 0.55, 0.3, 5000)
rep={}
for gid,path in SRC.items():
    im=Image.open(path).convert("RGB"); W,H=im.size
    arr=np.array(im)[:,:,::-1].copy()
    sc=max(1.0, 700/max(W,H))
    if sc!=1.0: arr=cv2.resize(arr,None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC)
    det.setInputSize((arr.shape[1],arr.shape[0]))
    _,faces=det.detect(arr)
    t=TUNE.get(gid,{})
    if "box" in t:
        crop=im.crop(t["box"]).resize((256,256), Image.LANCZOS)
        crop.save(f"{OUT}/{gid}.jpg", quality=84, optimize=True, progressive=True)
        print(f"{gid:14s} manual {t['box']} {round(os.path.getsize(f'{OUT}/{gid}.jpg')/1024,1)}KB")
        rep[gid]={"src":path,"box":t["box"],"srcwh":[W,H]}
        continue
    if faces is not None and len(faces)>0:
        f=max(faces, key=lambda f: f[2]*f[3])
        rex,rey=f[4]/sc,f[5]/sc; lex,ley=f[6]/sc,f[7]/sc
        ipd=math.hypot(rex-lex, rey-ley)
        ex=(rex+lex)/2; ey=(rey+ley)/2
        side=ipd*t.get("mult",5.2)
        cx=ex+t.get("dx",0.0)*side
        cy=ey+0.06*side + t.get("dy",0.0)*side
    else:
        side=min(W,H)*0.7; cx=W/2; cy=H*0.36
    half=side/2
    left,top=cx-half, cy-half
    if left<0: left=0
    if top<0: top=0
    if left+side>W: left=W-side
    if top+side>H: top=H-side
    left=max(0,left); top=max(0,top)
    side=min(side,W-left,H-top)
    box=(int(round(left)),int(round(top)),int(round(left+side)),int(round(top+side)))
    crop=im.crop(box).resize((256,256), Image.LANCZOS)
    out=f"{OUT}/{gid}.jpg"
    crop.save(out, quality=84, optimize=True, progressive=True)
    kb=round(os.path.getsize(out)/1024,1)
    rep[gid]={"src":path,"box":box,"srcwh":[W,H],"kb":kb}
    print(f"{gid:14s} {box} of {(W,H)} {kb}KB")
json.dump(rep, open("crop_final.json","w"), indent=1)
