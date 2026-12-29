async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const n = 1; const k = move((): int32 => n); await pau(); return k(); }
export function main(): void {}