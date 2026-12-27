function f(): void { let k = (): int32 => 1; const j = (): int32 => { k = (): int32 => 2; return 1; }; }
export function main(): void {}