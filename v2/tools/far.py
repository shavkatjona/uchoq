import sat,json,urllib.request,re,numpy as np
from concurrent.futures import ThreadPoolExecutor
from rasterio.enums import Resampling
from rasterio.warp import transform_bounds
def prefixes(t):
    out=[]
    for m in (4,5):
        u=sat.B+f"?list-type=2&prefix=sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/2026/{m}/&delimiter=/"
        out+=re.findall(r"<Prefix>[^<]*/(S2[^/<]*)/</Prefix>",urllib.request.urlopen(u).read().decode())
    def meta(s):
        d=s.split('_')[2]
        try:
            j=json.load(urllib.request.urlopen(f"{sat.B}sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/2026/{int(d[4:6])}/{s}/{s}.json"))["properties"]
            return (j.get("eo:cloud_cover",99)+ .05*j.get("s2:nodata_pixel_percentage",0)+ (0 if d=="20260411" else 1.5)+(.0 if d[4:6]=="04" else 3),s)
        except Exception: return (999,s)
    with ThreadPoolExecutor(12) as e: r=sorted(e.map(meta,out))
    return r[:4]
T=[a+b for a in ("41SN","41SP","41SQ") for b in "BCDE"]+[a+b for a in ("42ST","42SU") for b in "GHJK"]
with ThreadPoolExecutor(5) as e: R=dict(zip(T,e.map(prefixes,T)))
for t in T: print(t,R[t][:2])
S=[s for c,s in sorted(sum(R.values(),[])) if c<12]
S=["S2C_41SQD_20260411_0_L2A","S2C_41SQC_20260411_0_L2A"]+S
def fill(b):
    out=np.zeros((2048,2048),np.uint16)
    for s in S:
        if (out==0).mean()<.0005: break
        try:a=sat.get(s,b,110000,2048,Resampling.average)
        except Exception as e: continue
        out=np.where(out==0,a,out)
    return out
with ThreadPoolExecutor(4) as e: a=np.stack(list(e.map(fill,["B04","B03","B02","B08"])))
np.save("geo/f.npy",a);print((a[0]==0).mean())
