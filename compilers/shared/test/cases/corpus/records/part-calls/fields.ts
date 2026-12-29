function make(): () => int32 { return () => 1; }
export function run(): int32 { const { a, b } = { a: make(), b: make() }; return a() + b(); }