async function pau(): Task<int32> { return 1; }
function f(): int32 { return await pau(); }
export function main(): void {}