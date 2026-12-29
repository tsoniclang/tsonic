async function pau(): Task<int32> { return 1; }
async function f(q: boolean): Task<int32> { return q ? await pau() : 1; }
export function main(): void {}