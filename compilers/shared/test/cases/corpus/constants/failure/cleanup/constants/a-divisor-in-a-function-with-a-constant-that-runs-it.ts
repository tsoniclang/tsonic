const j = run();
function made(): int32 { return 3; }
class A {
    v: int32;
    constructor() { this.v = 9; }
    @drop end(this: mut<A>): void { this.v = part(this.v); }
}
export function run(): int32 {
    const a = new A();
    return a.v;
}
function part(x: int32): int32 { return x / comptime(made()); }