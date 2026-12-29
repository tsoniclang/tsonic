class A { f(): Task<int32> { return await g(); } }
async function g(): Task<int32> { return 1; }
export function run(): void {}