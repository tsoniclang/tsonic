class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    make(): int32[Ring.size] { return new int32[Ring.size](); }
}
function both<X extends comptime<uint32>, Y extends comptime<uint32>>(): uint32 {
    const one = new Ring<X>().make();
    const two = new Ring<Y>().make();
    return one.slice(0).count * 10 + two.slice(0).count;
}
export function run(): uint32 { return both<3,4>(); }