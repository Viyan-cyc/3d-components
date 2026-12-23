"""Generation-only vector review. No PDF actions, external links or embedded files executed."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

PIN = "90005e959e1596c6e6c84c8b0ad383285b3e17011751cedd17f2ce8fcdfc86de"


def transform(m, x, y):
    a,b,c,d,e,f=m
    return (a*x+c*y+e,b*x+d*y+f)


def compose(a,b):
    u,v,w,z,x,y=b
    p,q,r,s,_,_=a
    return (p*u+r*v,q*u+s*v,p*w+r*z,q*w+s*z,*transform(a,x,y))


def extract(page, reader, scale, crop):
    from pypdf.generic import ContentStream
    bounds = tuple(map(float,page.cropbox))
    x0,y0,x1,y1=crop or bounds
    if not (bounds[0]<=x0<x1<=bounds[2] and bounds[1]<=y0<y1<=bounds[3]):
        raise ValueError("invalid crop in PDF user space")
    factor=scale*float(page.user_unit)*.0254/72
    if not 0<factor<100:
        raise ValueError("invalid scale")
    rows=[]
    skipped={}
    operations=0
    def skip(k):
        skipped[k]=skipped.get(k,0)+1
    def visit(stream, resources, matrix, depth, width=1.0):
        nonlocal operations
        if depth>8:
            raise ValueError("nested forms")
        stack=[]
        paths=[]
        for args,op in stream.operations:
            operations+=1
            if operations>300000:
                raise ValueError("operation budget")
            def pt(i):
                return transform(matrix,float(args[i]),float(args[i+1]))
            if op==b'q':
                stack.append((matrix,width))
            elif op==b'Q':
                matrix,width=stack.pop()
            elif op==b'cm':
                matrix=compose(matrix,list(map(float,args)))
            elif op==b'w':
                width=float(args[0])
            elif op==b'Do':
                obj=resources['/XObject'][args[0]]
                if obj.get('/Subtype')=='/Form':
                    visit(ContentStream(obj,reader),obj.get('/Resources',resources).get_object(),
                          compose(matrix,list(map(float,obj.get('/Matrix',[1,0,0,1,0,0])))),depth+1,width)
                else:
                    skip("image")
            elif op==b'm':
                paths.append([pt(0)])
            elif op==b're':
                x,y,w,h=map(float,args)
                paths.append([transform(matrix,*p) for p in [(x,y),(x+w,y),(x+w,y+h),(x,y+h),(x,y)]])
            elif op==b'l':
                paths[-1].append(pt(0))
            elif op in (b'c',b'v',b'y'):
                a=paths[-1][-1]
                b=a if op==b'v' else pt(0)
                d=pt(len(args)-2)
                c=d if op==b'y' else pt(len(args)-4)
                for j in range(1,17):
                    t=j/16
                    paths[-1].append(tuple((1-t)**3*r+3*(1-t)**2*t*s+3*(1-t)*t*t*u+t**3*v for r,s,u,v in zip(a,b,c,d)))
            elif op==b'h' and paths:
                paths[-1].append(paths[-1][0])
            elif op in (b'W',b'W*'):
                skip("clip-not-applied")
            elif op in (b'n',b'f',b'f*',b'F'):
                if op!=b'n':
                    skip("fill-only")
                paths=[]
            elif op in (b'S',b's',b'B',b'B*',b'b',b'b*'):
                if paths and op in (b's',b'b',b'b*'):
                    paths[-1].append(paths[-1][0])
                for path in paths:
                    if len(path)<2:
                        continue
                    if not all(x0<=x<=x1 and y0<=y<=y1 for x,y in path):
                        skip("outside-or-crossing-crop")
                        continue
                    if len(rows)>=30000 or len(path)>10000 or not math.isfinite(width):
                        raise ValueError("path budget")
                    rows.append((operations,"PDF_W"+str(round(abs(width)*1000)),[((x-x0)*factor,(y-y0)*factor) for x,y in path]))
                paths=[]
        if stack:
            raise ValueError("unbalanced graphics state")
    stream=page.get_contents()
    if stream is None:
        raise ValueError("empty page")
    visit(stream,page['/Resources'],(1,0,0,1,0,0),0)
    return rows,dict(origin=[x0,y0],bounds=[x0,y0,x1,y1],metresPerUserUnit=factor,skipped=skipped)


def main():
    a=argparse.ArgumentParser()
    a.add_argument('pdf',type=Path)
    a.add_argument('--wheel',required=True,type=Path)
    a.add_argument('--scale',required=True,type=float)
    a.add_argument('--page',required=True,type=int)
    a.add_argument('--crop',nargs=4,type=float)
    a.add_argument('--out',required=True,type=Path)
    args=a.parse_args()
    if args.out.exists() or args.pdf.stat().st_size>32*1024*1024:
        raise ValueError("existing target or PDF too large")
    if hashlib.sha256(args.wheel.read_bytes()).hexdigest()!=PIN:
        raise ValueError("pypdf wheel hash")
    sys.path.insert(0,str(args.wheel.resolve()))
    import ezdxf
    from pypdf import PdfReader
    reader=PdfReader(args.pdf,strict=True)
    if reader.is_encrypted or not 1<=args.page<=len(reader.pages):
        raise ValueError("encrypted PDF or invalid page")
    page=reader.pages[args.page-1]
    if page.rotation:
        page.transfer_rotation_to_content()
    rows,report=extract(page,reader,args.scale,args.crop)
    if not rows:
        raise ValueError("no stroked vector paths; check scan, page or crop")
    doc=ezdxf.new("R2018",units=6)
    model=doc.modelspace()
    refs={}
    for op,layer,pts in rows:
        if layer not in doc.layers:
            doc.layers.add(layer)
        entity=model.add_lwpolyline(pts,dxfattribs={"layer":layer})
        refs[entity.dxf.handle]=op
    args.out.mkdir()
    dest=args.out/"vectors.dxf"
    doc.saveas(dest)
    report.update(status="needs-confirmation",inputSha256=hashlib.sha256(args.pdf.read_bytes()).hexdigest(),
                  outputSha256=hashlib.sha256(dest.read_bytes()).hexdigest(),page=args.page,scale=args.scale,operationsByHandle=refs)
    (args.out/"source.json").write_text(json.dumps(report,indent=2),encoding="utf8")
    print(len(rows),"paths for review")
    return 2


if __name__=="__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(type(exc).__name__,str(exc)[:300],file=sys.stderr)
        sys.exit(4)
