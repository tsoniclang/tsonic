class Calls { async async(): Task<int32> { return 2; } }
export async function run(): Task<int32> { return await new Calls().async(); }