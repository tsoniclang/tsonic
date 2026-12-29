async function pause(): Task<int32> { return 1; }
export function run(): Task<int32> { const f = async (): Task<int32> => await pause(); return f(); }