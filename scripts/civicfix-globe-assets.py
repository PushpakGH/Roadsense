"""Bake a compact globe land mask from the repository's existing geographic data.
Run manually after changing countries.json; no runtime geospatial dependencies.
"""
import json, math
from pathlib import Path
root=Path(__file__).resolve().parent.parent
source=json.loads((root/'apps/web/src/assets/countries.json').read_text())
polygons=[]
for feature in source:
    if feature.get('india'): continue
    geometry=feature['geometry']; groups=geometry['coordinates']
    if geometry['type']=='Polygon': groups=[groups]
    for rings in groups:
        outer=rings[0]
        polygons.append((min(p[0] for p in outer),max(p[0] for p in outer),min(p[1] for p in outer),max(p[1] for p in outer),rings))
def inside(x,y,ring):
    result=False; previous=ring[-1]
    for current in ring:
        ax,ay=current; bx,by=previous
        if (ay>y)!=(by>y) and x<(bx-ax)*(y-ay)/(by-ay)+ax: result=not result
        previous=current
    return result
points=[]
for row in range(139):
    lat=-82+row*1.2
    step=1.2/max(.12,math.cos(math.radians(lat)))
    count=round(360/step)
    for col in range(count):
        lng=-180+(col+.5*(row%2))*360/count
        for xmin,xmax,ymin,ymax,rings in polygons:
            if xmin<=lng<=xmax and ymin<=lat<=ymax and inside(lng,lat,rings[0]) and not any(inside(lng,lat,hole) for hole in rings[1:]):
                points.extend([round(lat*100),round(lng*100)]);break
output=root/'apps/web/src/assets/globe-land.json'
output.write_text(json.dumps(points,separators=(',',':'))+'\n')
print(f'Baked {len(points)//2} land dots, {output.stat().st_size} bytes')
