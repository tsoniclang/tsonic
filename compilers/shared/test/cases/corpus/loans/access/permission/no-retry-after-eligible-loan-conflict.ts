function advance(value: mut<int32>): void { value += 1; }
function advance(value: int32 | null): void {}
export function run(): int32 { let x: int32 = 0; const p: borrow<int32> = x; advance(x); return p; }
export function main(): void {}
