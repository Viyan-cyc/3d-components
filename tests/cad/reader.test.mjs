import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readModel } from '../../tools/cad/read-model.mjs';
import { normalizeDrawing } from '../../src/cad/normalize.ts';
import { readFileSync } from 'node:fs';

const python = process.env.SCENE3D_CAD_PYTHON || 'python';
const fixture = String.raw`
import io,sys,ezdxf
doc=ezdxf.new(sys.argv[1],units=6)
inner=doc.blocks.new("Inside", base_point=(2,1))
inner.add_line((2,1),(5,1))
outer=doc.blocks.new("Outside")
outer.add_blockref("Inside",(1,0),dxfattribs={"xscale":-2})
doc.modelspace().add_blockref("Outside",(5,4),dxfattribs={"rotation":90,"layer":"wall"})
doc.layout().add_line((0,0),(100,100))
stream=io.StringIO()
doc.write(stream)
sys.stdout.buffer.write(stream.getvalue().encode("utf8"))
`;
for (const version of ['AC1015', 'AC1032']) {
  test(`${version} nested mirrored block, base point, rotation, inheritance and layout exclusion`, () => {
    const bytes = execFileSync(python, ['-I', '-c', fixture, version]);
    const drawing = readModel(bytes);
    assert.equal(drawing.parser.modelEntities, 1);
    assert.equal(drawing.parser.paperEntities, 1);
    const { shapes, issues } = normalizeDrawing(drawing);
    assert.deepEqual(issues, []);
    assert.equal(shapes.length, 1);
    const s = shapes[0];
    assert.equal(s.instances.length, 2);
    assert.equal(s.layer, 'wall');
    assert.equal(s.points.length, 2);
    for (const [i, [x, z]] of s.points.entries()) {
      assert(Math.hypot(x - 5, z - [-5, 1][i]) < 0.001);
    }
  });
}
test('truncated and oversized file fail before Python', () => {
  const bytes = readFileSync(new URL('./fixtures/L01.dxf', import.meta.url));
  assert.throws(() => readModel(bytes.subarray(0, -10)), { code: 'MALFORMED' });
  assert.throws(() => readModel(Buffer.alloc(16777217)), { code: 'LIMIT_EXCEEDED' });
});

test('planar noise, mirrored ellipse and real slope', () => {
  const src = fixture.replace(/inner=doc[\s\S]*?stream=/, `m=doc.modelspace()
m.add_line((0,0,2e-9),(1,0,0))
m.add_line((0,1,0),(1,1,.2))
m.add_ellipse((2,3,0),(1,0,0),.5,0,1.5707963267948966,dxfattribs={"extrusion":(1e-17,0,-1)})
stream=`);
  const { shapes, issues } = normalizeDrawing(readModel(execFileSync(python, ['-I', '-c', src, 'AC1032'])));
  assert.equal(shapes.length, 2);
  assert.equal(issues.length, 1);
  const ellipse = shapes.find((s) => s.type === 'ELLIPSE');
  assert.deepEqual(ellipse.points[0], [3, -3]);
  assert(Math.abs(ellipse.points.at(-1)[1] + 2.5) < 1e-8);
});
