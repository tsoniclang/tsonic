function count(all: string[]): int32 { let n: int32 = 0; for (const one of all) n += 1; return n; }
function f<T>(x: T, given: owned<string[]>): int32 { let all = move(given); if (has<{ v: int32 }>(x)) { const gone = move(all); return x.v + count(gone); } all.push("b"); return count(all); }
export function run(): int32 { return f(1, ["a"]) * 10 + f({ v: 1 }, ["a"]); }