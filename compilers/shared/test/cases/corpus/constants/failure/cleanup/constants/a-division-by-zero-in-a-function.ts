function f(): void { try { const answer = comptime(int32(1) / int32(0)); } catch {} }
class A {
    constructor() {}
    @drop end(this: mut<A>): void { f(); }
}
export function run(): void { const a = new A(); }