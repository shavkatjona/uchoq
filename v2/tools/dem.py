import urllib.request,io,math,numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
from rasterio.warp import transform
import sat
def dem(R,n,z):
    g=np.linspace(-R,R,n);X,Y=np.meshgrid(g,-g)
    lo,la=transform(sat.CRS,"EPSG:4326",X.ravel(),Y.ravel());lo=np.array(lo);la=np.radians(la)
    px=(lo+180)/360*2**z*256-.5; py=(1-np.arcsinh(np.tan(la))/math.pi)/2*2**z*256-.5
    x0,x1,y0,y1=int(px.min()//256),int(px.max()//256+1),int(py.min()//256),int(py.max()//256+1)
    M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
    def t(a):
        x,y=a;d=urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png").read()
        i=np.asarray(Image.open(io.BytesIO(d)).convert("RGB")).astype(np.float32);M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=i[...,0]*256+i[...,1]+i[...,2]/256-32768
    with ThreadPoolExecutor(12) as e:list(e.map(t,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
    return map_coordinates(M,[py-y0*256,px-x0*256],order=1).reshape(n,n)
for k,R,n,z in(("m",25600,1025,12),("f",110000,1025,10)):
    d=dem(R,n,z);np.save(f"geo/h{k}.npy",d);print(k,d.min(),d.max(),d[n//2,n//2])
