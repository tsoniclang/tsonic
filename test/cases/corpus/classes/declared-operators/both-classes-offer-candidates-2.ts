class L { static [operators.add](a: R, b: L): int32 { return 1; } }
class R { static [operators.add](a: R, b: L): int32 { return 2; } }
export function f(): int32 { return new R() + new L(); }
export function main(): void {}