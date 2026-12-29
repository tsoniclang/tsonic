function make(): { a: int32, b: string, c: int32 } { return { a: 1, b: "x", c: 3 }; }
export function run(): int32 { const { a, ...others } = make(); return others.b === "x" ? others.c * 10 + a : 0; }