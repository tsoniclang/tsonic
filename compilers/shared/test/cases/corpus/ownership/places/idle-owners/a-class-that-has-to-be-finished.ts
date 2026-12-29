class Work { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Work>): void {} }
function open(b: boolean): Work | null { return b ? new Work() : null; }
export function run(b: boolean): int32 { const w = open(b); if (w === null) return 0; const n = w.n; move(w).end(); return n; }