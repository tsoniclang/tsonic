class View implements Copyable { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
async function pause(): Task<int32> { return 1; }
async function last<T extends Copyable>(value: owned<T>): Task<int32> { return await pause(); }
export function run(n: int32): Task<int32> { return last<View>(new View(n)); }