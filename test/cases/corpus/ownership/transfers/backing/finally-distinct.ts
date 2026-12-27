class Many {
  n: mut<string[], n>;
  constructor(n: mut<string[]>) { this.n = n; }
}
function both(x: mut<string[]>, y: mut<string[]>): void { x.clear(); y.clear(); }
export function run(c: boolean, r: boolean): void {
  let a: string[] = [];
  let b: string[] = [];
  let x = new Many(a);
  let y = new Many(b);
  if (c) {
    const old = move(x);
    x = move(y);
    y = move(old);
  }
  try {
    if (r) return;
  } finally {
    both(x.n, y.n);
  }
}