function read<N extends comptime<uint8>>(): uint32 { return uint32(N); }
class Box<N extends comptime<int32>> {
    static readonly size: int32 = N + 1;
    get(): uint32 { return read<Box.size>(); }
}
export function run(): uint32 { return new Box<255>().get(); }