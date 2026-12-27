async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const k = (): int32 => 1; await pau(); return k(); }
export function main(): void {}