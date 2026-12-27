const j = run();
function made(): int32 { return 8; }
class A {
    v: int32;
    constructor() { this.v = 9; }
    @drop end(this: mut<A>): void { if (this.v === made()) throw new Error("x"); }
}
export function run(): int32 {
    const a = new A();
    return a.v;
}