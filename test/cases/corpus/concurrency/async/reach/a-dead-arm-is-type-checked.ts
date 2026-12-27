const SLOW: boolean = false;
export async function run(): Task<int32> { if (SLOW) return "bad"; return 7; }