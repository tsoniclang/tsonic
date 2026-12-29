async function pau(): Task<int32> { return 1; }
async function f(x: mut<int32>): Task<int32> { x = 1; await pau(); x = 2; return 1; }
export function main(): void {}