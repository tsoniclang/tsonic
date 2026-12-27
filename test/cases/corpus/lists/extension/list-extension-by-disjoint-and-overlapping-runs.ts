class Writer {
    data: uint8[];
    constructor() { this.data = []; }
    receive(this: mut<Writer>, input: Slice<uint8>, a: uint32, b: uint32): void { this.data = [...this.data, ...input.slice(a, b)]; }
}
function extend(xs: mut<uint8[]>, ys: uint8[]): void { xs = [...xs, ...ys]; }
function self(xs: mut<uint8[]>): void { xs = [...xs, ...xs]; }
function sub(xs: mut<uint8[]>): void { xs = [...xs, ...xs.slice(1)]; }
function alias(xs: mut<uint8[]>): void { const rest = xs.slice(1); xs = [...xs, ...rest]; }
export function run(): uint32 {
    let xs: uint8[] = [0]; const ys: uint8[] = [1, 2, 3];
    extend(xs, ys); self(xs); sub(xs); alias(xs);
    let w = new Writer();
    w.receive(ys, 1, 3);
    return xs.count + w.data.count;
}