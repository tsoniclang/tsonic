async function f(b: boolean) { if (b) return "str"; return 2; }
export async function run(): Task<int32> { const x: int32 = f(true); return x; }