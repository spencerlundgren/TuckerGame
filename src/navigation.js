export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function blocked(point, obstacles, radius = 0.65) {
  return obstacles.some(o => Math.abs(point.x - o.x) < o.w / 2 + radius && Math.abs(point.z - o.z) < o.d / 2 + radius);
}

// A small, deterministic grid search keeps point-and-click movement usable around furniture.
export function findPath(start, end, bounds, obstacles) {
  const step = 1;
  const cell = p => ({ x: Math.round(p.x / step), z: Math.round(p.z / step) });
  const from = cell(start), to = cell(end), key = p => `${p.x},${p.z}`;
  if (blocked(end, obstacles)) return [];
  const open = [{ ...from, g: 0, f: distance(from, to) }];
  const seen = new Map([[key(from), open[0]]]);
  const closed = new Set();
  let found;
  for (let count = 0; open.length && count < 5000; count++) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift(), ck = key(current);
    if (closed.has(ck)) continue;
    if (current.x === to.x && current.z === to.z) { found = current; break; }
    closed.add(ck);
    for (const [dx, dz] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const p = { x: current.x + dx, z: current.z + dz };
      if (Math.abs(p.x) > bounds.x - .8 || Math.abs(p.z) > bounds.z - .8 || blocked(p, obstacles)) continue;
      if (dx && dz && (blocked({x:current.x + dx,z:current.z},obstacles) || blocked({x:current.x,z:current.z + dz},obstacles))) continue;
      const pk = key(p), g = current.g + Math.hypot(dx,dz);
      if (closed.has(pk) || (seen.has(pk) && seen.get(pk).g <= g)) continue;
      const node = { ...p, g, f: g + distance(p, to), parent: current };
      seen.set(pk, node); open.push(node);
    }
  }
  if (!found) return [];
  const path = [{ ...end }];
  for (let p = found.parent; p?.parent; p = p.parent) path.unshift({ x: p.x * step, z: p.z * step });
  return path;
}
