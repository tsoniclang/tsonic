class K {
  n: int32;
  constructor(n: int32) { this.n = n; }
  change(this: mut<K>): void { this.n = 2; }
}
class V {
  k: borrow<K>;
  constructor(k: K) { this.k = k; }
}
class H {
  v: borrow<K>;
  constructor(v: K) { this.v = v; }
  @drop end(this: mut<H>): void { const n = this.v.n; }
}
function check(b: boolean): void { if (b) throw new Error("a"); }
export function run(c: int32): int32 {
  let x = new K(c);
  let y = new K(c + 1);
  let w = new K(c + 2);
  const p = new V(x);
  let h: H;
  try {
    if (c < 2) {
      try {
        if (c === 0) { x.change(); h = new H(y); return 1; }
        h = new H(p.k);
        return 2;
      } finally { check(c < 1); }
    }
    h = new H(y);
    return 3;
  } finally { w.change(); }
}