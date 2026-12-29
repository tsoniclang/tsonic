async function pause(): Task<void> {}
class A { n: int32; constructor() { this.n = 1; } async f(): Task<int32> { await pause(); return this.n; } }
export function run(): void {}