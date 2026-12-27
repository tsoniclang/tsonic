const n: int32 = false ? code<() => int32>({ text: "() => 4", types: [] })() : 0;
export function run(): int32 { return n; }