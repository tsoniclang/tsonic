class Editor { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
function use(e: mut<Editor>): void { e.n += 1; }
export function run(e: mut<Editor>): void { e.n = e.n; use(e); }