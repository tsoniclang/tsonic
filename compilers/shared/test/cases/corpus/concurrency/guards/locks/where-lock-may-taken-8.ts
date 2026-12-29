async function f(): Task<never> { throw new Error("a"); }
async function g(): Task<int32> { await f(); }
export function main(): void {}