class Editor { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
function use(e: mut<Editor>): void { e.n += 1; }
function all(xs: mut<Editor[]>): void { use(xs[0]); }
export function run(xs: mut<Editor[]>): void { xs[0].n = xs[0].n; all(xs); }