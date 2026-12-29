export class Rows<M extends comptime<uint32>, K extends comptime<uint32>> {
    value: int32;
    constructor(value: int32) { this.value = value; }
}
export class Columns<K extends comptime<uint32>, N extends comptime<uint32>> {
    value: int32;
    constructor(value: int32) { this.value = value; }
    static [operators.multiply]<M extends comptime<uint32>, K extends comptime<uint32>, N extends comptime<uint32>>(
        left: Rows<M,K>, right: Columns<K,N>
    ):Rows<M,N> { return new Rows<M,N>(left.value * 10 + right.value); }
}