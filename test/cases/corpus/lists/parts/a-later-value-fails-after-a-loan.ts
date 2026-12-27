class Box { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): int32 { if (n === 0) throw new Error("no"); return n; }
export function run(x: int32): int32 { const p = new Box(5); try { const [a, b] = [p, no(x)]; return a.n + b; } catch (error) { return p.n * 100; } }