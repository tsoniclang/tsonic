function same(x: mut<string | null>): mut<string | null, x> { return x; }
export function run(): string { let s: string | null = "a"; let r: mut<string | null> = same(s); r = "b"; return s ?? "no"; }