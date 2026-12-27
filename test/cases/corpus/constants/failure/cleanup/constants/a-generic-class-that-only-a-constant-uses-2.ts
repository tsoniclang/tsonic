class A<N extends comptime<int32>> {
    v: int32;
    constructor() { this.v = 9; }
    @drop end(this: mut<A<N>>): void { if (this.v === 8) this.v = this.v / N; }
}
const j = make();
function make(): int32 {
    const a = new A<2>();
    return a.v;
}
export function run(): int32 { return j; }