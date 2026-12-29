function make(): () => int32 { return () => 1; }
export function run(): int32 { let a: () => int32 = () => 0; let b: () => int32 = () => 0; ({ a, b } = { a: make(), b: make() }); return a() + b(); }