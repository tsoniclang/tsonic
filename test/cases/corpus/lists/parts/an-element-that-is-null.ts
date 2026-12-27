function make(): (int32 | null)[] { return [1, null]; }
export function run(): int32 { const [a, b = 4, c = 5] = make(); if (b === null && c !== null && a !== null) return a * 10 + c; return 0; }