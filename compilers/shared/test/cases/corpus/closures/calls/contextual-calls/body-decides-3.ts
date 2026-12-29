function g(step: (x: int32) => int32): int32 { return step(4); }
function g(step: (x: boolean) => boolean): int32 { return 0; }
export function f(): int32 { return g(x => "a"); }
export function main(): void {}