class A { n: int32; constructor() { this.n = 1; } }
async function* rows(): AsyncSequence<A> { yield new A(); }
export async function run(): Task<A> { for await (const a of rows()) return move(a); return new A(); }