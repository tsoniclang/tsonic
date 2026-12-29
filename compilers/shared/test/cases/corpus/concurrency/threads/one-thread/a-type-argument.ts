class View implements Clone { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
async function pause(): Task<int32> { return 1; }
function see<T extends Clone>(value: T): void {}
async function last<T extends Clone>(value: owned<T>): Task<int32> { const n = await pause(); see(value); return n; }
export function run(n: int32): Task<int32> { return last<View>(new View(n)); }