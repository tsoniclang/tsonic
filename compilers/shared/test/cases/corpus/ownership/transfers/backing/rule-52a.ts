type P = { a: int32; b: int32 };
export function run(x: mut<P | null>, c: boolean): int32 { if (x === null) return 0; let f = () => { if (c) x = null; return x === null ? 0 : x.a; }; return f(); }