import rasterio,numpy as np,sys,urllib.request,re
from rasterio.vrt import WarpedVRT
from rasterio.transform import from_bounds
from rasterio.enums import Resampling
from concurrent.futures import ThreadPoolExecutor
import os
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_MULTIPLEX="YES")
CRS="+proj=tmerc +lat_0=38.8333 +lon_0=65.9217 +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m"
B="https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
def get(scene,band,R,n,rs):
    t,d=scene.split('_')[1],scene.split('_')[2]
    u=f"{B}sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{d[:4]}/{int(d[4:6])}/{scene}/{band}.tif"
    with rasterio.open(u) as s, WarpedVRT(s,crs=CRS,transform=from_bounds(-R,-R,R,R,n,n),width=n,height=n,resampling=rs,src_nodata=0,nodata=0) as v:
        return v.read(1)
def mosaic(scenes,R,n,rs):
    def one(b):
        out=np.zeros((n,n),np.uint16)
        for s in scenes:
            try: a=get(s,b,R,n,rs)
            except Exception as e: print(s,b,e);continue
            out=np.where(out==0,a,out)
        return out
    with ThreadPoolExecutor(4) as ex: return np.stack(list(ex.map(one,["B04","B03","B02","B08"])))
if __name__=="__main__":
    Q=["S2C_41SQD_20260411_0_L2A","S2C_41SQC_20260411_0_L2A"]
    jobs={"n":(Q,5120,1024,Resampling.cubic),"m":(Q,25600,2048,Resampling.average)}
    k=sys.argv[1]; a=mosaic(*jobs[k]); np.save(f"geo/{k}.npy",a); print(k,a.shape,(a[0]==0).mean(),[np.percentile(x[x>0],[2,50,98]) for x in a])
