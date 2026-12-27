class A { f(): Task<int32> { return g(); } }
async function g(): Task<int32> { return 1; }
export async function run(): Task<int32> { return await new A().f(); }