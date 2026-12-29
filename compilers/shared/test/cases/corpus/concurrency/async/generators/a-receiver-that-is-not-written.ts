class A { n: int32; constructor() { this.n = 1; } async *f(): AsyncSequence<int32> { yield this.n; } }
export function run(): void {}