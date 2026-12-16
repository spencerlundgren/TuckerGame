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
  if (Math.abs(end.x)>bounds.x-.8 || Math.abs(end.z)>bounds.z-.8 || blocked(end, obstacles)) return [];
  // A heap keeps long cross-level routes responsive without the old 5,000-node
  // cutoff or re-sorting the complete search frontier on every expansion.
  const open = [];
  const priority = (a,b) => a.f-b.f || a.h-b.h;
  const push = node => {
    let i=open.length;open.push(node);
    while(i>0){const parent=(i-1)>>1;if(priority(open[parent],node)<=0)break;open[i]=open[parent];i=parent;}
    open[i]=node;
  };
  const pop = () => {
    const first=open[0],last=open.pop();
    if(open.length){
      let i=0;
      while(i*2+1<open.length){let child=i*2+1;if(child+1<open.length && priority(open[child+1],open[child])<0)child++;if(priority(last,open[child])<=0)break;open[i]=open[child];i=child;}
      open[i]=last;
    }
    return first;
  };
  const h=distance(from,to),initial={...from,g:0,h,f:h};push(initial);
  const seen = new Map([[key(from), initial]]);
  const closed = new Set();
  let found;
  while (open.length) {
    const current = pop(), ck = key(current);
    if (closed.has(ck)) continue;
    if (current.x === to.x && current.z === to.z) { found = current; break; }
    closed.add(ck);
    for (const [dx, dz] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const p = { x: current.x + dx, z: current.z + dz };
      if (Math.abs(p.x) > bounds.x - .8 || Math.abs(p.z) > bounds.z - .8 || blocked(p, obstacles)) continue;
      if (dx && dz && (blocked({x:current.x + dx,z:current.z},obstacles) || blocked({x:current.x,z:current.z + dz},obstacles))) continue;
      const pk = key(p), g = current.g + Math.hypot(dx,dz);
      if (closed.has(pk) || (seen.has(pk) && seen.get(pk).g <= g)) continue;
      const h=distance(p,to),node = { ...p, g, h, f: g + h, parent: current };
      seen.set(pk, node); push(node);
    }
  }
  if (!found) return [];
  const path = [{ ...end }];
  for (let p = found.parent; p?.parent; p = p.parent) path.unshift({ x: p.x * step, z: p.z * step });
  return path;
}
