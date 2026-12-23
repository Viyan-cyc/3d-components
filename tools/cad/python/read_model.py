"""Read a bounded text DXF into a model-space-only interchange document."""
import json
import sys
from collections import Counter
from pathlib import Path
import ezdxf


def record(e):
    d = e.dxf
    kind = e.dxftype()
    fields = [(5, d.handle), (8, d.get("layer", "0"))]

    def point(code, v):
        fields.extend([(code, v.x), (code+10, v.y), (code+20, v.z)])

    if kind in ("ARC", "POLYLINE", "LWPOLYLINE", "INSERT", "TEXT", "BLOCK"):
        if d.hasattr("extrusion"):
            point(210, d.extrusion)
    if kind == "LINE":
        point(10, d.start)
        point(11, d.end)
    elif kind == "ELLIPSE":
        point(10, d.center)
        point(11, d.major_axis)
        point(210, d.extrusion)
        fields.extend([(40, d.ratio), (41, d.start_param), (42, d.end_param)])
    elif kind == "INSERT":
        point(10, d.insert)
        fields.extend([(2, d.name), (41, d.xscale), (42, d.yscale), (50, d.rotation),
                       (70, d.column_count), (71, d.row_count)])
    elif kind == "BLOCK":
        point(10, d.base_point)
        fields.append((2, d.name))
    elif kind == "ARC":
        point(10, d.center)
        fields.extend([(40, d.radius), (50, d.start_angle), (51, d.end_angle)])
    elif kind == "LWPOLYLINE":
        fields.extend([(70, d.flags), (90, len(e)), (38, d.elevation)])
        for x, y, b in e.get_points("xyb"):
            fields.extend([(10, x), (20, y), (42, b)])
    elif kind == "POLYLINE":
        fields.extend([(70, d.flags), (30, d.elevation.z)])
    elif kind == "VERTEX":
        point(10, d.location)
        fields.append((42, d.bulge))
    elif kind in ("TEXT", "MTEXT", "DIMENSION"):
        point(10, d.defpoint if kind == "DIMENSION" else d.insert)
        fields.append((1, e.text if kind == "MTEXT" else d.text))
    result = dict(type=kind, line=0, fields=[(k, str(v)) for k, v in fields])
    if kind == "POLYLINE":
        result["vertices"] = [record(v) for v in e.vertices]
    return result


def read(path):
    doc = ezdxf.readfile(path, errors="strict")
    model = doc.modelspace()
    pending = []
    blocks = {}

    def convert(items):
        rows = []
        for entity in items:
            if entity.dxftype() == "INSERT":
                pending.append(entity.dxf.name)
            rows.append(record(entity))
        return rows

    # Validate the reachable INSERT graph before requesting geometry attributes.
    checked = {}
    def depth(name, stack):
        key = name.upper()
        if key in stack:
            raise ValueError("BLOCK_CYCLE")
        if len(stack) >= 16:
            raise ValueError("LIMIT_EXCEEDED")
        if key not in checked:
            block = doc.blocks.get(name)
            if block is None:
                raise ValueError("MISSING_BLOCK")
            checked[key] = 1 + max((depth(e.dxf.name, stack | {key})
                                    for e in block if e.dxftype() == "INSERT"), default=0)
        return checked[key]
    if any(depth(i.dxf.name, set()) > 16 for i in model.query("INSERT")):
        raise ValueError("LIMIT_EXCEEDED")
    entities = convert(model)
    while pending:
        name = pending.pop()
        key = name.upper()
        if key in blocks:
            continue
        block = doc.blocks.get(name)
        if block is None:
            raise ValueError("MISSING_BLOCK")
        if block.block.dxf.flags & 12 or block.block.dxf.get("xref_path", ""):
            raise ValueError("XREF_UNSUPPORTED")
        blocks[key] = dict(header=record(block.block), items=convert(block))
    layers = sorted({e.dxf.get("layer", "0") for e in model})
    stats = dict(reader="ezdxf", version=ezdxf.__version__, format=doc.dxfversion,
                 modelEntities=len(entities), modelLayers=len(layers),
                 types=dict(Counter(e.dxftype() for e in model)),
                 paperEntities=sum(len(layout) for layout in doc.layouts if not layout.is_modelspace),
                 blocks=len(blocks), attributes=sum(len(e.attribs) for e in model.query("INSERT")))
    return dict(version=1, parser=stats, unitCode=int(doc.header.get("$INSUNITS", 0)),
                layers=layers, entities=entities, blocks=list(blocks.items()))


if __name__ == "__main__":
    try:
        if ezdxf.__version__ != "1.4.5":
            raise ValueError("CAD_IMPORT")
        data = read(Path(sys.argv[1]))
        with open(sys.argv[2], "x", encoding="utf8") as stream:
            size = 0
            for part in json.JSONEncoder(ensure_ascii=False, allow_nan=False, separators=(",", ":")).iterencode(data):
                stream.write(part)
                size += len(part.encode("utf8"))
                if size > 128 * 1024 * 1024:
                    raise ValueError("LIMIT_EXCEEDED")
    except Exception as error:
        print(type(error).__name__, str(error)[:300], file=sys.stderr)
        sys.exit(4)

