class A { n: int32; constructor() { this.n = 1; } *f(this: A): Sequence<int32> { yield this.n; } }
export function run(): void {}