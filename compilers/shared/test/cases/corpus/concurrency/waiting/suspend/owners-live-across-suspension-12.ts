async function pau(): Task<int32> { return 1; }
@reference class N { n: N | null; constructor() { this.n = null; } }
async function f(): Task<int32> { const n = new N(); await pau(); return n.n === null ? 1 : 2; }
export function main(): void {}