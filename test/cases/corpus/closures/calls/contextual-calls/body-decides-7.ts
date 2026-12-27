const fixed: int32 = 2;
function g(step: (x: int32) => void): int32 { return 0; }
function g(step: (x: boolean) => void): int32 { return 0; }
export function f(): int32 { return g(x => { fixed = x; }); }
export function main(): void {}