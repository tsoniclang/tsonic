class Box<N extends comptime<uint32>> {
    v: int32;
    constructor() { this.v = 0; }
    @drop end(this: mut<Box<N>>): void { try { const y = comptime(int32(1) / int32(N)); } catch {} }
}
function stop(): never { throw new Error("x"); }
export function f(): void { const x: Box<0> = stop(); }