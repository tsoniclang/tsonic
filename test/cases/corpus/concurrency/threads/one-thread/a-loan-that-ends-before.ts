class View implements Copyable { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
async function pause(): Task<int32> { return 1; }
export async function run(value: owned<View>): Task<int32> { const n = value.n; return n + await pause(); }