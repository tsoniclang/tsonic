class Buffer {
    data: uint8[];
    constructor() { this.data = [9]; }
    receive(this: mut<Buffer>, input: Slice<uint8>, end: uint32): void { this.data = [...this.data, ...input.slice(1, end)]; }
}
export function run(end: uint32): string {
    let b = new Buffer(); const input: uint8[] = [1, 2, 3, 4];
    b.receive(input, 3);
    try { b.receive(input, end); } catch { return `caught:${b.data.count}:${b.data[2]}`; }
    return `${b.data.count}:${b.data[b.data.count - 1]}`;
}