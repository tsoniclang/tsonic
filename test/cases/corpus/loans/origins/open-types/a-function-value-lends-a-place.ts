class V { f: () => int32; constructor() { this.f = () => 1; } }
export function run<T>(t: mut<T>, g: owned<(t: mut<T>) => mut<V, t>>): void { const n = new Shared<int32>(1); g(t).f = () => n.value; }