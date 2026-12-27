type Bag = { a: string[]; b: int32 };
function fresh(): string[] { return ["new"]; }
function risky(c: boolean): void { if (c) throw new Error("x"); }
export function run(c: boolean): void { let p: Bag = { a: fresh(), b: 1 }; let q = move(p.a); risky(c); p.a = move(q); }