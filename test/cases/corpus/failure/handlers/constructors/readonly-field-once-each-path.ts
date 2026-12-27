function set(q: boolean): int32 { if (q) { throw new Error("fail"); } return 1; }
class Q { readonly x: int32; constructor(q: boolean) { try { this.x = set(q); } catch (e) { this.x = 2; } } }
export function run(q: boolean): int32 { const a = new Q(q); return a.x; }