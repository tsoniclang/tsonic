async function f(): Task<int32> { return await st(); }
async function st(): Task<never> { throw new Error("a"); }
export function main(): void {}