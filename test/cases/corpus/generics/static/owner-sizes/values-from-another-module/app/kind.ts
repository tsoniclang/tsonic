export class Kind<N extends comptime<uint32>> {
    static readonly size: uint32 = N + 1;
    buffer(): uint8[Kind.size] { return new uint8[Kind.size](); }
}