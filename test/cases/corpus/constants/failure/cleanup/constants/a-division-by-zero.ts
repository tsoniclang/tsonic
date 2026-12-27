class A {
    constructor() {}
    @drop end(this: mut<A>): void { try { const answer = comptime(int32(1) / int32(0)); } catch {} }
}
export function run(): void { const a = new A(); }