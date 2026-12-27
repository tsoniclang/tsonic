async function pause(): Task<void> {}
class A { n: int32; constructor() { this.n = 1; } async f(this: mut<A>): Task<void> { await pause(); this.n = 2; } }
export function run(): void {}