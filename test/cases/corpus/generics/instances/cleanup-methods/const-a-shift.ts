class Box<N extends comptime<uint32>> {
    v: int32;
    constructor() { this.v = 0; }
    @drop end(this: mut<Box<N>>): void { try { const y = this.v << N; } catch {} }
}
function stop(): never { throw new Error("x"); }
export function f(): void { const x: Box<32> = stop(); }