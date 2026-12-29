function grow<T extends Copy>(x: T): int32 { if (has<{ v: int32 }>(x)) { return grow<{ v: int32, w: T | null }>({ v: 1, w: null }); } return 0; }
export function main(): void { grow({ v: 1 }); }