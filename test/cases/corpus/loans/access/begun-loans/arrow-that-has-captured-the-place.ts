function stop(): never { throw new Error("stop"); }
function call(f: mut<() => void>, n: int32): void { f(); }
function f<T extends ImplicitlyCopyable>(v: T): int32 { let x: T | null = v; if (x === null) return 3; let clear = () => { x = null; }; call(clear, 0); return x === null ? 1 : 2; }
export function run(): int32 { return f<int32>(5); }