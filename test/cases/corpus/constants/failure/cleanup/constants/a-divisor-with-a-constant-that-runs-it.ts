const j = run();
function made(): int32 { return 3; }
class A {
    v: int32;
    constructor() { this.v = 9; }
    @drop end(this: mut<A>): void { this.v = this.v / comptime(made()); }
}
export function run(): int32 {
    const a = new A();
    return a.v;
}