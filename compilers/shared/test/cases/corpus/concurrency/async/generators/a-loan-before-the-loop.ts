class A { n: int32; constructor() { this.n = 1; } }
async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(a: A): Task<int32> { let sum = a.n; for await (const n of rows()) sum += n; return sum; }