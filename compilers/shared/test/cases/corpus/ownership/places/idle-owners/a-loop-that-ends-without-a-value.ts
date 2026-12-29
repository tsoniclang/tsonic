class Work { constructor() {} @finish end(this: owned<Work>): void {} }
function next(n: mut<int32>): Work | null { n -= 1; return n > 0 ? new Work() : null; }
export function run(): void { let n = 3; while (true) { const w = next(n); if (w === null) break; move(w).end(); } }