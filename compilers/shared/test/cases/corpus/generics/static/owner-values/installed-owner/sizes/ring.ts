export class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    readonly row: int32[Ring.size];
    constructor() { this.row = new int32[Ring.size](); }
    copyRow(): int32[Ring.size] { return new int32[Ring.size](); }
}