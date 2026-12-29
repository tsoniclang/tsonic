class V { f: () => int32; constructor() { this.f = () => 1; } }
export function run<T>(t: mut<T>, g: owned<(t: mut<T>) => mut<V, t>>, f: owned<() => int32>): void { g(t).f = move(f); }