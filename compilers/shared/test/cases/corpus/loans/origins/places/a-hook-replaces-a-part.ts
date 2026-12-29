class In { f: () => int32; constructor() { this.f = () => 1; } }
class K { i: In; constructor() { this.i = new In(); } at(this: mut<K>): mut<In> { return this.i; } @drop close(this: mut<K>): void { fill(this.at()); } }
function fill(i: mut<In>): void { i = new In(); }
export function run(a: int32): int32 { const k = new K(); return a + k.i.f(); }