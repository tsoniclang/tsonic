type A = { v: int32 | null, a: int32 }; type B = { v: int32 | null, b: string };
class Keeper { private at: mut<int32 | null, at>; constructor(at: mut<int32 | null>) { this.at = at; } wipe(this: mut<Keeper>): void { this.at = null; } }
export function run(x: mut<A | B>): int32 { if (x.v === null) return 0; if (is<A>(x)) { let keeper = new Keeper(x.v); keeper.wipe(); } return x.v; }