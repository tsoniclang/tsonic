async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const k = (): int32 => await pau(); return 1; }
export function main(): void {}