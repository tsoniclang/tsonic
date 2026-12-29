function probe(v: int32): int32 { return int32(v); }
type int32 = string;
function int32(v: string): string { if (v === "a") return "shadow-a"; return "shadow-b"; }
export function run(s: string): string { return probe(s); }