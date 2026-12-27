async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { let k = (): int32 => 1; k = (): int32 => 2; await pau(); return k(); }
export function main(): void {}