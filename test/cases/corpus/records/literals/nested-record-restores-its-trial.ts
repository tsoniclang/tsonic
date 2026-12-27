type M = { a: { x: int32 } | { x: string }, b: int32 } | { a: { x: int32 } | { x: string }, b: string };
export function run(): void { const m: M = { a: { x: 1 }, b: "s" }; }