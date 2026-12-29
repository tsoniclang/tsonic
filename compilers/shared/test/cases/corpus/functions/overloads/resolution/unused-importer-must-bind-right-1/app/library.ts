export class Rows<M extends comptime<uint32>, K extends comptime<uint32>> {}
export class Columns<K extends comptime<uint32>, N extends comptime<uint32>> {
    static [operators.multiply]<M extends comptime<uint32>, K extends comptime<uint32>, N extends comptime<uint32>>(
        left: Rows<M,K>, right: Columns<K,N>
    ):Rows<M,N> { return new Rows<M,N>(); }
}