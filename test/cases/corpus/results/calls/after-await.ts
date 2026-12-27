async function f(b: boolean) { if (b) return "str"; return 2; }
export async function run(): Task<int32> { return await f(true); }