class A { *private f(this: owned<A>): Sequence<int32> { yield 1; } }
export function run(): void {}