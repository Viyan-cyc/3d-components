const ref = (r) => [...r.instances, r.handle].join('/');
const roles = {
  wall: 'A-WALL', door: 'A-DOOR', window: 'A-WINDOW', curtain: 'A-CURTAIN', stairs: 'A-STAIRS', well: 'A-STAIRWELL', court: 'A-COURTYARD', shaft: 'A-LIFT', lightwell: 'A-LIGHTWELL', sunken: 'A-SUNKEN', retaining: 'A-RETAINING', parapet: 'A-PARAPET', sliding: 'A-DOOR-SLIDING', double: 'A-DOOR-DOUBLE', pocket: 'A-DOOR-POCKET', ignore: 'REVIEW-OMIT',
};
for (const k of ['sofa', 'desk', 'case', 'bed', 'table', 'bench', 'plant', 'coffee', 'rug']) {
  roles[k] = `F-${ k}`;
}
const vector = (p, n) => Array.isArray(p) && p.length === n && p.every(Number.isFinite);
export function interpret(inputs, plan) {
  if (!Array.isArray(plan?.sheets) || plan.sheets.length !== inputs.length) {
    throw Error('判读图纸数量不符');
  }
  return inputs.map((input, i) => {
    const { sha256, rules = [], frames = [] } = plan.sheets[i];
    if (input.report.inputSha256 !== sha256) {
      throw Error('判读记录来源不符');
    }
    if (!Array.isArray(rules) || rules.length > 2000 || !Array.isArray(frames) || frames.length > 12) {
      throw Error('判读记录超限');
    }
    for (const [index, f] of frames.entries()) {
      if (!vector(f.bounds, 4) || !vector(f.anchor, 2) || typeof f.name !== 'string' || !f.name.trim() || f.name.length > 80) {
        throw Error('需图框、名称、同位置锚点');
      }
      const [x, z, u, v] = f.bounds;
      if (u - x < 2 || v - z < 2 || f.anchor[0] < x || f.anchor[0] > u || f.anchor[1] < z || f.anchor[1] > v) {
        throw Error('图框或锚点越界');
      }
      if (frames.slice(0, index).some((p) => x <= p.bounds[2] && p.bounds[0] <= u && z <= p.bounds[3] && p.bounds[1] <= v)) {
        throw Error('图框相交，请分开选择');
      }
      if (f.height != null && !(Number.isFinite(f.height) && f.height >= 2.5 && f.height <= 10)) {
        throw Error('层高超限');
      }
    }
    const rows = input.rows.map((r) => ({ ...r })); const byId = new Map(rows.map((r) => [ref(r), r]));
    const used = new Set();
    for (const rule of rules) {
      const { refs, role, reason } = rule;
      if (!Array.isArray(refs) || !refs.length || typeof reason !== 'string' || !reason.trim() || reason.length > 500) {
        throw Error('每条判读需图元和理由');
      }
      const target = Object.hasOwn(roles, role) ? roles[role] : /^tread-[1-9][0-9]?$/.test(role) ? `A-${ role.toUpperCase()}` : null;
      if (!target) {
        throw Error('未知判读角色');
      }
      for (const id of refs) {
        const row = byId.get(id);
        if (!row || used.has(id) || row.ignored || !row.points.length) {
          throw Error(`图元无效或重复 ${id}`);
        }
        used.add(id);
        row.sourceLayer ??= row.layer; row.layer = target; row.decision = reason;
        if (rule.reverse === true) {
          row.points = [...row.points].reverse();
        }
        if (role === 'ignore') {
          row.ignored = true; row.points = [];
        }
        if (row.blocks) {
          row.sourceBlocks = row.blocks; delete row.blocks;
        }
      }
    }
    return { ...input, rows, reading: { rules, frames } };
  });
}
