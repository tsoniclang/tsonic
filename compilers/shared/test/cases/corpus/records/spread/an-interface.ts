interface I { f(): int32; }
export function run(a: I): void { const q = { ...a }; }