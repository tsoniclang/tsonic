export function run(): int32 { const { a = b, b } = make(); return b; }
function make(): { a: int32 | null, b: int32 } { return { a: null, b: 1 }; }