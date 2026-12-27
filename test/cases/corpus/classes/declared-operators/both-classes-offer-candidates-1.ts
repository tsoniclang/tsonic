class L { static [operators.add](a: L, b: R): int32 { return 1; } }
class R { static [operators.add](a: L, b: R): int32 { return 2; } }
export function f(): int32 { return new L() + new R(); }
export function main(): void {}