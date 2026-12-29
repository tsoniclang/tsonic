class Many {
  n: mut<string[], n>;
  constructor(n: mut<string[]>) { this.n = n; }
}
function both(x: mut<string[]>, y: mut<string[]>): void { x.clear(); y.clear(); }
export function run(n: int32): void {
  let a: string[] = [];
  let b: string[] = [];
  let x = new Many(a);
  let y = new Many(b);
  let i: int32 = 0;
  while (i < n) {
    const old = move(x);
    x = move(y);
    y = move(old);
    i += 1;
  }
  both(y.n, x.n);
}