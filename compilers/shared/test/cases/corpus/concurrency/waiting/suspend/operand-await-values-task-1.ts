async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { return pau(); }
export function main(): void {}